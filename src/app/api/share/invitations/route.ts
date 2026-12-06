import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const { fileId, folderId, recipientEmail, permission, expiresInDays } = body;

    if (!recipientEmail) {
      return NextResponse.json({ error: 'recipientEmail is required' }, { status: 400 });
    }

    const share = await SharingService.inviteUser(user.userId, {
      fileId,
      folderId,
      recipientEmail,
      permission: permission || 'VIEW',
      expiresInDays,
    });

    return NextResponse.json({ success: true, share });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Failed to send invitation' }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { shareId, action, permission, expiresInDays } = body;

    if (!shareId) {
      return NextResponse.json({ error: 'shareId is required' }, { status: 400 });
    }

    // Accept / Decline action
    if (action === 'ACCEPT' || action === 'DECLINE') {
      await SharingService.respondToInvitation(user.userId, shareId, action);
      return NextResponse.json({ success: true, action });
    }

    // Permission update action
    if (action === 'UPDATE_PERMISSION' && permission) {
      await SharingService.updateUserSharePermission(user.userId, shareId, permission, expiresInDays);
      return NextResponse.json({ success: true, permission });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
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
    const shareId = searchParams.get('shareId');

    if (!shareId) {
      return NextResponse.json({ error: 'shareId query parameter is required' }, { status: 400 });
    }

    await SharingService.revokeUserShare(user.userId, shareId);
    return NextResponse.json({ success: true, message: 'Share revoked successfully' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}
