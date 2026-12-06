import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { NoteImportService } from '@/lib/services/notes/noteImportService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const contentType = req.headers.get('content-type') || '';

    let filename = 'document.txt';
    let mimeType = 'text/plain';
    let buffer: Buffer;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 });
      }
      filename = file.name;
      mimeType = file.type || 'application/octet-stream';
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await req.json();
      filename = body.filename || 'import.json';
      mimeType = body.mimeType || 'application/json';
      if (body.contentBase64) {
        buffer = Buffer.from(body.contentBase64, 'base64');
      } else if (body.content) {
        buffer = Buffer.from(body.content, 'utf-8');
      } else {
        return NextResponse.json({ error: 'Missing content or contentBase64' }, { status: 400 });
      }
    }

    const report = await NoteImportService.generateImportPreview(filename, mimeType, buffer);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/import/preview:', err);
    return NextResponse.json({ error: 'Failed to preview import', details: err?.message }, { status: 500 });
  }
}
