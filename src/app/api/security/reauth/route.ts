import { NextResponse } from 'next/server';
import { requireAuth, comparePassword } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { password } = body;

    if (!password) {
      return NextResponse.json({ error: 'Password is required for re-authentication' }, { status: 400 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!dbUser.passwordHash) {
      return NextResponse.json({ error: 'Account password is required for step-up reauthentication. Please set one in Settings.' }, { status: 400 });
    }

    const { match: isMatch } = await comparePassword(password, dbUser.passwordHash);
    if (!isMatch) {
      await SecurityAuditService.logSecurityEvent({
        userId: user.userId,
        eventType: 'REAUTH_FAILED',
        details: 'Failed reauthentication attempt: invalid password',
      });
      return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
    }

    await SecurityAuditService.logSecurityEvent({
      userId: user.userId,
      eventType: 'REAUTH_SUCCESS',
      details: 'Step-up reauthentication confirmed for sensitive action',
    });

    return NextResponse.json({
      success: true,
      message: 'Reauthentication confirmed',
      expiresIn: 300, // 5 minutes validity
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
