import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { DriveService } from '@/lib/services/driveService';

export async function GET() {
  try {
    const user = await requireAuth();
    const trashRecords = await prisma.trashRecord.findMany({
      where: { userId: user.userId },
      include: {
        file: true,
        folder: true,
      },
      orderBy: { deletedAt: 'desc' },
    });

    return NextResponse.json({
      trash: trashRecords.map((t) => ({
        id: t.id,
        deletedAt: t.deletedAt,
        scheduledPurgeAt: t.scheduledPurgeAt,
        type: t.fileId ? 'file' : 'folder',
        item: t.file
          ? { ...t.file, size: Number(t.file.size) }
          : t.folder,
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
    const { action, trashRecordId } = await req.json();

    if (action === 'RESTORE') {
      await DriveService.restoreFromTrash(user.userId, trashRecordId);
      return NextResponse.json({ success: true });
    }

    if (action === 'DELETE_FOREVER') {
      await DriveService.deletePermanently(user.userId, trashRecordId);
      return NextResponse.json({ success: true });
    }

    if (action === 'EMPTY_TRASH') {
      const records = await prisma.trashRecord.findMany({
        where: { userId: user.userId },
        select: { id: true },
      });
      for (const rec of records) {
        await DriveService.deletePermanently(user.userId, rec.id);
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid trash action' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
