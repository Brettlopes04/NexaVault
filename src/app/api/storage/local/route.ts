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

    if (!existsSync(filePath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const buffer = await fs.readFile(filePath);
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(path.basename(filePath))}"`,
        'X-Content-Type-Options': 'nosniff',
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

    if (!key) {
      return NextResponse.json({ error: 'Missing object key' }, { status: 400 });
    }

    const filePath = resolveSafeStoragePath(key);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 });
    }

    const arrayBuffer = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);

    return NextResponse.json({ success: true, key: path.basename(filePath) });
  } catch (err: any) {
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Local storage upload error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
