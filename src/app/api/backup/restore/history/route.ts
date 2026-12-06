import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { RestoreService } from '@/lib/services/backup/restoreService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const history = await RestoreService.listRestoreHistory(user.userId);
    return NextResponse.json({ history });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Failed to list restore history' }, { status: 500 });
  }
}
