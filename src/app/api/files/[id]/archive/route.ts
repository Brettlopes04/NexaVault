import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import {
  ArchiveError,
  inspectTarOrGzFromStorage,
  inspectZipFromStorage,
} from '@/lib/preview/archiveService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const linkToken = searchParams.get('token') || undefined;

    const user = await getCurrentUser();
    const auth = await SharingService.checkFilePermission(id, user?.userId || null, 'VIEW', linkToken);
    if (!auth.granted || !auth.file) {
      return NextResponse.json({ error: auth.reason || 'Forbidden' }, { status: 403 });
    }

    const file = auth.file;
    const ext = (file.extension || '').toLowerCase();
    const lowerName = (file.name || '').toLowerCase();
    const storage = getStorageProvider();
    const totalSize = Number(file.size) || Number(file.physicalObject.size) || 0;
    const cacheKey = `${file.id}:${new Date(file.updatedAt).getTime()}`;

    if (ext === 'zip' || file.mimeType.includes('zip')) {
      const listing = await inspectZipFromStorage(storage, file.physicalObject.storageKey, totalSize, cacheKey);
      return NextResponse.json({ archiveName: file.name, ...listing });
    }

    if (ext === 'tar' || ext === 'tgz' || ext === 'gz' || lowerName.endsWith('.tar.gz')) {
      const { listing } = await inspectTarOrGzFromStorage(
        storage,
        file.physicalObject.storageKey,
        ext,
        file.name,
        totalSize
      );
      return NextResponse.json({ archiveName: file.name, ...listing });
    }

    return NextResponse.json(
      {
        error: `Archive format (${ext.toUpperCase() || 'unknown'}) is not supported for inline extraction. You can still download the archive safely.`,
        code: 'UNSUPPORTED_FORMAT',
      },
      { status: 422 }
    );
  } catch (err: any) {
    if (err instanceof ArchiveError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('Archive inspect error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to inspect archive' }, { status: 500 });
  }
}
