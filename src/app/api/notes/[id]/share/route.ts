import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    const note = await prisma.noteItem.findFirst({
      where: {
        id,
        OR: [
          { userId: user.userId },
          { shares: { some: { recipientId: user.userId, status: 'ACCEPTED' } } },
        ],
      },
      include: {
        shares: {
          where: { status: 'ACCEPTED' },
          include: {
            recipient: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        shareLinks: {
          where: { isRevoked: false },
        },
      },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or access denied' }, { status: 404 });
    }

    const isOwner = note.userId === user.userId;

    return NextResponse.json({
      noteId: id,
      title: note.title,
      isOwner,
      shares: note.shares.map((s) => ({
        id: s.id,
        recipient: s.recipient,
        permission: s.permission,
        createdAt: s.createdAt.toISOString(),
      })),
      shareLinks: note.shareLinks.map((l) => ({
        id: l.id,
        token: l.token,
        permission: l.permission,
        expiresAt: l.expiresAt ? l.expiresAt.toISOString() : null,
        isPasswordProtected: l.isPasswordProtected,
        accessCount: l.accessCount,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in GET /api/notes/[id]/share:', err);
    return NextResponse.json({ error: 'Failed to fetch share details', details: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or you are not the owner' }, { status: 403 });
    }

    const shareType = body.type || (body.email ? 'USER' : 'LINK');

    // 1. Authenticated User-to-User Share
    if (shareType === 'USER') {
      const email = body.email?.trim().toLowerCase();
      const permission = (body.permission || 'VIEW').toUpperCase(); // VIEW | EDIT

      if (!email) {
        return NextResponse.json({ error: 'Recipient email is required' }, { status: 400 });
      }

      if (email === user.email.toLowerCase()) {
        return NextResponse.json({ error: 'You cannot share a note with yourself' }, { status: 400 });
      }

      const recipient = await prisma.user.findUnique({
        where: { email },
        select: { id: true, name: true, email: true },
      });

      if (!recipient) {
        return NextResponse.json({ error: `User with email "${email}" not found on NexaVault` }, { status: 404 });
      }

      // Check existing share
      const existing = await prisma.userShare.findFirst({
        where: { noteId: id, recipientId: recipient.id },
      });

      let share;
      if (existing) {
        share = await prisma.userShare.update({
          where: { id: existing.id },
          data: {
            permission: permission === 'EDIT' ? 'EDIT' : 'VIEW',
            status: 'ACCEPTED',
          },
          include: {
            recipient: { select: { id: true, name: true, email: true } },
          },
        });
      } else {
        share = await prisma.userShare.create({
          data: {
            noteId: id,
            ownerId: user.userId,
            recipientId: recipient.id,
            permission: permission === 'EDIT' ? 'EDIT' : 'VIEW',
            status: 'ACCEPTED',
          },
          include: {
            recipient: { select: { id: true, name: true, email: true } },
          },
        });
      }

      return NextResponse.json({
        success: true,
        message: `Shared note with ${recipient.email} (${permission})`,
        share: {
          id: share.id,
          recipient: share.recipient,
          permission: share.permission,
          createdAt: share.createdAt.toISOString(),
        },
      });
    }

    // 2. Share Link (Public / Password / Expiring)
    if (shareType === 'LINK') {
      const token = crypto.randomBytes(16).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const permission = (body.permission || 'VIEW').toUpperCase();
      const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
      let passwordHash: string | null = null;
      let isPasswordProtected = false;

      if (body.password) {
        passwordHash = await bcrypt.hash(body.password, 10);
        isPasswordProtected = true;
      }

      const link = await prisma.shareLink.create({
        data: {
          noteId: id,
          token,
          tokenHash,
          createdById: user.userId,
          permission: permission === 'EDIT' ? 'EDIT' : 'VIEW',
          expiresAt,
          isPasswordProtected,
          passwordHash,
          allowDownload: body.allowDownload !== false,
        },
      });

      return NextResponse.json({
        success: true,
        message: 'Created share link',
        shareUrl: `/share/${token}`,
        link: {
          id: link.id,
          token: link.token,
          permission: link.permission,
          expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
          isPasswordProtected: link.isPasswordProtected,
          createdAt: link.createdAt.toISOString(),
        },
      });
    }

    return NextResponse.json({ error: 'Invalid share type' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/share:', err);
    return NextResponse.json({ error: 'Failed to share note', details: err?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);

    const userShareId = searchParams.get('userShareId');
    const shareLinkId = searchParams.get('shareLinkId');

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or access denied' }, { status: 403 });
    }

    if (userShareId) {
      await prisma.userShare.deleteMany({
        where: { id: userShareId, noteId: id, ownerId: user.userId },
      });
      return NextResponse.json({ success: true, message: 'Collaborator permission revoked' });
    }

    if (shareLinkId) {
      await prisma.shareLink.updateMany({
        where: { id: shareLinkId, noteId: id, createdById: user.userId },
        data: { isRevoked: true, revokedAt: new Date() },
      });
      return NextResponse.json({ success: true, message: 'Share link revoked successfully' });
    }

    return NextResponse.json({ error: 'Missing userShareId or shareLinkId parameter' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in DELETE /api/notes/[id]/share:', err);
    return NextResponse.json({ error: 'Failed to revoke share', details: err?.message }, { status: 500 });
  }
}
