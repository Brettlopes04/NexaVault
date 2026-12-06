import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { NoteExportService, ExportResult } from '@/lib/services/notes/noteExportService';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));

    const format = (body.format || 'txt').toLowerCase();
    const saveToDrive = Boolean(body.saveToDrive);
    const driveFolderId = body.driveFolderId || null;
    const theme = body.theme || 'dark';
    const pdfMode = body.pdfMode || 'rendered';
    const passphrase = body.passphrase;

    const note = await prisma.noteItem.findFirst({
      where: {
        id,
        OR: [
          { userId: user.userId },
          { shares: { some: { recipientId: user.userId, status: 'ACCEPTED' } } },
        ],
      },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or access denied' }, { status: 404 });
    }

    let result: ExportResult;

    switch (format) {
      case 'md':
      case 'markdown':
        result = await NoteExportService.exportToMarkdown(note);
        break;
      case 'html':
        result = await NoteExportService.exportToHtml(note, theme);
        break;
      case 'pdf':
        result = await NoteExportService.exportToPdf(note, { mode: pdfMode });
        break;
      case 'png':
      case 'image':
        result = await NoteExportService.exportToPng(note);
        break;
      case 'docx':
      case 'word':
        result = await NoteExportService.exportToDocx(note);
        break;
      case 'json':
        result = await NoteExportService.exportToJson(note);
        break;
      case 'encrypted':
      case 'nexanote':
        result = await NoteExportService.exportToEncryptedBackup(note, passphrase);
        break;
      case 'txt':
      default:
        result = await NoteExportService.exportToTxt(note);
        break;
    }

    // Save directly to NexaVault Drive if requested
    if (saveToDrive) {
      const savedFile = await NoteExportService.saveExportToDrive(user.userId, result, driveFolderId);
      return NextResponse.json({
        success: true,
        savedToDrive: true,
        savedFile: {
          id: savedFile.id,
          name: savedFile.name,
          size: Number(savedFile.size),
          mimeType: savedFile.mimeType,
        },
        filename: result.filename,
        extension: result.extension,
      });
    }

    // Return binary download stream
    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        'Content-Type': result.mimeType,
        'Content-Disposition': `attachment; filename="${result.filename}"`,
        'Content-Length': result.buffer.length.toString(),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/export:', err);
    return NextResponse.json({ error: 'Failed to export note', details: err?.message }, { status: 500 });
  }
}
