import crypto from 'crypto';
import mammoth from 'mammoth';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { UniversalNoteSchema, NoteItemData } from '@/types/notes';

async function parsePdf(buffer: Buffer): Promise<{ text: string; numpages: number }> {
  // Dynamically load pdf-parse implementation directly to avoid index.js debug test file ENOENT
  const pdfMod = await import('pdf-parse/lib/pdf-parse.js');
  const pdf = (pdfMod.default || pdfMod) as any;
  return pdf(buffer);
}

export interface ImportPreviewReport {
  filename: string;
  fileSize: number;
  detectedFormat: string;
  parsedTitle: string;
  previewText: string;
  wordCount: number;
  supportedFeatures: string[];
  unsupportedFeatures: string[];
  samsungNotesNotice: string;
  canImport: boolean;
}

export class NoteImportService {
  private static readonly SAMSUNG_NOTES_DISCLAIMER =
    'Notice: Samsung Notes proprietary binary formats (.sdoc, .spd) use an undocumented encrypted container without a public specification. To import from Samsung Notes: In Samsung Notes, tap Share/Save As -> Export as PDF, DOCX, or Text file, then upload here for 100% full fidelity.';

  /**
   * Inspect a file and return an import validation preview report
   */
  static async generateImportPreview(
    filename: string,
    mimeType: string,
    buffer: Buffer
  ): Promise<ImportPreviewReport> {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    let detectedFormat = 'UNKNOWN';
    let parsedTitle = filename.replace(/\.[^/.]+$/, '');
    let previewText = '';
    let wordCount = 0;
    const supportedFeatures: string[] = [];
    const unsupportedFeatures: string[] = [];
    let canImport = true;

    try {
      if (ext === 'txt') {
        detectedFormat = 'TXT';
        previewText = buffer.toString('utf-8');
        const firstLine = previewText.split('\n')[0]?.trim();
        if (firstLine) parsedTitle = firstLine.substring(0, 80);
        supportedFeatures.push('Plain Text', 'Paragraphs', 'Line breaks');
      } else if (ext === 'md' || ext === 'markdown') {
        detectedFormat = 'MARKDOWN';
        previewText = buffer.toString('utf-8');
        const titleMatch = previewText.match(/^#\s+(.+)$/m);
        if (titleMatch) parsedTitle = titleMatch[1].trim();
        supportedFeatures.push('Headings (#)', 'Checklists (- [ ])', 'Bullet lists', 'Bold/Italic', 'Code blocks');
      } else if (ext === 'html' || ext === 'htm') {
        detectedFormat = 'HTML';
        const html = buffer.toString('utf-8');
        const titleMatch = html.match(/<title>(.*?)<\/title>/i) || html.match(/<h1[^>]*>(.*?)<\/h1>/i);
        if (titleMatch) parsedTitle = titleMatch[1].replace(/<[^>]*>/g, '').trim();
        previewText = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        supportedFeatures.push('Rich Text formatting', 'Inline HTML styling', 'Lists', 'Tables');
        unsupportedFeatures.push('Dynamic JavaScript scripts (sanitized)', 'External tracking iframes');
      } else if (ext === 'docx') {
        detectedFormat = 'DOCX';
        const result = await mammoth.extractRawText({ buffer });
        previewText = result.value || '';
        const firstLine = previewText.split('\n')[0]?.trim();
        if (firstLine) parsedTitle = firstLine.substring(0, 80);
        supportedFeatures.push('Word paragraphs', 'Headings', 'Text styles', 'Bullet lists');
        unsupportedFeatures.push('VBA macros', 'Complex Word SmartArt', 'Active controls');
      } else if (ext === 'pdf') {
        detectedFormat = 'PDF';
        const pdfData = await parsePdf(buffer);
        previewText = pdfData.text || '';
        const firstLine = previewText.split('\n')[0]?.trim();
        if (firstLine) parsedTitle = firstLine.substring(0, 80);
        supportedFeatures.push('Page text extraction', 'Multi-page document structure', 'PDF preview linking');
        unsupportedFeatures.push('Editable vector vector text streams (stored as reference document)');
      } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
        detectedFormat = 'IMAGE';
        const metadata = await sharp(buffer).metadata();
        previewText = `[Image document: ${metadata.width}x${metadata.height}px, format: ${metadata.format}]`;
        supportedFeatures.push('Visual image canvas note', 'Embedded note attachment');
      } else if (['mp3', 'wav', 'webm', 'm4a', 'ogg'].includes(ext)) {
        detectedFormat = 'AUDIO';
        previewText = `[Audio recording file: ${(buffer.length / 1024 / 1024).toFixed(2)} MB]`;
        supportedFeatures.push('Voice note attachment', 'Audio player integration', 'Synchronized bookmarks');
      } else if (ext === 'json') {
        detectedFormat = 'JSON';
        const json = JSON.parse(buffer.toString('utf-8'));
        if (json.note?.title) parsedTitle = json.note.title;
        else if (json.title) parsedTitle = json.title;
        previewText = json.note?.content?.plainText || json.content?.plainText || JSON.stringify(json).substring(0, 200);
        supportedFeatures.push('Structured UniversalNoteSchema', 'Drawings', 'Voice memos', 'Attachments', 'Checklists');
      } else if (ext === 'nexanote' || ext === 'enc') {
        detectedFormat = 'NEXANOTE_ENCRYPTED';
        const container = JSON.parse(buffer.toString('utf-8'));
        if (container.magic !== 'NEXANOTE_ENC_V1') {
          throw new Error('Unrecognized encrypted container format');
        }
        previewText = `[Encrypted NexaVault Backup Container: ${container.cipher}, ${container.iterations} iterations]`;
        supportedFeatures.push('Zero-knowledge authenticated decryption (AES-256-GCM)', 'Full note restoration');
      } else if (['sdoc', 'spd'].includes(ext)) {
        detectedFormat = 'SAMSUNG_NOTES_NATIVE';
        canImport = false;
        previewText = 'Proprietary binary Samsung Notes format';
        unsupportedFeatures.push('Direct binary .sdoc/.spd decoding (undocumented proprietary specification)');
      } else {
        detectedFormat = 'UNSUPPORTED';
        canImport = false;
        previewText = 'File type is not currently supported for note import.';
      }
    } catch (err: any) {
      canImport = false;
      previewText = `Error analyzing file: ${err.message}`;
    }

    wordCount = previewText.split(/\s+/).filter(Boolean).length;

    return {
      filename,
      fileSize: buffer.length,
      detectedFormat,
      parsedTitle: parsedTitle || 'Imported Note',
      previewText: previewText.substring(0, 300),
      wordCount,
      supportedFeatures,
      unsupportedFeatures,
      samsungNotesNotice: this.SAMSUNG_NOTES_DISCLAIMER,
      canImport,
    };
  }

