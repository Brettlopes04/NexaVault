import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashPassword, createSessionToken, validatePasswordPolicy, createEmailVerificationToken } from '@/lib/auth';
import { SessionService } from '@/lib/services/security/sessionService';
import { EmailService } from '@/lib/services/emailService';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { email, password, name } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    // 1. Password Policy Validation (Minimum 12 characters, passphrases supported)
    const policy = validatePasswordPolicy(password);
    if (!policy.valid) {
      return NextResponse.json({ error: policy.error }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 2. Check for duplicate accounts
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please sign in or reset your password.' },
        { status: 409 }
      );
    }

    // 3. Hash with Argon2id
    const passwordHash = await hashPassword(password);

    // 4. Create User Record
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name ? name.trim() : normalizedEmail.split('@')[0],
        passwordHash,
        emailVerified: false,
        status: 'ACTIVE',
        role: 'USER',
      },
    });

    // 5. Generate Email Verification Token & Dispatch Email
    const verificationToken = await createEmailVerificationToken(user.id);
    const url = new URL(req.url);
    const currentOrigin = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
    await EmailService.sendVerificationEmail(user.email, user.name || 'User', verificationToken, currentOrigin);

    // 6. Create Session
    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    const sessionDays = 7;
    const { sessionId } = await SessionService.createSession(user.id, userAgent, ip, sessionDays);

    const sessionPayload = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      image: user.image,
      emailVerified: false,
      sessionId,
    };

    const token = await createSessionToken(sessionPayload, sessionDays);

    // 7. Security Audit Log
    await SecurityAuditService.logSecurityEvent({
      userId: user.id,
      eventType: 'SIGN_IN',
      details: 'Account created and initial sign-in',
      ipAddress: ip,
      userAgent,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        image: user.image,
        emailVerified: false,
        usedStorageBytes: Number(user.usedStorageBytes),
        storageQuotaBytes: Number(user.storageQuotaBytes),
      },
      sessionId,
      message: 'Account created successfully. A verification link has been sent to your email.',
    });

    const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

    res.cookies.set('nexavault_token', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: sessionDays * 24 * 60 * 60,
    });

    return res;
  } catch (err: any) {
    console.error('Registration error:', err);
    return NextResponse.json({ error: 'Internal server error during registration.' }, { status: 500 });
  }
}
