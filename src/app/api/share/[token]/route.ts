import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const body = await req.json().catch(() => ({}));
    const user = await getCurrentUser();

    // Extract client IP and User-Agent
    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    const result = await SharingService.getShareLinkData(
      token,
      body.password,
      ip,
      userAgent,
      user?.userId
    );

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Share access denied' }, { status: 400 });
  }
}
