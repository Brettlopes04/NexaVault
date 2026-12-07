import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { requireAuth } from '@/lib/auth';
import { getLocalStorageBaseDir } from '@/lib/storage/LocalStorageProvider';

export async function PUT(req: Request) {
  try {
    await requireAuth();
    const { searchParams } = new URL(req.url);
    const uploadId = searchParams.get('uploadId');
    const partNumber = searchParams.get('partNumber');

    if (!uploadId || !partNumber) {
      return NextResponse.json({ error: 'Missing uploadId or partNumber' }, { status: 400 });
    }

    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(uploadId)) {
      return NextResponse.json({ error: 'Invalid uploadId' }, { status: 400 });
    }

    const partNum = Number(partNumber);
    if (!Number.isInteger(partNum) || partNum < 1 || partNum > 10000) {
      return NextResponse.json({ error: 'Invalid partNumber' }, { status: 400 });
    }

    const baseDir = getLocalStorageBaseDir();
    const tempDir = path.resolve(/*turbopackIgnore: true*/ baseDir, '.temp_multipart', uploadId);
    if (!tempDir.startsWith(baseDir + path.sep)) {
      return NextResponse.json({ error: 'Invalid upload path' }, { status: 400 });
    }

    await fs.mkdir(tempDir, { recursive: true });

    const arrayBuffer = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const partPath = path.join(tempDir, `part_${partNum}`);

    await fs.writeFile(partPath, buffer);

    return NextResponse.json({
      ETag: `etag_local_${partNum}_${Date.now()}`,
      PartNumber: partNum,
    });
  } catch (err: any) {
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Local storage part upload error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
