import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, createEmailVerificationToken } from '@/lib/auth';
import { EmailService } from '@/lib/services/emailService';

export const dynamic = 'force-dynamic';

const resendThrottleMap = new Map<string, number>();

export async function POST(req: Request) {
  try {
    const session = await getCurrentUser();
    let targetEmail: string | null = null;
    let targetUserId: string | null = null;
    let targetName: string = 'User';

    if (session) {
      targetUserId = session.userId;
      targetEmail = session.email;
      targetName = session.name || 'User';
    } else {
      const body = await req.json().catch(() => ({}));
      if (body.email) {
        const user = await prisma.user.findUnique({
          where: { email: body.email.toLowerCase().trim() },
        });
        if (user) {
          targetUserId = user.id;
          targetEmail = user.email;
          targetName = user.name || 'User';
        }
      }
    }

    if (!targetUserId || !targetEmail) {
      // Generic success to prevent enumeration
      return NextResponse.json({ success: true, message: 'If an unverified account exists, a new verification link has been sent.' });
    }

    // Rate limiting: 60s cooldown
    const now = Date.now();
    const lastSent = resendThrottleMap.get(targetUserId) || 0;
    if (now - lastSent < 60 * 1000) {
      const waitSeconds = Math.ceil((60 * 1000 - (now - lastSent)) / 1000);
      return NextResponse.json(
        { error: `Please wait ${waitSeconds} seconds before requesting another verification email.` },
        { status: 429 }
      );
    }

    resendThrottleMap.set(targetUserId, now);

    const token = await createEmailVerificationToken(targetUserId);
    const url = new URL(req.url);
    const currentOrigin = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;

    await EmailService.sendVerificationEmail(targetEmail, targetName, token, currentOrigin);

    return NextResponse.json({
      success: true,
      message: 'A new verification link has been sent to your email.',
    });
  } catch (err: any) {
    console.error('Resend verification error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
