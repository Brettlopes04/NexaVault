import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import { UploadService } from '@/lib/services/uploadService';
import prisma from '@/lib/prisma';
import {
  ArchiveEntry,
  ArchiveError,
  extractZipEntryFromStorage,
  inspectTarOrGzFromStorage,
  inspectZipFromStorage,
  sanitizeArchivePath,
} from '@/lib/preview/archiveService';

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const MAX_EXTRACT_FILES_PER_CALL = 100;

async function ensureFolderPath(
  userId: string,
  rootFolderId: string | null,
  relativeParts: string[],
  folderCache: Map<string, string>
): Promise<string | null> {
  let parentId = rootFolderId;
  let acc = '';
  for (const segment of relativeParts) {
    acc = acc ? `${acc}/${segment}` : segment;
    const cached = folderCache.get(acc);
    if (cached) {
      parentId = cached;
      continue;
    }
    let existing = await prisma.folder.findFirst({
      where: { userId, parentId: parentId || null, name: segment },
      select: { id: true },
    });
    if (!existing) {
      existing = await prisma.folder.create({
        data: { userId, parentId: parentId || null, name: segment },
        select: { id: true },
      });
    }
    folderCache.set(acc, existing.id);
    parentId = existing.id;
  }
  return parentId;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const body = await req.json();
    const {
      entryPath,
      folderPath,
      extractAll = false,
      targetFolderId = null,
      conflictStrategy = 'ask', // 'ask' | 'rename' | 'replace' | 'skip'
    } = body;

    const auth = await SharingService.checkFilePermission(id, user.userId, 'VIEW');
    if (!auth.granted || !auth.file) {
      return NextResponse.json({ error: auth.reason || 'Forbidden' }, { status: 403 });
    }

    if (targetFolderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: targetFolderId, userId: user.userId },
        select: { id: true },
      });
      if (!folder) {
        return NextResponse.json({ error: 'Target folder not found' }, { status: 403 });
      }
    }

    const file = auth.file;
    const ext = (file.extension || '').toLowerCase();
    const lowerName = (file.name || '').toLowerCase();
    const storage = getStorageProvider();
    const totalSize = Number(file.size) || Number(file.physicalObject.size) || 0;
    const cacheKey = `${file.id}:${new Date(file.updatedAt).getTime()}`;

    let entriesToExtract: ArchiveEntry[] = [];
    let tarBuffers: Map<string, Buffer> | null = null;

    if (ext === 'zip' || file.mimeType.includes('zip')) {
      const listing = await inspectZipFromStorage(storage, file.physicalObject.storageKey, totalSize, cacheKey);
      if (extractAll) {
        entriesToExtract = listing.entries.filter((e) => !e.isDirectory);
      } else if (folderPath) {
        const cleanDir = sanitizeArchivePath(folderPath);
        if (!cleanDir) return NextResponse.json({ error: 'Invalid folderPath' }, { status: 400 });
        entriesToExtract = listing.entries.filter(
          (e) => !e.isDirectory && (e.path === cleanDir || e.path.startsWith(`${cleanDir}/`))
        );
      } else if (entryPath) {
        const clean = sanitizeArchivePath(entryPath);
        if (!clean) return NextResponse.json({ error: 'Invalid entryPath' }, { status: 400 });
        const found = listing.entries.find((e) => e.path === clean && !e.isDirectory);
        if (found) entriesToExtract = [found];
      }
    } else if (ext === 'tar' || ext === 'tgz' || ext === 'gz' || lowerName.endsWith('.tar.gz')) {
      const res = await inspectTarOrGzFromStorage(
        storage,
        file.physicalObject.storageKey,
        ext,
        file.name,
        totalSize
      );
      tarBuffers = res.buffers;
      if (extractAll) {
        entriesToExtract = res.listing.entries.filter((e) => !e.isDirectory);
      } else if (folderPath) {
        const cleanDir = sanitizeArchivePath(folderPath);
        if (!cleanDir) return NextResponse.json({ error: 'Invalid folderPath' }, { status: 400 });
        entriesToExtract = res.listing.entries.filter(
          (e) => !e.isDirectory && e.path.startsWith(`${cleanDir}/`)
        );
      } else if (entryPath) {
        const clean = sanitizeArchivePath(entryPath);
        const found = res.listing.entries.find((e) => e.path === clean && !e.isDirectory);
        if (found) entriesToExtract = [found];
      }
    } else {
      return NextResponse.json({ error: 'Unsupported archive format for extraction' }, { status: 422 });
    }

    if (entriesToExtract.length === 0) {
      return NextResponse.json({ error: 'No matching entries found to extract' }, { status: 404 });
    }
    if (entriesToExtract.length > MAX_EXTRACT_FILES_PER_CALL) {
      return NextResponse.json(
        { error: `Archive contains ${entriesToExtract.length} files; max ${MAX_EXTRACT_FILES_PER_CALL} files per extraction.` },
        { status: 413 }
      );
    }

    // Check user storage quota before extracting
    const totalNeeded = entriesToExtract.reduce((s, e) => s + e.size, 0);
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { usedStorageBytes: true, storageQuotaBytes: true },
    });
    if (!dbUser || dbUser.usedStorageBytes + totalNeeded > dbUser.storageQuotaBytes) {
      return NextResponse.json({ error: 'Insufficient storage quota to extract selection.' }, { status: 413 });
    }

    let rootExtractFolderId: string | null = targetFolderId;
    const folderCache = new Map<string, string>();
    if (extractAll) {
      const baseFolderName = file.name.replace(/\.(zip|tar\.gz|tgz|tar|gz)$/i, '') || 'Extracted Archive';
      rootExtractFolderId = await ensureFolderPath(user.userId, targetFolderId, [baseFolderName], folderCache);
    }

    const extractedFiles: any[] = [];
    const skippedFiles: string[] = [];

    for (const entry of entriesToExtract) {
      let destFolderId = rootExtractFolderId;
      if (extractAll || folderPath) {
        const relParent = entry.parentPath ? entry.parentPath.split('/') : [];
        if (relParent.length > 0) {
          destFolderId = await ensureFolderPath(user.userId, rootExtractFolderId, relParent, folderCache);
        }
      }

      let finalName = entry.name;
      const existing = await prisma.fileItem.findFirst({
        where: { userId: user.userId, folderId: destFolderId || null, name: finalName, deletedAt: null },
        select: { id: true, name: true },
      });

      if (existing) {
        if (conflictStrategy === 'ask') {
          return NextResponse.json(
            { conflict: true, existingName: existing.name, entryPath: entry.path },
            { status: 409 }
          );
        }
        if (conflictStrategy === 'skip') {
          skippedFiles.push(entry.path);
          continue;
        }
        if (conflictStrategy === 'replace') {
          await prisma.fileItem.update({
            where: { id: existing.id },
            data: { deletedAt: new Date() },
          });
        } else if (conflictStrategy === 'rename') {
          const dot = finalName.lastIndexOf('.');
          const suffix = ` (${Date.now().toString().slice(-4)})`;
          finalName = dot > 0 ? `${finalName.slice(0, dot)}${suffix}${finalName.slice(dot)}` : `${finalName}${suffix}`;
        }
      }

      const buf = tarBuffers
        ? tarBuffers.get(entry.path)!
        : await extractZipEntryFromStorage(storage, file.physicalObject.storageKey, entry, 100 * 1024 * 1024);

      const stored = await UploadService.processAndStoreFile({
        userId: user.userId,
        filename: finalName,
        mimeType: MIME_MAP[entry.extension] || 'application/octet-stream',
        size: buf.length,
        folderId: destFolderId,
        buffer: buf,
      });

      extractedFiles.push({ ...stored, size: Number(stored.size) });
    }

    return NextResponse.json({
      success: true,
      extractedCount: extractedFiles.length,
      skippedCount: skippedFiles.length,
      files: extractedFiles,
    });
  } catch (err: any) {
    if (err instanceof ArchiveError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Archive extract error:', err);
    return NextResponse.json({ error: err?.message || 'Extraction failed' }, { status: 500 });
  }
}