  /**
   * Import file into a persistent NoteItem
   */
  static async importNote(
    userId: string,
    filename: string,
    mimeType: string,
    buffer: Buffer,
    targetFolderId?: string | null,
    passphrase?: string
  ): Promise<NoteItemData> {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    let title = filename.replace(/\.[^/.]+$/, '');
    let bodyHtml = '';
    let plainText = '';
    let type = 'RICH_TEXT';
    let checklists: any[] = [];
    let tags: string[] = ['imported'];
    let drawings: any[] = [];
    let audioRecordings: any[] = [];
    let attachments: any[] = [];
    let pdfDocument: any = undefined;

    if (ext === 'txt') {
      plainText = buffer.toString('utf-8');
      const lines = plainText.split('\n');
      if (lines[0]?.trim()) title = lines[0].trim().substring(0, 80);
      bodyHtml = `<p>${plainText.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`;
    } else if (ext === 'md' || ext === 'markdown') {
      plainText = buffer.toString('utf-8');
      const lines = plainText.split('\n');
      const checklistItems: any[] = [];
      const cleanLines: string[] = [];

      for (const line of lines) {
        const titleMatch = line.match(/^#\s+(.+)$/);
        if (titleMatch && title === filename.replace(/\.[^/.]+$/, '')) {
          title = titleMatch[1].trim();
          continue;
        }

        const chkMatch = line.match(/^(\s*)-\s+\[([ xX])\]\s+(.+)$/);
        if (chkMatch) {
          const indent = Math.floor((chkMatch[1]?.length || 0) / 2);
          const completed = chkMatch[2].toLowerCase() === 'x';
          const text = chkMatch[3].trim();
          checklistItems.push({
            id: `chk_${Date.now()}_${checklistItems.length}`,
            text,
            completed,
            indent: Math.min(indent, 2),
            order: checklistItems.length,
          });
        } else {
          cleanLines.push(line);
        }
      }

      checklists = checklistItems;
      bodyHtml = `<p>${cleanLines.join('\n').replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`;
      tags.push('markdown');
    } else if (ext === 'html' || ext === 'htm') {
      const html = buffer.toString('utf-8');
      const titleMatch = html.match(/<title>(.*?)<\/title>/i) || html.match(/<h1[^>]*>(.*?)<\/h1>/i);
      if (titleMatch) title = titleMatch[1].replace(/<[^>]*>/g, '').trim();
      bodyHtml = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
      plainText = bodyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (ext === 'docx') {
      const { value: convertedHtml } = await mammoth.convertToHtml({ buffer });
      const { value: rawText } = await mammoth.extractRawText({ buffer });
      bodyHtml = convertedHtml;
      plainText = rawText;
      const firstLine = plainText.split('\n')[0]?.trim();
      if (firstLine) title = firstLine.substring(0, 80);
      tags.push('docx');
    } else if (ext === 'pdf') {
      const pdfData = await parsePdf(buffer);
      plainText = pdfData.text || '';
      bodyHtml = `<p>${plainText.substring(0, 2000).replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`;
      const firstLine = plainText.split('\n')[0]?.trim();
      if (firstLine) title = firstLine.substring(0, 80);
      type = 'PDF_ANNOTATION';
      tags.push('pdf');
      pdfDocument = {
        totalPages: pdfData.numpages || 1,
        pageNotes: {},
        annotations: [],
      };
    } else if (ext === 'json') {
      const json = JSON.parse(buffer.toString('utf-8'));
      const noteData = json.note || json;
      title = noteData.title || title;
      type = noteData.type || 'RICH_TEXT';
      tags = Array.isArray(noteData.tags) ? noteData.tags : tags;

      const content = noteData.content || {};
      bodyHtml = content.bodyHtml || '';
      plainText = content.plainText || '';
      checklists = content.checklists || [];
      drawings = content.drawings || [];
      audioRecordings = content.audioRecordings || [];
      attachments = content.attachments || [];
      pdfDocument = content.pdfDocument;
    } else if (ext === 'nexanote' || ext === 'enc') {
      const container = JSON.parse(buffer.toString('utf-8'));
      if (container.magic !== 'NEXANOTE_ENC_V1') {
        throw new Error('Invalid encrypted backup format');
      }

      const salt = Buffer.from(container.salt, 'base64');
      const iv = Buffer.from(container.iv, 'base64');
      const tag = Buffer.from(container.tag, 'base64');
      const ciphertext = Buffer.from(container.payload, 'base64');

      const secret = passphrase || 'nexavault-sovereign-note-key';
      const key = crypto.pbkdf2Sync(secret, salt, container.iterations || 100000, 32, 'sha256');

      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

      const parsed = JSON.parse(decrypted.toString('utf-8'));
      const noteData = parsed.note || parsed;
      title = noteData.title || title;
      type = noteData.type || 'RICH_TEXT';
      tags = noteData.tags || tags;

      const content = noteData.content || {};
      bodyHtml = content.bodyHtml || '';
      plainText = content.plainText || '';
      checklists = content.checklists || [];
      drawings = content.drawings || [];
      audioRecordings = content.audioRecordings || [];
      attachments = content.attachments || [];
      pdfDocument = content.pdfDocument;
    } else {
      throw new Error(`Unsupported import format "${ext}". Please use TXT, Markdown, HTML, DOCX, PDF, or JSON.`);
    }

    const universalContent: UniversalNoteSchema = {
      schemaVersion: 1,
      bodyHtml: bodyHtml || `<p>${plainText}</p>`,
      plainText: plainText || '',
      checklists,
      drawings,
      audioRecordings,
      attachments,
      pdfDocument,
    };

    const note = await prisma.noteItem.create({
      data: {
        userId,
        folderId: targetFolderId || null,
        title: title.trim() || 'Imported Note',
        content: JSON.stringify(universalContent),
        plainText: plainText || '',
        type,
        color: 'default',
        tags: JSON.stringify(tags),
        hasHandwriting: drawings.length > 0,
        hasAudio: audioRecordings.length > 0,
        hasPdf: !!pdfDocument,
        hasAttachments: attachments.length > 0,
        version: 1,
        lastEditedAt: new Date(),
      },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true },
        },
      },
    });

    // Create initial version snapshot
    await prisma.noteVersion.create({
      data: {
        noteId: note.id,
        version: 1,
        title: note.title,
        content: note.content,
        summary: `Imported from file "${filename}"`,
        changeSource: 'IMPORT',
        authorId: userId,
      },
    });

    return {
      ...note,
      content: universalContent,
      tags,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
      lastEditedAt: note.lastEditedAt.toISOString(),
      deletedAt: null,
    } as any;
  }
}
