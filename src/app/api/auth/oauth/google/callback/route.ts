import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { getCurrentUser, createSessionToken } from '@/lib/auth';
import { GoogleAuthService } from '@/lib/services/googleAuthService';
import { SessionService } from '@/lib/services/security/sessionService';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';
import { EmailService } from '@/lib/services/emailService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const currentOrigin = `${url.protocol}//${url.host}`;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    console.warn('Google OAuth returned error:', error);
    return NextResponse.redirect(`${currentOrigin}/?auth_error=${encodeURIComponent(error)}`);
  }

  if (!code || !state) {
    return NextResponse.redirect(`${currentOrigin}/?auth_error=Missing_authorization_code_or_state`);
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get('g_oauth_state')?.value;
  const codeVerifier = cookieStore.get('g_oauth_cv')?.value;

  // 1. Verify CSRF State
  if (!savedState || savedState !== state) {
    return NextResponse.redirect(`${currentOrigin}/?auth_error=Invalid_OAuth_state_CSRF_mismatch`);
  }

  if (!codeVerifier) {
    return NextResponse.redirect(`${currentOrigin}/?auth_error=Missing_PKCE_verifier`);
  }

  const redirectUri = `${currentOrigin}/api/auth/oauth/google/callback`;

  try {
    // 2. Exchange code & verify official Google ID token
    const googleUser = await GoogleAuthService.verifyAuthorizationCode(code, codeVerifier, redirectUri);

    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    // Check if user is currently authenticated (Account Linking Flow)
    const currentUser = await getCurrentUser();

    let targetUser: any = null;

    if (currentUser) {
      // User is logged in: Link Google account to this user
      targetUser = await prisma.user.findUnique({ where: { id: currentUser.userId } });

      if (!targetUser) {
        return NextResponse.redirect(`${currentOrigin}/?auth_error=User_not_found`);
      }

      // Check if this Google account is already linked to another account
      const existingLink = await prisma.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: 'google',
            providerAccountId: googleUser.sub,
          },
        },
      });

      if (existingLink && existingLink.userId !== targetUser.id) {
        return NextResponse.redirect(`${currentOrigin}/?auth_error=Google_account_already_linked_to_another_user`);
      }

      if (!existingLink) {
        await prisma.oAuthAccount.create({
          data: {
            userId: targetUser.id,
            provider: 'google',
            providerAccountId: googleUser.sub,
            email: googleUser.email,
            displayName: googleUser.name,
            avatarUrl: googleUser.picture,
          },
        });

        // Audit log
        await SecurityAuditService.logSecurityEvent({
          userId: targetUser.id,
          eventType: 'SECURITY_SETTING_CHANGED',
          details: `Linked Google account (${googleUser.email})`,
          ipAddress: ip,
          userAgent,
        });

        await EmailService.sendOAuthLinkedNotification(targetUser.email, targetUser.name || 'User', 'Google', true);
      }

      const res = NextResponse.redirect(`${currentOrigin}/?oauth_linked=true`);
      res.cookies.delete('g_oauth_state');
      res.cookies.delete('g_oauth_cv');
      return res;
    }

    // 3. User is NOT logged in: Sign In or Register via Google
    // Check if OAuth account exists
    const oauthRecord = await prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: 'google',
          providerAccountId: googleUser.sub,
        },
      },
      include: { user: true },
    });

    if (oauthRecord) {
      targetUser = oauthRecord.user;
    } else {
      // Check if user exists by verified email
      const existingUser = await prisma.user.findUnique({
        where: { email: googleUser.email },
      });

      if (existingUser) {
        targetUser = existingUser;
        // Link Google account
        await prisma.oAuthAccount.create({
          data: {
            userId: targetUser.id,
            provider: 'google',
            providerAccountId: googleUser.sub,
            email: googleUser.email,
            displayName: googleUser.name,
            avatarUrl: googleUser.picture,
          },
        });
        if (!targetUser.emailVerified && googleUser.emailVerified) {
          await prisma.user.update({
            where: { id: targetUser.id },
            data: { emailVerified: true },
          });
        }
      } else {
        // Register new user via Google
        targetUser = await prisma.user.create({
          data: {
            email: googleUser.email,
            name: googleUser.name || googleUser.email.split('@')[0],
            image: googleUser.picture,
            emailVerified: googleUser.emailVerified,
            status: 'ACTIVE',
            role: 'USER',
          },
        });

        await prisma.oAuthAccount.create({
          data: {
            userId: targetUser.id,
            provider: 'google',
            providerAccountId: googleUser.sub,
            email: googleUser.email,
            displayName: googleUser.name,
            avatarUrl: googleUser.picture,
          },
        });
      }
    }

    // Create tracked session
    const sessionDays = targetUser.sessionTimeoutDays || 7;
    const { sessionId } = await SessionService.createSession(
      targetUser.id,
      userAgent,
      ip,
      sessionDays
    );

    const sessionPayload = {
      userId: targetUser.id,
      email: targetUser.email,
      name: targetUser.name,
      role: targetUser.role,
      image: targetUser.image,
      emailVerified: targetUser.emailVerified,
      sessionId,
    };

    const token = await createSessionToken(sessionPayload, sessionDays);

    const res = NextResponse.redirect(`${currentOrigin}/?auth=google_success`);
    const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

    res.cookies.set('nexavault_token', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: sessionDays * 24 * 60 * 60,
    });

    res.cookies.delete('g_oauth_state');
    res.cookies.delete('g_oauth_cv');

    return res;
  } catch (err: any) {
    console.error('Google OAuth callback error:', err);
    return NextResponse.redirect(`${currentOrigin}/?auth_error=${encodeURIComponent(err.message || 'Authentication_failed')}`);
  }
}
