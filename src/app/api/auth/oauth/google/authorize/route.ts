import { NextResponse } from 'next/server';
import { GoogleAuthService } from '@/lib/services/googleAuthService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const currentOrigin = `${url.protocol}//${url.host}`;
  const redirectUri = `${currentOrigin}/api/auth/oauth/google/callback`;

  if (!GoogleAuthService.isConfigured()) {
    // If not configured, return setup guide
    return NextResponse.json(
      {
        configured: false,
        error: 'Google OAuth credentials are not configured in your environment.',
        instructions: GoogleAuthService.getSetupInstructions(currentOrigin),
      },
      { status: 400 }
    );
  }

  const { url: authUrl, state, codeVerifier } = GoogleAuthService.generateAuthUrl(redirectUri);

  const res = NextResponse.redirect(authUrl);
  const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

  // Set short-lived security cookies (10 minutes)
  res.cookies.set('g_oauth_state', state, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });

  res.cookies.set('g_oauth_cv', codeVerifier, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });

  return res;
}
