import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export async function GET() {
  try {
    const user = await requireAuth();
    if (user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden: Admin privileges required' }, { status: 403 });
    }

    const totalUsers = await prisma.user.count();
    const totalFiles = await prisma.fileItem.count({ where: { deletedAt: null } });
    const totalFolders = await prisma.folder.count({ where: { deletedAt: null } });
    const totalPhysicalObjects = await prisma.physicalObject.count();

    const aggregateLogicalSize = await prisma.fileItem.aggregate({
      where: { deletedAt: null },
      _sum: { size: true },
    });

    const aggregatePhysicalSize = await prisma.physicalObject.aggregate({
      _sum: { size: true },
    });

    const logicalBytes = Number(aggregateLogicalSize._sum.size || 0);
    const physicalBytes = Number(aggregatePhysicalSize._sum.size || 0);
    const savedDeduplicationBytes = Math.max(0, logicalBytes - physicalBytes);

    const providerType = process.env.STORAGE_PROVIDER || 'local';

    return NextResponse.json({
      stats: {
        totalUsers,
        totalFiles,
        totalFolders,
        totalPhysicalObjects,
        logicalBytes,
        physicalBytes,
        savedDeduplicationBytes,
        providerType,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
