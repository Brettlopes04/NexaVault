import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { UploadService } from '@/lib/services/uploadService';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const formData = await req.formData();

    const file = formData.get('file') as File | null;
    const folderId = (formData.get('folderId') as string | null) || null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const fileItem = await UploadService.processAndStoreFile({
      userId: user.userId,
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      folderId,
      buffer,
    });

    return NextResponse.json({
      file: {
        ...fileItem,
        size: Number(fileItem.size),
      },
    });
  } catch (err: any) {
    console.error('Upload error:', err);
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
