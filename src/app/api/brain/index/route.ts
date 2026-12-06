import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { IndexingService } from '@/lib/ai/indexingService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const indexes = await prisma.brainDocumentIndex.findMany({
      where: { userId: user.userId },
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

    const totalChunks = await prisma.documentChunk.count({
      where: { userId: user.userId },
    });

    return NextResponse.json({
      indexes: indexes.map((idx) => ({
        id: idx.id,
        fileId: idx.fileId,
        fileName: idx.file?.name,
        fileExtension: idx.file?.extension,
        fileSize: idx.file?.size,
        status: idx.status,
        pageCount: idx.pageCount,
        chunkCount: idx.chunkCount,
        errorMessage: idx.errorMessage,
        indexedAt: idx.indexedAt,
      })),
      totalChunks,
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
    const { fileId, indexAll } = body;

    if (indexAll) {
      // Index all unindexed documents in background
      const stats = await IndexingService.indexAllUserDocuments(user.userId);
      return NextResponse.json({
        success: true,
        message: `Indexed ${stats.indexed} of ${stats.total} documents.`,
        stats,
      });
    }

    if (!fileId) {
      return NextResponse.json({ error: 'fileId or indexAll is required' }, { status: 400 });
    }

    const success = await IndexingService.indexFile(fileId, user.userId);
    return NextResponse.json({ success });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
