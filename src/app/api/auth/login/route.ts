import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { comparePassword, hashPassword, createSessionToken } from '@/lib/auth';
import { SessionService } from '@/lib/services/security/sessionService';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';
import { EmailService } from '@/lib/services/emailService';
import { checkRateLimit } from '@/lib/security/rateLimiter';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { email, password, rememberMe } = await req.json();

    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const rate = checkRateLimit(`login:${ip}:${normalizedEmail}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait before trying again.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Constant-time generic error protection
    if (!user || !user.passwordHash) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    if (user.status === 'SUSPENDED') {
      return NextResponse.json({ error: 'This account has been suspended. Please contact support.' }, { status: 403 });
    }

    const { match, needsRehash } = await comparePassword(password, user.passwordHash);

    if (!match) {
      // Log failed authentication attempt
      await SecurityAuditService.logSecurityEvent({
        userId: user.id,
        eventType: 'AUTH_FAILED',
        details: 'Failed sign-in attempt: incorrect password',
        ipAddress: ip,
        userAgent,
      });

      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    // Transparently upgrade legacy bcrypt hash to Argon2id
    if (needsRehash) {
      const newHash = await hashPassword(password);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });
    }

    // Session duration: 30 days if rememberMe, otherwise 1 day
    const sessionDays = rememberMe ? 30 : 1;

    // Create tracked server-side database session
    const { sessionId } = await SessionService.createSession(
      user.id,
      userAgent,
      ip,
      sessionDays
    );

    const sessionPayload = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      image: user.image,
      emailVerified: user.emailVerified,
      sessionId,
    };

    const token = await createSessionToken(sessionPayload, sessionDays);

    // Send new device notification if appropriate
    const { browser, os } = SecurityAuditService.parseUserAgent(userAgent);
    const deviceName = `${browser} on ${os}`;
    EmailService.sendNewDeviceNotification(user.email, user.name || 'User', deviceName, ip).catch(() => {});

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        image: user.image,
        emailVerified: user.emailVerified,
        usedStorageBytes: Number(user.usedStorageBytes),
        storageQuotaBytes: Number(user.storageQuotaBytes),
      },
      sessionId,
    });

    const isHttps = req.url.startsWith('https:') || req.headers.get('x-forwarded-proto') === 'https';

    res.cookies.set('nexavault_token', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: sessionDays * 24 * 60 * 60,
    });

    return res;
  } catch (err: any) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Internal server error during login.' }, { status: 500 });
  }
}
