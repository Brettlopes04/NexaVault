import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const files = await prisma.fileItem.findMany({
      where: {
        userId: user.userId,
        deletedAt: null,
        OR: [
          { extension: 'pdf' },
          { mimeType: 'application/pdf' },
          { name: { endsWith: '.pdf' } },
        ],
      },
      select: {
        id: true,
        name: true,
        size: true,
        mimeType: true,
        extension: true,
        folderId: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ files });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('List PDF files error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
