import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '30')));
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0'));
    const eventType = searchParams.get('eventType') || undefined;

    const data = await SecurityAuditService.getAuditLogs(user.userId, limit, offset, eventType);
    return NextResponse.json(data);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
