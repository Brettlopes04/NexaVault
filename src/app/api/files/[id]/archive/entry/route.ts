import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import {
  ArchiveError,
  extractZipEntryFromStorage,
  inspectTarOrGzFromStorage,
  inspectZipFromStorage,
  sanitizeArchivePath,
} from '@/lib/preview/archiveService';
import {
  extractOdtOrRtfHtml,
  extractPptxPreview,
  extractSpreadsheetPreview,
  inspectBinaryMetadata,
} from '@/lib/preview/documentService';
import mammoth from 'mammoth';

export const dynamic = 'force-dynamic';

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  txt: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8',
  json: 'application/json; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  xml: 'text/plain; charset=utf-8',
  html: 'text/plain; charset=utf-8',
  css: 'text/plain; charset=utf-8',
  js: 'text/plain; charset=utf-8',
  ts: 'text/plain; charset=utf-8',
  py: 'text/plain; charset=utf-8',
  sql: 'text/plain; charset=utf-8',
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const rawEntryPath = searchParams.get('path') || '';
    const mode = searchParams.get('mode') || 'preview'; // preview | download | docx-html | spreadsheet | pptx | metadata
    const linkToken = searchParams.get('token') || undefined;

    const cleanPath = sanitizeArchivePath(rawEntryPath);
    if (!cleanPath) {
      return NextResponse.json({ error: 'Invalid archive entry path' }, { status: 400 });
    }

    const user = await getCurrentUser();
    const perm = mode === 'download' ? 'DOWNLOAD' : 'VIEW';
    const auth = await SharingService.checkFilePermission(id, user?.userId || null, perm, linkToken);
    if (!auth.granted || !auth.file) {
      return NextResponse.json({ error: auth.reason || 'Forbidden' }, { status: 403 });
    }

    const file = auth.file;
    const ext = (file.extension || '').toLowerCase();
    const lowerName = (file.name || '').toLowerCase();
    const storage = getStorageProvider();
    const totalSize = Number(file.size) || Number(file.physicalObject.size) || 0;
    const cacheKey = `${file.id}:${new Date(file.updatedAt).getTime()}`;

    let entryBuffer: Buffer;
    let entryName: string;
    let entryExt: string;

    if (ext === 'zip' || file.mimeType.includes('zip')) {
      const listing = await inspectZipFromStorage(storage, file.physicalObject.storageKey, totalSize, cacheKey);
      const entry = listing.entries.find((e) => e.path === cleanPath && !e.isDirectory);
      if (!entry) {
        return NextResponse.json({ error: 'Archive entry not found' }, { status: 404 });
      }
      entryName = entry.name;
      entryExt = entry.extension;
      entryBuffer = await extractZipEntryFromStorage(
        storage,
        file.physicalObject.storageKey,
        entry,
        25 * 1024 * 1024
      );
    } else if (ext === 'tar' || ext === 'tgz' || ext === 'gz' || lowerName.endsWith('.tar.gz')) {
      const { listing, buffers } = await inspectTarOrGzFromStorage(
        storage,
        file.physicalObject.storageKey,
        ext,
        file.name,
        totalSize
      );
      const entry = listing.entries.find((e) => e.path === cleanPath && !e.isDirectory);
      const buf = buffers.get(cleanPath);
      if (!entry || !buf) {
        return NextResponse.json({ error: 'Archive entry not found' }, { status: 404 });
      }
      entryName = entry.name;
      entryExt = entry.extension;
      entryBuffer = buf;
    } else {
      return NextResponse.json({ error: 'Unsupported archive format' }, { status: 422 });
    }

    if (mode === 'docx-html') {
      if (entryExt === 'docx') {
        const result = await mammoth.convertToHtml({ buffer: entryBuffer });
        return NextResponse.json({ html: result.value || '<p>Empty document</p>' });
      }
      const html = await extractOdtOrRtfHtml(entryBuffer, entryExt);
      return NextResponse.json({ html });
    }

    if (mode === 'spreadsheet') {
      return NextResponse.json(extractSpreadsheetPreview(entryBuffer));
    }

    if (mode === 'pptx') {
      return NextResponse.json(await extractPptxPreview(entryBuffer));
    }

    if (mode === 'metadata') {
      return NextResponse.json(inspectBinaryMetadata(entryBuffer.subarray(0, 4096), entryExt));
    }

    const mime = MIME_MAP[entryExt] || 'application/octet-stream';
    const isPdf = entryExt === 'pdf';
    const disposition = mode === 'download' ? 'attachment' : 'inline';
    const headers: Record<string, string> = {
      'Content-Type': mime,
      'Content-Disposition': `${disposition}; filename="${encodeURIComponent(entryName)}"`,
      'Content-Length': String(entryBuffer.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=600',
    };
    if (!isPdf && mode !== 'download' && !mime.startsWith('image/') && !mime.startsWith('video/') && !mime.startsWith('audio/')) {
      headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
    }

    return new NextResponse(new Uint8Array(entryBuffer), { headers });
  } catch (err: any) {
    if (err instanceof ArchiveError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('Archive entry error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to read archive entry' }, { status: 500 });
  }
}
