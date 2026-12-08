import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { UploadService } from '@/lib/services/uploadService';
import prisma from '@/lib/prisma';

const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const formData = await req.formData();

    const file = formData.get('file') as File | null;
    const folderId = (formData.get('folderId') as string | null) || null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const maxBytes = Number(process.env.MAX_UPLOAD_SIZE) || DEFAULT_MAX_UPLOAD_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File exceeds maximum allowed upload size (${Math.round(maxBytes / 1024 / 1024)} MB).` },
        { status: 413 }
      );
    }

    // Verify user storage quota
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { usedStorageBytes: true, storageQuotaBytes: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (dbUser.usedStorageBytes + file.size > dbUser.storageQuotaBytes) {
      return NextResponse.json(
        { error: 'Insufficient storage quota. Free up space or upgrade your storage plan.' },
        { status: 413 }
      );
    }

    // Verify folder ownership if uploading into a folder
    if (folderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderId, userId: user.userId },
        select: { id: true },
      });
      if (!folder) {
        return NextResponse.json({ error: 'Target folder not found or access denied' }, { status: 403 });
      }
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
