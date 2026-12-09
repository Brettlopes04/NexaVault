import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import prisma from '@/lib/prisma';
import crypto from 'crypto';
import path from 'path';
import { MediaProcessor } from '@/lib/services/mediaProcessor';

const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB
let corsAttempted = false;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const S3_MIN_PART_SIZE = 8 * 1024 * 1024; // 8 MiB chunks for fast S3/B2/R2 throughput
const LOCAL_CHUNK_SIZE = 2 * 1024 * 1024; // 2 MiB

function getChunkSizeForProvider(provider: string): number {
  return provider === 'local' ? LOCAL_CHUNK_SIZE : S3_MIN_PART_SIZE;
}

function isSessionExpired(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() > SESSION_TTL_MS;
}

async function cleanupExpiredSessions(userId: string) {
  const cutoff = new Date(Date.now() - SESSION_TTL_MS);
  const expired = await prisma.uploadSession.findMany({
    where: {
      userId,
      status: 'IN_PROGRESS',
      createdAt: { lt: cutoff },
    },
    take: 20,
  });

  if (expired.length === 0) return;

  const storage = getStorageProvider();
  for (const s of expired) {
    if (s.uploadId && !s.uploadId.startsWith('single_')) {
      await storage.abortMultipartUpload(s.storageKey, s.uploadId).catch(() => {});
    }
    await prisma.uploadSession.update({
      where: { id: s.id },
      data: { status: 'EXPIRED' },
    }).catch(() => {});
  }
}

