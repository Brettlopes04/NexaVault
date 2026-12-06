import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import prisma from '@/lib/prisma';
import crypto from 'crypto';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const { action, filename, mimeType, size, folderId, uploadId, parts, key } = await req.json();

    const storage = getStorageProvider();

    if (action === 'INIT_MULTIPART') {
      const ext = filename.split('.').pop() || 'bin';
      const fileKey = `objects/multipart_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;

      const res = await storage.createMultipartUpload(fileKey, mimeType);

      // Create session in DB
      const session = await prisma.uploadSession.create({
        data: {
          userId: user.userId,
          filename,
          mimeType,
          size: size,
          folderId: folderId || null,
          uploadId: res.uploadId,
          storageKey: fileKey,
          chunkSize: 5 * 1024 * 1024, // 5MB chunk size
          totalChunks: Math.ceil(size / (5 * 1024 * 1024)),
          status: 'IN_PROGRESS',
        },
      });

      return NextResponse.json({
        uploadId: res.uploadId,
        key: fileKey,
        sessionId: session.id,
      });
    }

    if (action === 'GET_PART_URL') {
      const { partNumber } = await req.json();
      const signedUrl = await storage.getSignedPartUrl(key, uploadId, partNumber);
      return NextResponse.json({ signedUrl, partNumber });
    }

    if (action === 'COMPLETE_MULTIPART') {
      await storage.completeMultipartUpload(key, uploadId, parts);

      // Mark session completed
      await prisma.uploadSession.updateMany({
        where: { uploadId, userId: user.userId },
        data: { status: 'COMPLETED' },
      });

      return NextResponse.json({ success: true, key });
    }

    if (action === 'SINGLE_PRESIGNED_URL') {
      const ext = filename.split('.').pop() || 'bin';
      const fileKey = `objects/single_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const signedUrl = await storage.getSignedUrl(fileKey, 'write', 3600);

      return NextResponse.json({ signedUrl, key: fileKey });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    console.error('Presign error:', err);
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
