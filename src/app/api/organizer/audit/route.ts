import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { CleanupManager } from '@/lib/organizer/cleanupManager';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const logs = await CleanupManager.listAuditLogs(user.userId);
    return NextResponse.json({ logs });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { action, auditId } = body;

    if (action === 'undo' && auditId) {
      const result = await CleanupManager.revertOperation(user.userId, auditId);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: 'Invalid action or missing auditId' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
