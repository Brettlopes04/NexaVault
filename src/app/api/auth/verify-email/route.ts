import { NextResponse } from 'next/server';
import { verifyEmailVerificationToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const currentOrigin = `${url.protocol}//${url.host}`;
  const token = url.searchParams.get('token');

  if (!token) {
    return NextResponse.redirect(`${currentOrigin}/?verify_error=Missing_token`);
  }

  const result = await verifyEmailVerificationToken(token);

  if (!result.success) {
    return NextResponse.redirect(`${currentOrigin}/?verify_error=${encodeURIComponent(result.error || 'Verification_failed')}`);
  }

  return NextResponse.redirect(`${currentOrigin}/?verified=true`);
}

export async function POST(req: Request) {
  try {
    const { token } = await req.json();
    if (!token) {
      return NextResponse.json({ error: 'Verification token is required.' }, { status: 400 });
    }

    const result = await verifyEmailVerificationToken(token);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: 'Email verified successfully.' });
  } catch (err: any) {
    console.error('Verify email POST error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
