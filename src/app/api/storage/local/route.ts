import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { requireAuth } from '@/lib/auth';
import { getLocalStorageBaseDir } from '@/lib/storage/LocalStorageProvider';

function resolveSafeStoragePath(rawKey: string): string | null {
  if (!rawKey || rawKey.includes('\0')) return null;
  const baseDir = getLocalStorageBaseDir();
  const normalized = path.normalize(rawKey).replace(/^(\.\.[/\\])+/, '');
  const resolved = path.resolve(/*turbopackIgnore: true*/ baseDir, normalized);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export async function GET(req: Request) {
  try {
    await requireAuth();
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');
    const expires = searchParams.get('expires');

    if (!key) {
      return NextResponse.json({ error: 'Missing object key' }, { status: 400 });
    }

    if (expires && Number(expires) < Math.floor(Date.now() / 1000)) {
      return NextResponse.json({ error: 'Signed URL expired' }, { status: 403 });
    }

    const filePath = resolveSafeStoragePath(key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 });
    }

    if (!existsSync(/*turbopackIgnore: true*/ filePath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const buffer = await fs.readFile(/*turbopackIgnore: true*/ filePath);
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (err: any) {
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Local storage download error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    await requireAuth();
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');
    const op = searchParams.get('op');
    const expires = searchParams.get('expires');

    if (!key || (op && op !== 'write')) {
      return NextResponse.json({ error: 'Invalid write request' }, { status: 400 });
    }

    if (expires && Number(expires) < Math.floor(Date.now() / 1000)) {
      return NextResponse.json({ error: 'Signed URL expired' }, { status: 403 });
    }

    const filePath = resolveSafeStoragePath(key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 });
    }

    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const buffer = Buffer.from(await req.arrayBuffer());
    await fs.writeFile(/*turbopackIgnore: true*/ filePath, buffer);

    return NextResponse.json({ success: true, size: buffer.length });
  } catch (err: any) {
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Local storage write error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
