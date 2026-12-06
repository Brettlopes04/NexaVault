import crypto from 'crypto';
import zlib from 'zlib';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { UploadService } from '@/lib/services/uploadService';
import { UniversalNoteSchema } from '@/types/notes';

export interface ExportResult {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  extension: string;
  wordCount: number;
}

export class NoteExportService {
  /**
   * 1. Export to Plain Text (.txt)
   */
  static async exportToTxt(note: any): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const plain = content.plainText || note.plainText || '';
    const lines = [
      title,
      '='.repeat(Math.max(title.length, 20)),
      `Last Edited: ${new Date(note.lastEditedAt || note.updatedAt).toLocaleString()}`,
      `Version: v${note.version || 1}`,
      '',
    ];

    if (plain) {
      lines.push(plain);
    }

    if (content.checklists && content.checklists.length > 0) {
      lines.push('');
      lines.push('--- Checklists ---');
      content.checklists.forEach((item: any) => {
        const indent = '  '.repeat(item.indent || 0);
        const mark = item.completed ? '[x]' : '[ ]';
        lines.push(`${indent}${mark} ${item.text}`);
      });
    }

    if (content.drawings && content.drawings.length > 0) {
      lines.push('');
      lines.push(`[Contains ${content.drawings.length} drawing stroke(s)]`);
    }

    if (content.audioRecordings && content.audioRecordings.length > 0) {
      lines.push('');
      lines.push(`[Contains ${content.audioRecordings.length} attached voice recording(s)]`);
    }

    if (content.attachments && content.attachments.length > 0) {
      lines.push('');
      lines.push('--- Attached Files ---');
      content.attachments.forEach((att: any) => {
        lines.push(`- ${att.name} (${(att.size / 1024).toFixed(1)} KB)`);
      });
    }

    const textOutput = lines.join('\n');
    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: Buffer.from(textOutput, 'utf-8'),
      mimeType: 'text/plain; charset=utf-8',
      filename: `${safeTitle}.txt`,
      extension: 'txt',
      wordCount: textOutput.split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 2. Export to Markdown (.md)
   */
  static async exportToMarkdown(note: any): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const lines = [
      `# ${title}`,
      '',
      `> **Version**: v${note.version || 1} | **Updated**: ${new Date(note.lastEditedAt || note.updatedAt).toLocaleString()}`,
      '',
    ];

