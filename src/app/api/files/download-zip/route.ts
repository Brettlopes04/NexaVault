import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';
import { buildZipArchive, ZipEntryInput } from '@/lib/utils/zipBuilder';

export const dynamic = 'force-dynamic';

async function collectFolderFiles(
  userId: string,
  folderId: string,
  prefix: string,
  entries: ZipEntryInput[],
  storage: ReturnType<typeof getStorageProvider>
) {
  const files = await prisma.fileItem.findMany({
    where: { userId, folderId, deletedAt: null },
    include: { physicalObject: true },
  });

  for (const f of files) {
    try {
      const buf = await storage.download(f.physicalObject.storageKey);
      entries.push({
        path: `${prefix}${f.name}`,
        data: buf,
        modifiedAt: f.updatedAt,
      });
    } catch {
      // skip missing physical blob rather than crashing entire archive
    }
  }

  const subfolders = await prisma.folder.findMany({
    where: { userId, parentId: folderId, deletedAt: null },
    select: { id: true, name: true },
  });

  for (const sub of subfolders) {
    await collectFolderFiles(userId, sub.id, `${prefix}${sub.name}/`, entries, storage);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const fileIds: string[] = Array.isArray(body.fileIds) ? body.fileIds : [];
    const folderIds: string[] = Array.isArray(body.folderIds) ? body.folderIds : [];
    const archiveName = String(body.archiveName || 'nexavault-download').replace(/[^a-zA-Z0-9._-]/g, '_');

    if (fileIds.length === 0 && folderIds.length === 0) {
      return NextResponse.json({ error: 'No files or folders selected' }, { status: 400 });
    }

    const storage = getStorageProvider();
    const entries: ZipEntryInput[] = [];
    const seenPaths = new Set<string>();

    const pushUnique = (entry: ZipEntryInput) => {
      let candidate = entry.path;
      let counter = 1;
      while (seenPaths.has(candidate)) {
        const dot = entry.path.lastIndexOf('.');
        candidate =
          dot > 0
            ? `${entry.path.slice(0, dot)} (${counter})${entry.path.slice(dot)}`
            : `${entry.path} (${counter})`;
        counter++;
      }
      seenPaths.add(candidate);
      entries.push({ ...entry, path: candidate });
    };

    if (fileIds.length > 0) {
      const files = await prisma.fileItem.findMany({
        where: { id: { in: fileIds }, userId: user.userId, deletedAt: null },
        include: { physicalObject: true },
      });
      for (const f of files) {
        const buf = await storage.download(f.physicalObject.storageKey);
        pushUnique({ path: f.name, data: buf, modifiedAt: f.updatedAt });
      }
    }

    if (folderIds.length > 0) {
      const folders = await prisma.folder.findMany({
        where: { id: { in: folderIds }, userId: user.userId, deletedAt: null },
        select: { id: true, name: true },
      });
      for (const folder of folders) {
        const folderEntries: ZipEntryInput[] = [];
        await collectFolderFiles(user.userId, folder.id, `${folder.name}/`, folderEntries, storage);
        for (const e of folderEntries) pushUnique(e);
      }
    }

    if (entries.length === 0) {
      return NextResponse.json({ error: 'Selected folders contain no files to download' }, { status: 400 });
    }

    const zipBuffer = buildZipArchive(entries);

    return new NextResponse(new Uint8Array(zipBuffer), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${archiveName}.zip"`,
        'Content-Length': String(zipBuffer.length),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('ZIP download error:', err);
    return NextResponse.json({ error: err.message || 'Failed to build ZIP archive' }, { status: 500 });
  }
}
