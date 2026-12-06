import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { BackupService } from '@/lib/services/backup/backupService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const snapshots = await BackupService.listSnapshots(user.userId);
    return NextResponse.json({ snapshots });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Failed to list backups' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { type = 'FULL', name, passphrase, parentSnapshotId } = body;

    const snapshot = await BackupService.createBackup(user.userId, {
      type,
      name,
      passphrase,
      parentSnapshotId,
    });

    return NextResponse.json({ success: true, snapshot });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Failed to create backup' }, { status: 400 });
  }
}
