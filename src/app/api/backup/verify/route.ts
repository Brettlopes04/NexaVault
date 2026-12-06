import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { BackupService } from '@/lib/services/backup/backupService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { snapshotId } = body;

    if (!snapshotId) {
      return NextResponse.json({ error: 'snapshotId is required' }, { status: 400 });
    }

    const report = await BackupService.verifyBackup(user.userId, snapshotId);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Verification failed' }, { status: 400 });
  }
}
