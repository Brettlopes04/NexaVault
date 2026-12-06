import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SecurityOverviewService } from '@/lib/services/security/securityOverviewService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const overview = await SecurityOverviewService.getOverview(user.userId, user.sessionId);
    return NextResponse.json(overview);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