async function finalizeUploadedFile(params: {
  userId: string;
  sessionId: string;
  filename: string;
  mimeType: string;
  size: number;
  folderId: string | null;
  storageKey: string;
  providerName: string;
}) {
  const { userId, sessionId, filename, mimeType, size, folderId, storageKey, providerName } = params;
  const ext = path.extname(filename).toLowerCase().replace('.', '') || 'bin';
  const isImage = MediaProcessor.isImage(mimeType);
  const isVideo = MediaProcessor.isVideo(mimeType);

  const uniqueHash = `up_${sessionId}_${crypto.randomBytes(6).toString('hex')}`;

  const physicalObj = await prisma.physicalObject.create({
    data: {
      contentHash: uniqueHash,
      storageKey,
      provider: providerName,
      size,
      mimeType: mimeType || 'application/octet-stream',
      refCount: 1,
    },
  });

  const fileItem = await prisma.fileItem.create({
    data: {
      name: filename,
      extension: ext,
      mimeType: mimeType || 'application/octet-stream',
      size,
      userId,
      folderId: folderId || null,
      physicalObjectId: physicalObj.id,
      isPhoto: isImage,
      isVideo,
      capturedAt: new Date(),
    },
    include: {
      photoMetadata: true,
    },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { usedStorageBytes: { increment: size } },
  });

  await prisma.activityLog.create({
    data: {
      userId,
      action: 'UPLOAD',
      fileId: fileItem.id,
      details: `Uploaded file "${filename}" (${(size / 1024 / 1024).toFixed(2)} MB)`,
    },
  });

  return {
    ...fileItem,
    size: Number(fileItem.size),
  };
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const {
      action,
      filename,
      mimeType,
      size,
      folderId,
      uploadId,
      sessionId,
      parts,
      partNumber,
      partNumbers,
      etag,
      key,
    } = body;

    const storage = getStorageProvider();
    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    if (action === 'INIT_MULTIPART' || action === 'SINGLE_PRESIGNED_URL') {
      if (providerName !== 'local' && !corsAttempted && 'ensureCors' in storage && typeof storage.ensureCors === 'function') {
        corsAttempted = true;
        const origin = new URL(req.url).origin;
        await storage.ensureCors(origin).catch(() => {});
      }
      if (!filename || typeof filename !== 'string' || typeof size !== 'number' || size <= 0) {
        return NextResponse.json({ error: 'Invalid filename or file size' }, { status: 400 });
      }

      const maxBytes = Number(process.env.MAX_UPLOAD_SIZE) || DEFAULT_MAX_UPLOAD_BYTES;
      if (size > maxBytes) {
        return NextResponse.json(
          { error: `File exceeds maximum allowed upload size (${Math.round(maxBytes / 1024 / 1024)} MB).` },
          { status: 413 }
        );
      }

      const dbUser = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { usedStorageBytes: true, storageQuotaBytes: true },
      });
      if (!dbUser) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      if (dbUser.usedStorageBytes + size > dbUser.storageQuotaBytes) {
        return NextResponse.json(
          { error: 'Insufficient storage quota. Free up space or upgrade your storage plan.' },
          { status: 413 }
        );
      }

      if (folderId) {
        const folder = await prisma.folder.findFirst({
          where: { id: folderId, userId: user.userId },
          select: { id: true },
        });
        if (!folder) {
          return NextResponse.json({ error: 'Target folder not found or access denied' }, { status: 403 });
        }
      }

      // Clean up expired sessions asynchronously
      cleanupExpiredSessions(user.userId).catch(() => {});

      const safeExt = (path.extname(filename).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin').slice(0, 12);
      const safeMime = mimeType || 'application/octet-stream';

      if (action === 'SINGLE_PRESIGNED_URL') {
        const fileKey = `objects/single_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${safeExt}`;
        const signedUrl = await storage.getSignedUrl(fileKey, 'write', 3600);
        const singleId = `single_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

        const session = await prisma.uploadSession.create({
          data: {
            userId: user.userId,
            filename,
            mimeType: safeMime,
            size,
            folderId: folderId || null,
            uploadId: singleId,
            storageKey: fileKey,
            chunkSize: size,
            totalChunks: 1,
            status: 'IN_PROGRESS',
          },
        });

        return NextResponse.json({
          signedUrl,
          key: fileKey,
          sessionId: session.id,
          uploadId: singleId,
          provider: providerName,
        });
      }

      const chunkSize = getChunkSizeForProvider(providerName);
      const totalChunks = Math.max(1, Math.ceil(size / chunkSize));
      const fileKey = `objects/multipart_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${safeExt}`;
      const res = await storage.createMultipartUpload(fileKey, safeMime);

      const session = await prisma.uploadSession.create({
        data: {
          userId: user.userId,
          filename,
          mimeType: safeMime,
          size,
          folderId: folderId || null,
          uploadId: res.uploadId,
          storageKey: fileKey,
          chunkSize,
          totalChunks,
          status: 'IN_PROGRESS',
        },
      });

      return NextResponse.json({
        uploadId: res.uploadId,
        key: fileKey,
        sessionId: session.id,
        chunkSize,
        totalChunks,
        provider: providerName,
      });
    }

    if (action === 'GET_PART_URL' || action === 'GET_PART_URLS') {
      const session = await prisma.uploadSession.findFirst({
        where: sessionId
          ? { id: sessionId, userId: user.userId }
          : { uploadId, storageKey: key, userId: user.userId },
      });

      if (!session || !session.uploadId) {
        return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });
      }
      if (session.status !== 'IN_PROGRESS') {
        return NextResponse.json({ error: `Upload session is ${session.status}` }, { status: 409 });
      }
      if (isSessionExpired(session.createdAt)) {
        await prisma.uploadSession.update({ where: { id: session.id }, data: { status: 'EXPIRED' } });
        return NextResponse.json({ error: 'Upload session expired. Please restart upload.' }, { status: 410 });
      }

      if (action === 'GET_PART_URLS' && Array.isArray(partNumbers)) {
        const urls = await Promise.all(
          partNumbers
            .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= session.totalChunks)
            .slice(0, 50)
            .map(async (n: number) => ({
              partNumber: n,
              signedUrl: await storage.getSignedPartUrl(session.storageKey, session.uploadId!, n),
            }))
        );
        return NextResponse.json({ urls });
      }

      const partNum = Number(partNumber);
      if (!Number.isInteger(partNum) || partNum < 1 || partNum > session.totalChunks) {
        return NextResponse.json({ error: 'Invalid partNumber' }, { status: 400 });
      }
      const signedUrl = await storage.getSignedPartUrl(session.storageKey, session.uploadId, partNum);
      return NextResponse.json({ signedUrl, partNumber: partNum });
    }

    if (action === 'MARK_PART_COMPLETE') {
      const session = await prisma.uploadSession.findFirst({
        where: sessionId
          ? { id: sessionId, userId: user.userId }
          : { uploadId, userId: user.userId },
      });
      if (!session) {
        return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });
      }
      if (session.status !== 'IN_PROGRESS') {
        return NextResponse.json({ error: `Upload session is ${session.status}` }, { status: 409 });
      }

      const partNum = Number(partNumber);
      if (!Number.isInteger(partNum) || partNum < 1 || partNum > session.totalChunks) {
        return NextResponse.json({ error: 'Invalid partNumber' }, { status: 400 });
      }

      let existingParts: Array<{ PartNumber: number; ETag: string }> = [];
      try {
        existingParts = JSON.parse(session.completedChunks || '[]');
      } catch {
        existingParts = [];
      }

      const filtered = existingParts.filter((p) => p.PartNumber !== partNum);
      filtered.push({ PartNumber: partNum, ETag: String(etag || `part-${partNum}`) });
      filtered.sort((a, b) => a.PartNumber - b.PartNumber);

      await prisma.uploadSession.update({
        where: { id: session.id },
        data: { completedChunks: JSON.stringify(filtered) },
      });

      return NextResponse.json({ success: true, completedCount: filtered.length });
    }

    if (action === 'GET_SESSION_STATUS') {
      const session = await prisma.uploadSession.findFirst({
        where: { id: sessionId, userId: user.userId },
      });
      if (!session) {
        return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });
      }
      if (session.status === 'IN_PROGRESS' && isSessionExpired(session.createdAt)) {
        await prisma.uploadSession.update({ where: { id: session.id }, data: { status: 'EXPIRED' } });
        return NextResponse.json({ status: 'EXPIRED', completedChunks: [] });
      }

      let completed: Array<{ PartNumber: number; ETag: string }> = [];
      try {
        completed = JSON.parse(session.completedChunks || '[]');
      } catch {
        completed = [];
      }

      return NextResponse.json({
        status: session.status,
        completedChunks: completed,
        chunkSize: session.chunkSize,
        totalChunks: session.totalChunks,
        key: session.storageKey,
        uploadId: session.uploadId,
      });
    }

    if (action === 'COMPLETE_MULTIPART' || action === 'COMPLETE_SINGLE') {
      const session = await prisma.uploadSession.findFirst({
        where: sessionId
          ? { id: sessionId, userId: user.userId }
          : { uploadId, storageKey: key, userId: user.userId },
      });

      if (!session) {
        return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });
      }

      // Idempotent completion check
      if (session.status === 'COMPLETED') {
        const existingFile = await prisma.fileItem.findFirst({
          where: {
            userId: user.userId,
            physicalObject: { storageKey: session.storageKey },
          },
          include: { photoMetadata: true },
        });
        return NextResponse.json({
          success: true,
          alreadyCompleted: true,
          key: session.storageKey,
          file: existingFile ? { ...existingFile, size: Number(existingFile.size) } : null,
        });
      }

      if (session.status !== 'IN_PROGRESS') {
        return NextResponse.json({ error: `Cannot complete upload with status ${session.status}` }, { status: 409 });
      }

      if (isSessionExpired(session.createdAt)) {
        await prisma.uploadSession.update({ where: { id: session.id }, data: { status: 'EXPIRED' } });
        return NextResponse.json({ error: 'Upload session expired' }, { status: 410 });
      }

      if (action === 'COMPLETE_MULTIPART') {
        let finalParts: Array<{ PartNumber: number; ETag: string }> = Array.isArray(parts) ? parts : [];
        if (finalParts.length === 0) {
          try {
            finalParts = JSON.parse(session.completedChunks || '[]');
          } catch {
            finalParts = [];
          }
        }
        if (finalParts.length !== session.totalChunks) {
          return NextResponse.json(
            {
              error: `Missing uploaded chunks: received ${finalParts.length} of ${session.totalChunks}`,
            },
            { status: 400 }
          );
        }
        const sorted = [...finalParts].sort((a, b) => a.PartNumber - b.PartNumber);
        await storage.completeMultipartUpload(session.storageKey, session.uploadId!, sorted);
      }

      // Verify the stored object actually exists and matches expected size
      const exists = await storage.exists(session.storageKey);
      if (!exists) {
        return NextResponse.json(
          { error: 'Uploaded file could not be verified in storage' },
          { status: 500 }
        );
      }
      const meta = await storage.getMetadata(session.storageKey);
      if (Math.abs(meta.size - session.size) > 0) {
        return NextResponse.json(
          {
            error: `File integrity check failed: expected ${session.size} bytes, stored ${meta.size} bytes`,
          },
          { status: 400 }
        );
      }

      const fileItem = await finalizeUploadedFile({
        userId: user.userId,
        sessionId: session.id,
        filename: session.filename,
        mimeType: session.mimeType,
        size: session.size,
        folderId: session.folderId,
        storageKey: session.storageKey,
        providerName,
      });

      await prisma.uploadSession.update({
        where: { id: session.id },
        data: { status: 'COMPLETED' },
      });

      return NextResponse.json({
        success: true,
        key: session.storageKey,
        file: fileItem,
      });
    }

    if (action === 'ABORT_MULTIPART') {
      const session = await prisma.uploadSession.findFirst({
        where: sessionId
          ? { id: sessionId, userId: user.userId }
          : { uploadId, userId: user.userId },
      });
      if (!session) {
        return NextResponse.json({ error: 'Upload session not found' }, { status: 404 });
      }
      if (session.uploadId && !session.uploadId.startsWith('single_')) {
        await storage.abortMultipartUpload(session.storageKey, session.uploadId).catch(() => {});
      }
      await prisma.uploadSession.update({
        where: { id: session.id },
        data: { status: 'ABORTED' },
      });
      return NextResponse.json({ success: true });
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
