import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { RestoreService } from '@/lib/services/backup/restoreService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { snapshotId, scope, conflictStrategy, targetFolderId } = body;

    if (!snapshotId) {
      return NextResponse.json({ error: 'snapshotId is required' }, { status: 400 });
    }

    const result = await RestoreService.executeRestore(user.userId, {
      snapshotId,
      scope,
      conflictStrategy,
      targetFolderId,
    });

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Restore execution failed' }, { status: 400 });
  }
}
