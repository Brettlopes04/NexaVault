import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { createWorker } from 'tesseract.js';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { imageBase64 } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return NextResponse.json({ error: 'imageBase64 is required' }, { status: 400 });
    }

    // Convert base64 data URI to Buffer
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Invalid or empty image buffer' }, { status: 400 });
    }

    const workerPath = path.resolve(process.cwd(), 'node_modules/tesseract.js/src/worker-script/node/index.js');
    let worker: any = null;

    try {
      worker = await createWorker('eng', 1, {
        workerPath,
        logger: () => {},
      });

      const { data } = await worker.recognize(buffer);
      await worker.terminate();

      const recognizedText = (data.text || '').trim();
      const confidence = Math.round(data.confidence || 0);

      return NextResponse.json({
        success: true,
        text: recognizedText,
        confidence,
        wordsCount: (data as any).words?.length || (data.text ? data.text.split(/\s+/).length : 0),
        lines: (data as any).lines?.map((l: any) => l.text?.trim()).filter(Boolean) || [],
      });
    } catch (ocrErr: any) {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      throw ocrErr;
    }
  } catch (err: any) {
    console.error('Handwriting OCR recognition error:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to recognize handwriting. OCR engine unavailable or image unreadable.',
        details: err?.message,
      },
      { status: 500 }
    );
  }
}
