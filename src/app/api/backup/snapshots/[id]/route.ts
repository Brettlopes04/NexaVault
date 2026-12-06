import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { BackupService } from '@/lib/services/backup/backupService';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const snapshot = await BackupService.getSnapshot(user.userId, id);
    return NextResponse.json({ snapshot });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Snapshot not found' }, { status: 404 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    await BackupService.deleteSnapshot(user.userId, id);
    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Failed to delete snapshot' }, { status: 400 });
  }
}
