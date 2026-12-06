import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';
import { EmailService } from '@/lib/services/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const { provider } = await req.json();

    if (!provider) {
      return NextResponse.json({ error: 'Provider name is required.' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { oauthAccounts: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const targetLink = user.oauthAccounts.find((o) => o.provider.toLowerCase() === provider.toLowerCase());
    if (!targetLink) {
      return NextResponse.json({ error: `No linked ${provider} account found.` }, { status: 404 });
    }

    // Lockout prevention check:
    // If the user has no password set, and this is their ONLY OAuth account, block unlinking!
    if (!user.passwordHash && user.oauthAccounts.length <= 1) {
      return NextResponse.json(
        {
          error:
            'Cannot unlink your Google account. It is your only sign-in method. Please set a password in Security Settings before removing it.',
        },
        { status: 400 }
      );
    }

    await prisma.oAuthAccount.delete({
      where: { id: targetLink.id },
    });

    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    await SecurityAuditService.logSecurityEvent({
      userId: user.id,
      eventType: 'SECURITY_SETTING_CHANGED',
      details: `Unlinked ${provider} account (${targetLink.email || 'N/A'})`,
      ipAddress: ip,
      userAgent,
    });

    await EmailService.sendOAuthLinkedNotification(user.email, user.name || 'User', provider, false);

    return NextResponse.json({
      success: true,
      message: `Successfully unlinked ${provider} account.`,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Unlink provider error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
