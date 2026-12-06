import { NextResponse } from 'next/server';
import { GoogleAuthService } from '@/lib/services/googleAuthService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const currentOrigin = `${url.protocol}//${url.host}`;
  const isConfigured = GoogleAuthService.isConfigured();

  return NextResponse.json({
    configured: isConfigured,
    clientId: isConfigured ? process.env.GOOGLE_CLIENT_ID : null,
    redirectUri: `${currentOrigin}/api/auth/oauth/google/callback`,
    instructions: GoogleAuthService.getSetupInstructions(currentOrigin),
  });
}
