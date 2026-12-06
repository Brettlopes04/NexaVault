import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SessionService } from '@/lib/services/security/sessionService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const sessions = await SessionService.getActiveSessions(user.userId, user.sessionId);
    return NextResponse.json({ sessions });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');
    const action = searchParams.get('action');

    if (action === 'revoke-others') {
      if (!user.sessionId) {
        return NextResponse.json({ error: 'Current session ID not found' }, { status: 400 });
      }
      const count = await SessionService.revokeOtherSessions(user.userId, user.sessionId);
      return NextResponse.json({ success: true, revokedCount: count });
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId query parameter is required' }, { status: 400 });
    }

    await SessionService.revokeSession(user.userId, sessionId);
    return NextResponse.json({ success: true, message: 'Session revoked' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}
