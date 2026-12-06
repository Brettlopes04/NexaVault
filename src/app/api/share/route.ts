import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const baseUrl = process.env.NEXTAUTH_URL || new URL(req.url).origin;
    const data = await SharingService.getDashboardData(user.userId, baseUrl);
    return NextResponse.json(data);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const baseUrl = process.env.NEXTAUTH_URL || new URL(req.url).origin;

    const shareLink = await SharingService.createShareLink(
      user.userId,
      {
        fileId: body.fileId,
        folderId: body.folderId,
        password: body.password,
        expiresInDays: body.expiresInDays,
        allowDownload: body.allowDownload ?? true,
        permission: body.permission || 'VIEW',
        maxUses: body.maxUses,
      },
      baseUrl
    );

    return NextResponse.json({
      success: true,
      shareLink,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}
