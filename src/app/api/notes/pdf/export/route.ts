import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import { UploadService } from '@/lib/services/uploadService';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { NotePdfAnnotation } from '@/types/notes';

export const dynamic = 'force-dynamic';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return { r: 0.2, g: 0.4, b: 0.9 }; // fallback blue
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function parsePageRange(rangeStr: string, totalPages: number): number[] {
  const pages = new Set<number>();
  const parts = rangeStr.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Math.max(1, parseInt(startStr, 10) || 1);
      const end = Math.min(totalPages, parseInt(endStr, 10) || totalPages);
      for (let i = start; i <= end; i++) {
        pages.add(i - 1); // 0-based
      }
    } else {
      const p = parseInt(part, 10);
      if (!isNaN(p) && p >= 1 && p <= totalPages) {
        pages.add(p - 1); // 0-based
      }
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const {
      fileId,
      pdfBase64,
      annotations = [],
      pageRange,
      action = 'download', // 'download' | 'save_drive' | 'export_json' | 'export_markdown'
      exportFilename = 'annotated_document.pdf',
      targetFolderId = null,
      pageNotes = {},
      bookmarks = [],
    } = body;

    // 1. JSON Export
    if (action === 'export_json') {
      return NextResponse.json({
        exportDate: new Date().toISOString(),
        fileId: fileId || null,
        totalPages: 0,
        annotationsCount: annotations.length,
        annotations,
        pageNotes,
        bookmarks,
      });
    }

    // 2. Markdown Study Guide Export
    if (action === 'export_markdown') {
      const lines: string[] = [];
      lines.push(`# PDF Study Notes & Annotations: ${exportFilename.replace(/\.pdf$/i, '')}`);
      lines.push(`*Generated on ${new Date().toLocaleDateString()} via NexaVault PDF Annotation Studio*\n`);

      if (bookmarks && bookmarks.length > 0) {
        lines.push(`### 📑 Bookmarked Pages`);
        lines.push(bookmarks.map((p: number) => `- Page ${p + 1}`).join('\n'));
        lines.push('');
      }

      if (Object.keys(pageNotes).length > 0) {
        lines.push(`### 📝 Page-Specific Notes`);
        for (const [pageIdx, noteText] of Object.entries(pageNotes)) {
          lines.push(`#### Page ${Number(pageIdx) + 1}\n${noteText}\n`);
        }
      }

      lines.push(`### 🖍️ Annotations & Highlights (${annotations.length})`);
      const grouped = annotations.reduce((acc: Record<number, NotePdfAnnotation[]>, ann: NotePdfAnnotation) => {
        const p = ann.pageIndex ?? 0;
        if (!acc[p]) acc[p] = [];
        acc[p].push(ann);
        return acc;
      }, {});

      for (const [pageIdx, pageAnns] of Object.entries(grouped)) {
        lines.push(`#### Page ${Number(pageIdx) + 1}`);
        for (const ann of (pageAnns as NotePdfAnnotation[])) {
          if (ann.type === 'highlight' && ann.text) {
            lines.push(`- **[Highlight ${ann.color || 'yellow'}]**: "${ann.text}"`);
          } else if (ann.type === 'comment') {
            lines.push(`- **[Sticky Comment by ${ann.author || 'User'}]**: ${ann.text}`);
            if (ann.comments && ann.comments.length > 0) {
              for (const reply of ann.comments) {
                lines.push(`  - *Reply by ${reply.author}*: ${reply.text}`);
              }
            }
          } else if (ann.type === 'text') {
            lines.push(`- **[Text Annotation]**: "${ann.text}"`);
          } else if (ann.type === 'shape') {
            lines.push(`- **[Shape: ${ann.shapeType || 'box'}]** on page`);
          } else if (ann.type === 'drawing') {
            lines.push(`- **[Freehand Pen Stroke]** (${ann.points?.length || 0} points)`);
          }
        }
        lines.push('');
      }

      const mdContent = lines.join('\n');
      return new NextResponse(mdContent, {
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${exportFilename.replace(/\.pdf$/i, '')}_annotations.md"`,
        },
      });
    }

    // 3. Binary PDF Export (Download or Save to NexaVault Drive)
    let pdfBuffer: Buffer;

    if (fileId) {
      // Validate permission strictly
      const auth = await SharingService.checkFilePermission(fileId, user.userId, 'VIEW');
      if (!auth.granted || !auth.file) {
        return NextResponse.json({ error: 'Forbidden: Access to this file is not permitted' }, { status: 403 });
      }

      const storage = getStorageProvider();
      pdfBuffer = await storage.download(auth.file.physicalObject.storageKey);
    } else if (pdfBase64) {
      pdfBuffer = Buffer.from(pdfBase64.replace(/^data:application\/pdf;base64,/, ''), 'base64');
    } else {
      return NextResponse.json({ error: 'fileId or pdfBase64 is required for PDF export' }, { status: 400 });
    }

    // Load PDF using pdf-lib
    const srcDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
    let doc = srcDoc;

    const totalPages = doc.getPageCount();
    let hasSignatureWarning = false;

    // Check if the original PDF contains digital signature dictionaries
    try {
      const acroForm = doc.getForm();
      const fields = acroForm.getFields();
      if (fields.some((f) => f.constructor.name.includes('Signature'))) {
        hasSignatureWarning = true;
      }
    } catch {
      // PDF does not have interactive acroform
    }

    // Handle Page Range Extraction if requested
    let pageMapping: number[] = [];
    if (pageRange && typeof pageRange === 'string' && pageRange.trim().length > 0) {
      const selectedPages = parsePageRange(pageRange, totalPages);
      if (selectedPages.length > 0 && selectedPages.length < totalPages) {
        const prunedDoc = await PDFDocument.create();
        const copiedPages = await prunedDoc.copyPages(srcDoc, selectedPages);
        copiedPages.forEach((p) => prunedDoc.addPage(p));
        doc = prunedDoc;
        pageMapping = selectedPages;
      }
    }

    const helveticaFont = await doc.embedFont(StandardFonts.Helvetica);

    // Render annotations onto pages
    for (const ann of annotations as NotePdfAnnotation[]) {
      let targetPageIndex = ann.pageIndex ?? 0;
      if (pageMapping.length > 0) {
        const mapped = pageMapping.indexOf(targetPageIndex);
        if (mapped === -1) continue; // page not in exported range
        targetPageIndex = mapped;
      }

      if (targetPageIndex < 0 || targetPageIndex >= doc.getPageCount()) continue;

      const page = doc.getPage(targetPageIndex);
      const W = page.getWidth();
      const H = page.getHeight();

      const colorRgb = hexToRgb(ann.color || '#FACC15');
      const pdfColor = rgb(colorRgb.r, colorRgb.g, colorRgb.b);

      // --- HIGHLIGHT ---
      if (ann.type === 'highlight' && ann.rect) {
        const x = ann.rect.x * W;
        const w = ann.rect.width * W;
        const h = ann.rect.height * H;
        const y = (1 - ann.rect.y - ann.rect.height) * H;
        page.drawRectangle({
          x: Math.max(0, x),
          y: Math.max(0, y),
          width: Math.min(W, w),
          height: Math.min(H, h),
          color: pdfColor,
          opacity: ann.opacity ?? 0.35,
        });
      }

      // --- TEXT ANNOTATION ---
      else if (ann.type === 'text' && ann.text && ann.rect) {
        const x = ann.rect.x * W;
        const h = ann.rect.height * H;
        const y = (1 - ann.rect.y - ann.rect.height) * H;
        const fontSize = Math.max(8, ann.fontSize || 12);

        // Optional background box
        if (ann.fillColor) {
          const bgRgb = hexToRgb(ann.fillColor);
          page.drawRectangle({
            x,
            y,
            width: ann.rect.width * W,
            height: h,
            color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
            opacity: 0.85,
          });
        }

        page.drawText(ann.text, {
          x,
          y: y + 2,
          size: fontSize,
          font: helveticaFont,
          color: pdfColor,
        });
      }

      // --- STICKY COMMENT ---
      else if (ann.type === 'comment' && ann.rect) {
        const x = ann.rect.x * W;
        const y = (1 - ann.rect.y) * H;
        // Draw comment badge
        page.drawCircle({
          x: x + 8,
          y: y - 8,
          size: 9,
          color: pdfColor,
          opacity: 0.9,
        });
        page.drawText('C', {
          x: x + 5,
          y: y - 12,
          size: 9,
          font: helveticaFont,
          color: rgb(1, 1, 1),
        });

        if (ann.text) {
          const previewText = ann.text.length > 40 ? ann.text.slice(0, 37) + '...' : ann.text;
          page.drawText(previewText, {
            x: x + 20,
            y: y - 12,
            size: 8,
            font: helveticaFont,
            color: rgb(0.2, 0.2, 0.2),
          });
        }
      }

      // --- UNDERLINE & STRIKETHROUGH ---
      else if (ann.type === 'underline' && ann.rect) {
        const x1 = ann.rect.x * W;
        const x2 = (ann.rect.x + ann.rect.width) * W;
        const y = (1 - ann.rect.y - ann.rect.height) * H;
        page.drawLine({
          start: { x: x1, y },
          end: { x: x2, y },
          thickness: ann.strokeWidth || 2,
          color: pdfColor,
          opacity: ann.opacity ?? 0.8,
        });
      } else if (ann.type === 'strikethrough' && ann.rect) {
        const x1 = ann.rect.x * W;
        const x2 = (ann.rect.x + ann.rect.width) * W;
        const y = (1 - ann.rect.y - ann.rect.height / 2) * H;
        page.drawLine({
          start: { x: x1, y },
          end: { x: x2, y },
          thickness: ann.strokeWidth || 2,
          color: pdfColor,
          opacity: ann.opacity ?? 0.8,
        });
      }

      // --- VECTOR SHAPES ---
      else if (ann.type === 'shape') {
        const strokeW = ann.strokeWidth || 2;
        if (ann.shapeType === 'rectangle' && ann.rect) {
          const x = ann.rect.x * W;
          const w = ann.rect.width * W;
          const h = ann.rect.height * H;
          const y = (1 - ann.rect.y - ann.rect.height) * H;
          page.drawRectangle({
            x,
            y,
            width: w,
            height: h,
            borderColor: pdfColor,
            borderWidth: strokeW,
            color: ann.fillColor ? rgb(hexToRgb(ann.fillColor).r, hexToRgb(ann.fillColor).g, hexToRgb(ann.fillColor).b) : undefined,
            opacity: ann.fillColor ? 0.35 : 1,
          });
        } else if (ann.shapeType === 'circle' && ann.rect) {
          const x = ann.rect.x * W + (ann.rect.width * W) / 2;
          const y = (1 - ann.rect.y - ann.rect.height / 2) * H;
          const xRadius = (ann.rect.width * W) / 2;
          const yRadius = (ann.rect.height * H) / 2;
          page.drawEllipse({
            x,
            y,
            xScale: xRadius,
            yScale: yRadius,
            borderColor: pdfColor,
            borderWidth: strokeW,
            color: ann.fillColor ? rgb(hexToRgb(ann.fillColor).r, hexToRgb(ann.fillColor).g, hexToRgb(ann.fillColor).b) : undefined,
            opacity: ann.fillColor ? 0.35 : 1,
          });
        } else if ((ann.shapeType === 'line' || ann.shapeType === 'arrow') && ann.startPoint && ann.endPoint) {
          const sx = ann.startPoint.x * W;
          const sy = (1 - ann.startPoint.y) * H;
          const ex = ann.endPoint.x * W;
          const ey = (1 - ann.endPoint.y) * H;
          page.drawLine({
            start: { x: sx, y: sy },
            end: { x: ex, y: ey },
            thickness: strokeW,
            color: pdfColor,
          });
        }
      }

      // --- FREEHAND PEN DRAWINGS ---
      else if (ann.type === 'drawing' && ann.points && ann.points.length > 1) {
        const pts = ann.points;
        const strokeW = ann.strokeWidth || 2;
        for (let i = 0; i < pts.length - 1; i++) {
          const p1 = pts[i];
          const p2 = pts[i + 1];
          page.drawLine({
            start: { x: p1.x * W, y: (1 - p1.y) * H },
            end: { x: p2.x * W, y: (1 - p2.y) * H },
            thickness: strokeW,
            color: pdfColor,
            opacity: ann.opacity ?? 1,
          });
        }
      }
    }

    const annotatedBytes = await doc.save();
    const finalBuffer = Buffer.from(annotatedBytes);

    // Save to NexaVault Drive if requested
    if (action === 'save_drive') {
      const savedFile = await UploadService.processAndStoreFile({
        userId: user.userId,
        filename: exportFilename.endsWith('.pdf') ? exportFilename : `${exportFilename}.pdf`,
        mimeType: 'application/pdf',
        size: finalBuffer.length,
        folderId: targetFolderId,
        buffer: finalBuffer,
      });

      return NextResponse.json({
        success: true,
        file: {
          id: savedFile.id,
          name: savedFile.name,
          size: Number(savedFile.size),
        },
        hasSignatureWarning,
        message: hasSignatureWarning
          ? 'Saved to Drive. Warning: Document contains digital signatures that may be invalidated by annotation flattening.'
          : 'Annotated PDF successfully saved to NexaVault Drive.',
      });
    }

    // Default: Stream PDF binary download
    const headers = new Headers();
    headers.set('Content-Type', 'application/pdf');
    headers.set('Content-Disposition', `attachment; filename="${exportFilename.endsWith('.pdf') ? exportFilename : `${exportFilename}.pdf`}"`);
    if (hasSignatureWarning) {
      headers.set('X-PDF-Warning', 'Document contains digital signatures that may be invalidated by annotation flattening.');
    }

    return new NextResponse(finalBuffer, {
      status: 200,
      headers,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('PDF export error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
