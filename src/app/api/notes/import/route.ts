import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { NoteImportService } from '@/lib/services/notes/noteImportService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const contentType = req.headers.get('content-type') || '';

    let filename = 'imported_note.txt';
    let mimeType = 'text/plain';
    let buffer: Buffer;
    let targetFolderId: string | null = null;
    let passphrase: string | undefined = undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 });
      }
      filename = file.name;
      mimeType = file.type || 'application/octet-stream';
      buffer = Buffer.from(await file.arrayBuffer());
      targetFolderId = (formData.get('folderId') as string | null) || null;
      passphrase = (formData.get('passphrase') as string | null) || undefined;
    } else {
      const body = await req.json();
      filename = body.filename || 'import.json';
      mimeType = body.mimeType || 'application/json';
      targetFolderId = body.folderId || null;
      passphrase = body.passphrase;

      if (body.contentBase64) {
        buffer = Buffer.from(body.contentBase64, 'base64');
      } else if (body.content) {
        buffer = Buffer.from(body.content, 'utf-8');
      } else {
        return NextResponse.json({ error: 'Missing content or contentBase64' }, { status: 400 });
      }
    }

    const note = await NoteImportService.importNote(
      user.userId,
      filename,
      mimeType,
      buffer,
      targetFolderId,
      passphrase
    );

    return NextResponse.json({
      success: true,
      message: `Successfully imported "${note.title}"`,
      note,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/import:', err);
    return NextResponse.json({ error: err.message || 'Failed to import note' }, { status: 500 });
  }
}
