import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';
import { OcrService } from '@/lib/intelligence/ocrService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get('fileId');
    const rotate = parseInt(searchParams.get('rotate') || '0', 10);

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId: user.userId, deletedAt: null },
      include: { physicalObject: true },
    });

    if (!file || !file.physicalObject) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const storage = getStorageProvider();
    const rawBuffer = await storage.download(file.physicalObject.storageKey);

    let processedBuffer = rawBuffer;
    if (rotate && [90, 180, 270].includes(rotate)) {
      processedBuffer = await OcrService.rotateImage(rawBuffer, rotate);
    }

    return new Response(new Uint8Array(processedBuffer), {
      headers: {
        'Content-Type': file.mimeType || 'image/png',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { fileId, rotateDeg, crop, runOcr } = body;

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId: user.userId, deletedAt: null },
      include: { physicalObject: true },
    });

    if (!file || !file.physicalObject) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const storage = getStorageProvider();
    const rawBuffer = await storage.download(file.physicalObject.storageKey);

    const processedBuffer = await OcrService.preprocessImage(rawBuffer, {
      rotateDeg,
      crop,
    });

    if (runOcr) {
      const ocrResult = await OcrService.recognizeImage(processedBuffer);
      return NextResponse.json({
        success: true,
        ocr: ocrResult,
      });
    }

    const base64Preview = `data:${file.mimeType || 'image/png'};base64,${processedBuffer.toString('base64')}`;

    return NextResponse.json({
      success: true,
      previewUrl: base64Preview,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal error' }, { status: 500 });
  }
}
