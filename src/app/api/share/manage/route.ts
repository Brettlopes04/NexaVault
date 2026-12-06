import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { linkId, action, ...dto } = body;

    if (!linkId) {
      return NextResponse.json({ error: 'linkId is required' }, { status: 400 });
    }

    if (action === 'REVOKE') {
      await SharingService.revokeShareLink(user.userId, linkId);
      return NextResponse.json({ success: true, message: 'Link revoked successfully' });
    }

    await SharingService.updateShareLink(user.userId, linkId, dto);
    return NextResponse.json({ success: true, message: 'Link updated successfully' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const linkId = searchParams.get('linkId');

    if (!linkId) {
      return NextResponse.json({ error: 'linkId query parameter is required' }, { status: 400 });
    }

    await SharingService.deleteShareLink(user.userId, linkId);
    return NextResponse.json({ success: true, message: 'Link deleted successfully' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}
