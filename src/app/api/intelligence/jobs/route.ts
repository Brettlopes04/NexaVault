import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { DocProcessor } from '@/lib/intelligence/docProcessor';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const docType = searchParams.get('type');

    const where: any = {
      userId: user.userId,
    };

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (docType && docType !== 'ALL') {
      where.documentType = docType;
    }

    const jobs = await prisma.docIntelligenceJob.findMany({
      where,
      include: {
        file: {
          select: {
            id: true,
            name: true,
            extension: true,
            size: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json({
      jobs: jobs.map((j) => ({
        id: j.id,
        fileId: j.fileId,
        fileName: j.file?.name,
        fileExtension: j.file?.extension,
        fileSize: j.file?.size,
        status: j.status,
        progress: j.progress,
        stage: j.stage,
        documentType: j.documentType,
        confidence: j.confidence,
        ocrPerformed: j.ocrPerformed,
        ocrConfidence: j.ocrConfidence,
        extractedTitle: j.extractedTitle,
        pageCount: j.pageCount,
        fieldCount: j.fields ? JSON.parse(j.fields).filter((f: any) => f.value).length : 0,
        errorMessage: j.errorMessage,
        createdAt: j.createdAt,
        updatedAt: j.updatedAt,
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { fileId, processAll, templateType } = body;

    if (processAll) {
      const stats = await DocProcessor.processAllUserDocuments(user.userId);
      return NextResponse.json({
        success: true,
        message: `Processed ${stats.processed} of ${stats.total} documents.`,
        stats,
      });
    }

    if (!fileId) {
      return NextResponse.json({ error: 'fileId or processAll is required' }, { status: 400 });
    }

    const success = await DocProcessor.processDocument(fileId, user.userId, templateType);
    return NextResponse.json({ success });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
