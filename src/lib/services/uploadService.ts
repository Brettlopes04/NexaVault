import crypto from 'crypto';
import path from 'path';
import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { MediaProcessor } from './mediaProcessor';

export class UploadService {
  /** Calculate SHA-256 hash of a buffer */
  static calculateHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /** Process uploaded file buffer & create file item with deduplication */
  static async processAndStoreFile(params: {
    userId: string;
    filename: string;
    mimeType: string;
    size: number;
    folderId?: string | null;
    buffer: Buffer;
  }) {
    const { userId, filename, mimeType, size, folderId, buffer } = params;

    // 1. Calculate cryptographic hash
    const contentHash = this.calculateHash(buffer);

    const ext = path.extname(filename).toLowerCase().replace('.', '') || 'bin';
    const isImage = MediaProcessor.isImage(mimeType);
    const isVideo = MediaProcessor.isVideo(mimeType);

    const storage = getStorageProvider();
    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    // 2. Check for deduplication (PhysicalObject with same SHA-256)
    let physicalObj = await prisma.physicalObject.findUnique({
      where: { contentHash },
    });

    if (physicalObj) {
      // If the object was recorded under a different provider (e.g. local before B2/R2)
      // or is missing from the active storage bucket, re-upload it now.
      const existsInStorage =
        physicalObj.provider === providerName && (await storage.exists(physicalObj.storageKey));
      if (!existsInStorage) {
        await storage.upload(physicalObj.storageKey, buffer, mimeType);
      }
      await prisma.physicalObject.update({
        where: { id: physicalObj.id },
        data: {
          refCount: { increment: 1 },
          provider: providerName,
        },
      });
    } else {
      // Store physical file
      const storageKey = `objects/${contentHash.substring(0, 2)}/${contentHash.substring(2, 4)}/${contentHash}.${ext}`;
      await storage.upload(storageKey, buffer, mimeType);

      physicalObj = await prisma.physicalObject.create({
        data: {
          contentHash,
          storageKey,
          provider: providerName,
          size: size,
          mimeType,
          refCount: 1,
        },
      });
    }

    // 3. Extract EXIF / metadata for images
    let photoMetaRecord = null;
    let capturedAt: Date | undefined = undefined;

    if (isImage) {
      const meta = await MediaProcessor.extractImageMetadata(buffer);
      capturedAt = meta.takenAt;

      // Generate WebP thumbnail & store
      try {
        const thumbBuffer = await MediaProcessor.generateThumbnail(buffer, 300, 300);
        const thumbKey = `thumbnails/${contentHash}_300.webp`;
        await storage.upload(thumbKey, thumbBuffer, 'image/webp');

        const previewBuffer = await MediaProcessor.generatePreview(buffer);
        const previewKey = `previews/${contentHash}_1280.webp`;
        await storage.upload(previewKey, previewBuffer, 'image/webp');

        photoMetaRecord = {
          width: meta.width,
          height: meta.height,
          cameraMake: meta.cameraMake,
          cameraModel: meta.cameraModel,
          exposureTime: meta.exposureTime,
          fNumber: meta.fNumber,
          iso: meta.iso,
          focalLength: meta.focalLength,
          latitude: meta.latitude,
          longitude: meta.longitude,
          takenAt: meta.takenAt,
          thumbnailKey: thumbKey,
          previewKey: previewKey,
        };
      } catch (err) {
        console.error('Failed to generate thumbnail/preview:', err);
      }
    }

    // 4. Create FileItem
    const fileItem = await prisma.fileItem.create({
      data: {
        name: filename,
        extension: ext,
        mimeType,
        size: size,
        userId,
        folderId: folderId || null,
        physicalObjectId: physicalObj.id,
        isPhoto: isImage,
        isVideo: isVideo,
        capturedAt: capturedAt || new Date(),
        photoMetadata: photoMetaRecord ? { create: photoMetaRecord } : undefined,
      },
      include: {
        photoMetadata: true,
      },
    });

    // 5. Update user used storage
    await prisma.user.update({
      where: { id: userId },
      data: { usedStorageBytes: { increment: size } },
    });

    // 6. Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'UPLOAD',
        fileId: fileItem.id,
        details: `Uploaded file "${filename}" (${(size / 1024 / 1024).toFixed(2)} MB)`,
      },
    });

    return fileItem;
  }
}
