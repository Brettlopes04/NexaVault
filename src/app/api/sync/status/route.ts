import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);
    const sinceParam = url.searchParams.get('since');
    const sinceDate = sinceParam ? new Date(Number(sinceParam)) : new Date(0);

    const [updatedFiles, updatedFolders] = await Promise.all([
      prisma.fileItem.findMany({
        where: {
          userId: user.userId,
          updatedAt: { gte: sinceDate },
        },
        select: {
          id: true,
          name: true,
          size: true,
          category: true,
          folderId: true,
          deletedAt: true,
          updatedAt: true,
        },
      }),
      prisma.folder.findMany({
        where: {
          userId: user.userId,
          updatedAt: { gte: sinceDate },
        },
        select: {
          id: true,
          name: true,
          parentId: true,
          deletedAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      serverTime: Date.now(),
      updatedFiles,
      updatedFolders,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Sync status check failed' }, { status: 500 });
  }
}
