import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { createPasswordResetToken } from '@/lib/auth';
import { EmailService } from '@/lib/services/emailService';

export const dynamic = 'force-dynamic';

const resetThrottleMap = new Map<string, number>();

export async function POST(req: Request) {
  try {
    const { email } = await req.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email address is required.' }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Generic response message to avoid account enumeration
    const genericSuccess = {
      success: true,
      message: 'If an account exists with this email address, you will receive password reset instructions shortly.',
    };

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Simulate equal processing delay
      await new Promise((r) => setTimeout(r, 300));
      return NextResponse.json(genericSuccess);
    }

    // Rate limiting: 60s cooldown per user
    const now = Date.now();
    const lastReset = resetThrottleMap.get(user.id) || 0;
    if (now - lastReset < 60 * 1000) {
      return NextResponse.json(genericSuccess);
    }
    resetThrottleMap.set(user.id, now);

    const token = await createPasswordResetToken(user.id);
    const url = new URL(req.url);
    const currentOrigin = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;

    await EmailService.sendPasswordResetEmail(user.email, user.name || 'User', token, currentOrigin);

    return NextResponse.json(genericSuccess);
  } catch (err: any) {
    console.error('Forgot password error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
