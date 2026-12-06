import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { RestoreService } from '@/lib/services/backup/restoreService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { snapshotId } = body;

    if (!snapshotId) {
      return NextResponse.json({ error: 'snapshotId is required' }, { status: 400 });
    }

    const preview = await RestoreService.previewRestore(user.userId, snapshotId);
    return NextResponse.json({ success: true, preview });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Restore preview failed' }, { status: 400 });
  }
}