    if (note.tags) {
      let tags: string[] = [];
      try {
        tags = typeof note.tags === 'string' ? JSON.parse(note.tags) : note.tags;
      } catch {}
      if (tags && tags.length > 0) {
        lines.push(`**Tags**: ${tags.map((t) => `\`#${t}\``).join(' ')}`);
        lines.push('');
      }
    }

    const plain = content.plainText || note.plainText || '';
    if (plain) {
      lines.push(plain);
      lines.push('');
    }

    if (content.checklists && content.checklists.length > 0) {
      lines.push('### Tasks & Checklists');
      content.checklists.forEach((item: any) => {
        const indent = '  '.repeat(item.indent || 0);
        const mark = item.completed ? '[x]' : '[ ]';
        lines.push(`${indent}- ${mark} ${item.text}`);
      });
      lines.push('');
    }

    if (content.drawings && content.drawings.length > 0) {
      lines.push(`*Note: Contains ${content.drawings.length} freehand drawing stroke(s).*`);
      lines.push('');
    }

    if (content.attachments && content.attachments.length > 0) {
      lines.push('### File Attachments');
      content.attachments.forEach((att: any) => {
        lines.push(`- [${att.name}](${att.url}) (${(att.size / 1024).toFixed(1)} KB)`);
      });
      lines.push('');
    }

    const mdOutput = lines.join('\n');
    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: Buffer.from(mdOutput, 'utf-8'),
      mimeType: 'text/markdown; charset=utf-8',
      filename: `${safeTitle}.md`,
      extension: 'md',
      wordCount: mdOutput.split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 3. Export to Standalone HTML (.html)
   */
  static async exportToHtml(note: any, theme: 'dark' | 'light' = 'dark'): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const isDark = theme === 'dark';
    const bg = isDark ? '#090d16' : '#ffffff';
    const cardBg = isDark ? '#0f172a' : '#f8fafc';
    const text = isDark ? '#f1f5f9' : '#0f172a';
    const muted = isDark ? '#94a3b8' : '#64748b';
    const border = isDark ? '#1e293b' : '#e2e8f0';
    const accent = '#6366f1';

    const bodyHtml = content.bodyHtml || `<p>${content.plainText || ''}</p>`;

    let checklistsHtml = '';
    if (content.checklists && content.checklists.length > 0) {
      const items = content.checklists
        .map(
          (c: any) =>
            `<li style="margin-left:${(c.indent || 0) * 1.5}rem; margin-bottom:0.25rem;">
              <input type="checkbox" ${c.completed ? 'checked' : ''} disabled style="margin-right:0.5rem;"/>
              <span style="${c.completed ? 'text-decoration:line-through; opacity:0.6;' : ''}">${c.text}</span>
            </li>`
        )
        .join('');
      checklistsHtml = `
        <div style="margin-top:2rem; padding:1.25rem; background:${isDark ? '#1e293b50' : '#f1f5f9'}; border-radius:1rem; border:1px solid ${border};">
          <h3 style="margin-top:0; color:${text}; font-size:1.1rem;">Checklists</h3>
          <ul style="list-style:none; padding-left:0; margin:0;">${items}</ul>
        </div>
      `;
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${title} - NexaVault Notes</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: ${bg}; color: ${text}; padding: 2rem 1rem; line-height: 1.6; }
    .container { max-width: 800px; margin: 0 auto; background: ${cardBg}; padding: 2.5rem; border-radius: 1.5rem; border: 1px solid ${border}; box-shadow: 0 10px 30px rgba(0,0,0,0.2); }
    h1 { color: ${accent}; margin-top: 0; font-size: 2rem; border-bottom: 2px solid ${border}; padding-bottom: 0.75rem; }
    .meta { font-size: 0.85rem; color: ${muted}; margin-bottom: 2rem; }
    .content { font-size: 1rem; }
    .content p { margin: 0.75rem 0; }
    .footer { margin-top: 3rem; pt: 1rem; border-top: 1px solid ${border}; font-size: 0.75rem; color: ${muted}; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${title}</h1>
    <div class="meta">
      Revision v${note.version || 1} &bull; Exported from NexaVault Notes on ${new Date().toLocaleString()}
    </div>
    <div class="content">
      ${bodyHtml}
    </div>
    ${checklistsHtml}
    <div class="footer">
      Protected by NexaVault Secure Platform &bull; Zero-Knowledge Cloud &bull; ISO/IEC 27001 Aligned
    </div>
  </div>
</body>
</html>`;

    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();
    return {
      buffer: Buffer.from(html, 'utf-8'),
      mimeType: 'text/html; charset=utf-8',
      filename: `${safeTitle}.html`,
      extension: 'html',
      wordCount: (content.plainText || '').split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 4. Export to PDF (.pdf) using pdf-lib
   * Multi-page pagination, headers, footers, checklist state
   */
  static async exportToPdf(note: any, options: { mode?: 'rendered' | 'original' | 'annotated' } = {}): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    // If PDF note and user requested original PDF or annotated PDF
    if (content.pdfDocument?.fileId && (options.mode === 'original' || options.mode === 'annotated')) {
      const pdfFile = await prisma.fileItem.findFirst({
        where: { id: content.pdfDocument.fileId },
        include: { physicalObject: true },
      });
      if (pdfFile && pdfFile.physicalObject?.storageKey) {
        try {
          const { getStorageProvider } = await import('@/lib/storage');
          const storage = getStorageProvider();
          const rawPdfBuffer = await storage.download(pdfFile.physicalObject.storageKey);
          const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();
          return {
            buffer: rawPdfBuffer,
            mimeType: 'application/pdf',
            filename: `${safeTitle}_${options.mode}.pdf`,
            extension: 'pdf',
            wordCount: 0,
          };
        } catch {}
      }
    }

    // Generate clean paginated PDF document
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pageWidth = 595.28; // A4
    const pageHeight = 841.89;
    const margin = 50;
    const usableWidth = pageWidth - margin * 2;

    let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    let currentY = pageHeight - margin;

    // Header Title
    currentPage.drawText(title, {
      x: margin,
      y: currentY - 24,
      size: 20,
      font: fontBold,
      color: rgb(0.2, 0.25, 0.7),
    });
    currentY -= 40;

    // Subtitle metadata
    currentPage.drawText(`Revision v${note.version || 1}  •  Exported on ${new Date().toLocaleDateString()}`, {
      x: margin,
      y: currentY,
      size: 9,
      font,
      color: rgb(0.4, 0.45, 0.5),
    });
    currentY -= 20;

    // Divider Line
    currentPage.drawLine({
      start: { x: margin, y: currentY },
      end: { x: pageWidth - margin, y: currentY },
      thickness: 1,
      color: rgb(0.8, 0.85, 0.9),
    });
    currentY -= 25;

    // Body Text Lines
    const text = content.plainText || note.plainText || '';
    const paragraphs = text.split('\n');

    for (const para of paragraphs) {
      if (!para.trim()) {
        currentY -= 12;
        continue;
      }

      // Word wrapping
      const words = para.split(' ');
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const textWidth = font.widthOfTextAtSize(testLine, 11);

        if (textWidth > usableWidth) {
          if (currentY < margin + 40) {
            currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
            currentY = pageHeight - margin;
          }
          currentPage.drawText(currentLine, {
            x: margin,
            y: currentY,
            size: 11,
            font,
            color: rgb(0.15, 0.15, 0.2),
          });
          currentY -= 16;
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }

      if (currentLine) {
        if (currentY < margin + 40) {
          currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
          currentY = pageHeight - margin;
        }
        currentPage.drawText(currentLine, {
          x: margin,
          y: currentY,
          size: 11,
          font,
          color: rgb(0.15, 0.15, 0.2),
        });
        currentY -= 18;
      }
    }

    // Checklists if any
    if (content.checklists && content.checklists.length > 0) {
      currentY -= 15;
      if (currentY < margin + 60) {
        currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
        currentY = pageHeight - margin;
      }

      currentPage.drawText('Checklists:', {
        x: margin,
        y: currentY,
        size: 12,
        font: fontBold,
        color: rgb(0.2, 0.25, 0.5),
      });
      currentY -= 18;

      for (const item of content.checklists) {
        if (currentY < margin + 40) {
          currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
          currentY = pageHeight - margin;
        }
        const indentOffset = (item.indent || 0) * 15;
        const marker = item.completed ? '[X]' : '[ ]';
        currentPage.drawText(`${marker}  ${item.text}`, {
          x: margin + indentOffset,
          y: currentY,
          size: 10,
          font,
          color: item.completed ? rgb(0.5, 0.5, 0.5) : rgb(0.15, 0.15, 0.2),
        });
        currentY -= 16;
      }
    }

    // Draw page numbers on all pages
    const pageCount = pdfDoc.getPageCount();
    for (let i = 0; i < pageCount; i++) {
      const p = pdfDoc.getPage(i);
      p.drawText(`Page ${i + 1} of ${pageCount}  •  NexaVault Notes`, {
        x: margin,
        y: 25,
        size: 8,
        font,
        color: rgb(0.6, 0.6, 0.6),
      });
    }

    const pdfBytes = await pdfDoc.save();
    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: Buffer.from(pdfBytes),
      mimeType: 'application/pdf',
      filename: `${safeTitle}.pdf`,
      extension: 'pdf',
      wordCount: text.split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 5. Export to PNG Image (.png) using Sharp SVG Rendering
   */
  static async exportToPng(note: any): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const escapeXml = (str: string) =>
      str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

    const text = (content.plainText || note.plainText || '').replace(/[&<>"']/g, ' ');
    const previewLines = text.split('\n').filter(Boolean).slice(0, 10);
    const dateStr = new Date(note.lastEditedAt || note.updatedAt).toLocaleDateString();

    const textSvgElements = previewLines
      .map((line: string, idx: number) => {
        const truncated = line.length > 55 ? `${line.substring(0, 52)}...` : line;
        return `<text x="50" y="${160 + idx * 28}" font-family="sans-serif" font-size="16" fill="#cbd5e1">${escapeXml(truncated)}</text>`;
      })
      .join('\n');

    const svg = `<svg width="800" height="600" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#0f172a;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#1e1b4b;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="800" height="600" rx="24" fill="url(#grad)" stroke="#312e81" stroke-width="2"/>
      
      <!-- Brand & Version -->
      <text x="50" y="55" font-family="sans-serif" font-size="12" font-weight="bold" fill="#818cf8" letter-spacing="1.5">NEXAVAULT NOTES WORKSPACE</text>
      <text x="750" y="55" font-family="sans-serif" font-size="12" font-weight="bold" fill="#64748b" text-anchor="end">v${note.version || 1} &#8226; ${dateStr}</text>
      
      <!-- Title -->
      <text x="50" y="105" font-family="sans-serif" font-size="28" font-weight="bold" fill="#ffffff">${escapeXml(title.substring(0, 38))}</text>
      <line x1="50" y1="125" x2="750" y2="125" stroke="#334155" stroke-width="1.5"/>
      
      <!-- Body Text -->
      ${textSvgElements}
      
      <!-- Footer Badges -->
      <rect x="50" y="530" width="160" height="28" rx="14" fill="#1e293b" />
      <text x="130" y="548" font-family="sans-serif" font-size="11" fill="#94a3b8" text-anchor="middle">Multi-Modal Encrypted</text>
      
      <text x="750" y="548" font-family="sans-serif" font-size="11" fill="#64748b" text-anchor="end">Exported via NexaVault Studio</text>
    </svg>`;

    const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: pngBuffer,
      mimeType: 'image/png',
      filename: `${safeTitle}.png`,
      extension: 'png',
      wordCount: text.split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 6. Export to DOCX (.docx)
   * Constructs a standard compliant OpenXML DOCX archive
   */
  static async exportToDocx(note: any): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const text = content.plainText || note.plainText || '';
    const paragraphs = text.split('\n');

    const escapeXml = (str: string) =>
      str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const paragraphsXml = paragraphs
      .map(
        (p: string) => `<w:p>
          <w:r>
            <w:t>${escapeXml(p)}</w:t>
          </w:r>
        </w:p>`
      )
      .join('\n');

    let checklistXml = '';
    if (content.checklists && content.checklists.length > 0) {
      checklistXml = content.checklists
        .map(
          (c: any) => `<w:p>
            <w:pPr><w:ind w:left="${(c.indent || 0) * 360}"/></w:pPr>
            <w:r>
              <w:rPr><w:b/></w:rPr>
              <w:t>${c.completed ? '[X] ' : '[ ] '}</w:t>
            </w:r>
            <w:r>
              <w:t>${escapeXml(c.text)}</w:t>
            </w:r>
          </w:p>`
        )
        .join('\n');
    }

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr>
        <w:pStyle w:val="Heading1"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="48"/></w:rPr>
        <w:t>${escapeXml(title)}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:rPr><w:i/><w:color w:val="718096"/></w:rPr>
        <w:t>Revision v${note.version || 1} - Exported from NexaVault Notes on ${new Date().toLocaleDateString()}</w:t>
      </w:r>
    </w:p>
    ${paragraphsXml}
    ${checklistXml}
  </w:body>
</w:document>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    // Build standard ZIP buffer for DOCX container
    const zipBuffer = await this.createZipArchive([
      { name: '[Content_Types].xml', content: Buffer.from(contentTypesXml, 'utf-8') },
      { name: '_rels/.rels', content: Buffer.from(relsXml, 'utf-8') },
      { name: 'word/document.xml', content: Buffer.from(documentXml, 'utf-8') },
    ]);

    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: zipBuffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      filename: `${safeTitle}.docx`,
      extension: 'docx',
      wordCount: text.split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 7. Export to Structured JSON (.json)
   */
  static async exportToJson(note: any): Promise<ExportResult> {
    const title = note.title || 'Untitled Note';
    let content: any = {};
    try {
      content = typeof note.content === 'string' ? JSON.parse(note.content) : note.content;
    } catch {}

    const payload = {
      format: 'NEXAVAULT_NOTE_EXCHANGE_V1',
      exportedAt: new Date().toISOString(),
      note: {
        id: note.id,
        title,
        version: note.version || 1,
        type: note.type || 'RICH_TEXT',
        color: note.color || 'default',
        tags: typeof note.tags === 'string' ? JSON.parse(note.tags || '[]') : note.tags || [],
        isPinned: !!note.isPinned,
        isFavorite: !!note.isFavorite,
        isArchived: !!note.isArchived,
        lastEditedAt: note.lastEditedAt || note.updatedAt,
        content,
      },
    };

    const jsonString = JSON.stringify(payload, null, 2);
    const safeTitle = (title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'note').toLowerCase();

    return {
      buffer: Buffer.from(jsonString, 'utf-8'),
      mimeType: 'application/json',
      filename: `${safeTitle}.json`,
      extension: 'json',
      wordCount: (content.plainText || '').split(/\s+/).filter(Boolean).length,
    };
  }

  /**
   * 8. Export to Encrypted NexaVault Container (.nexanote)
   * Uses AES-256-GCM authenticated container with PBKDF2 key derivation
   */
  static async exportToEncryptedBackup(note: any, passphrase?: string): Promise<ExportResult> {
    const jsonResult = await this.exportToJson(note);
    const rawBytes = jsonResult.buffer;

    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const secret = passphrase || 'nexavault-sovereign-note-key';
    const key = crypto.pbkdf2Sync(secret, salt, 100000, 32, 'sha256');

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(rawBytes), cipher.final()]);
    const tag = cipher.getAuthTag();

    const container = {
      magic: 'NEXANOTE_ENC_V1',
      cipher: 'AES-256-GCM',
      iterations: 100000,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      payload: encrypted.toString('base64'),
      exportedAt: new Date().toISOString(),
    };

    const safeTitle = (note.title ? note.title.replace(/[^a-zA-Z0-9_-]/g, '_') : 'note').toLowerCase();
    const containerBuffer = Buffer.from(JSON.stringify(container, null, 2), 'utf-8');

    return {
      buffer: containerBuffer,
      mimeType: 'application/octet-stream',
      filename: `${safeTitle}.nexanote`,
      extension: 'nexanote',
      wordCount: jsonResult.wordCount,
    };
  }

  /**
   * Save an exported note directly into NexaVault Drive files
   */
  static async saveExportToDrive(
    userId: string,
    exportResult: ExportResult,
    folderId?: string | null
  ): Promise<any> {
    // Check idempotency: avoid duplicate file if already saved recently
    const existing = await prisma.fileItem.findFirst({
      where: {
        userId,
        name: exportResult.filename,
        folderId: folderId || null,
        deletedAt: null,
      },
    });

    if (existing) {
      return existing;
    }

    return await UploadService.processAndStoreFile({
      userId,
      filename: exportResult.filename,
      mimeType: exportResult.mimeType,
      size: exportResult.buffer.length,
      folderId: folderId || null,
      buffer: exportResult.buffer,
    });
  }

  /**
   * Minimal In-Memory ZIP Archive Builder (RFC 1951 Deflate)
   */
  private static async createZipArchive(files: { name: string; content: Buffer }[]): Promise<Buffer> {
    const parts: Buffer[] = [];
    const centralDirectory: Buffer[] = [];
    let offset = 0;

    for (const f of files) {
      const nameBuffer = Buffer.from(f.name, 'utf-8');
      const compressed = zlib.deflateRawSync(f.content);
      const crc = this.computeCrc32(f.content);

      // Local File Header
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0); // signature
      header.writeUInt16LE(20, 4);         // version needed
      header.writeUInt16LE(0, 6);          // flags
      header.writeUInt16LE(8, 8);          // compression (deflate)
      header.writeUInt16LE(0, 10);         // time
      header.writeUInt16LE(0, 12);         // date
      header.writeUInt32LE(crc, 14);       // crc32
      header.writeUInt32LE(compressed.length, 18); // comp size
      header.writeUInt32LE(f.content.length, 22);   // uncomp size
      header.writeUInt16LE(nameBuffer.length, 26);  // filename len
      header.writeUInt16LE(0, 28);                  // extra len

      parts.push(header, nameBuffer, compressed);

      // Central Directory Header
      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0);
      cd.writeUInt16LE(20, 4);
      cd.writeUInt16LE(20, 6);
      cd.writeUInt16LE(0, 8);
      cd.writeUInt16LE(8, 10);
      cd.writeUInt16LE(0, 12);
      cd.writeUInt16LE(0, 14);
      cd.writeUInt32LE(crc, 16);
      cd.writeUInt32LE(compressed.length, 20);
      cd.writeUInt32LE(f.content.length, 24);
      cd.writeUInt16LE(nameBuffer.length, 28);
      cd.writeUInt16LE(0, 30); // extra len
      cd.writeUInt16LE(0, 32); // comment len
      cd.writeUInt16LE(0, 34); // disk start
      cd.writeUInt16LE(0, 36); // internal attr
      cd.writeUInt32LE(0, 38); // external attr
      cd.writeUInt32LE(offset, 42); // local header offset

      centralDirectory.push(cd, nameBuffer);
      offset += header.length + nameBuffer.length + compressed.length;
    }

    const cdBuffer = Buffer.concat(centralDirectory);

    // End of Central Directory
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(cdBuffer.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...parts, cdBuffer, eocd]);
  }

  private static computeCrc32(buf: Buffer): number {
    let crc = ~0;
    for (let i = 0; i < buf.length; i++) {
      crc = (crc >>> 8) ^ this.crcTable[(crc ^ buf[i]) & 0xff];
    }
    return ~crc >>> 0;
  }

  private static crcTable: number[] = (() => {
    const table: number[] = [];
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c;
    }
    return table;
  })();
}
