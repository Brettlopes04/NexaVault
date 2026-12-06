import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { requireAuth, comparePassword } from '@/lib/auth';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();

    const { password } = body;
    if (!password) {
      return NextResponse.json(
        { error: 'Password reauthentication required to securely shred a private note.' },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!dbUser.passwordHash) {
      return NextResponse.json({ error: 'Please set an account password in Account Settings before performing secure deletion.' }, { status: 400 });
    }

    const { match: isMatch } = await comparePassword(password, dbUser.passwordHash);
    if (!isMatch) {
      await SecurityAuditService.logSecurityEvent({
        userId: user.userId,
        eventType: 'NOTE_SECURE_DELETE_FAILED',
        details: `Failed attempt to shred note ID ${id}: incorrect password`,
      });
      return NextResponse.json({ error: 'Incorrect password. Shredding aborted.' }, { status: 401 });
    }

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const noteTitle = note.title;

    // 1. Forensics scrubbing: overwrite content with random garbage before deletion
    const garbageBytes = crypto.randomBytes(128).toString('base64');
    await prisma.noteItem.update({
      where: { id },
      data: {
        content: garbageBytes,
        plainText: '0000000000000000',
        encryptedData: garbageBytes,
        encryptionIv: '000000000000',
      },
    });

    // 2. Cascade purge: Delete versions, shares, links, reminders, comments
    await prisma.noteVersion.deleteMany({ where: { noteId: id } });
    await prisma.noteComment.deleteMany({ where: { noteId: id } });
    await prisma.userShare.deleteMany({ where: { noteId: id } });
    await prisma.shareLink.deleteMany({ where: { noteId: id } });
    await prisma.noteReminder.deleteMany({ where: { noteId: id } });

    // 3. Final deletion of the note itself
    await prisma.noteItem.delete({ where: { id } });

    await SecurityAuditService.logSecurityEvent({
      userId: user.userId,
      eventType: 'NOTE_SECURE_DELETE',
      details: `Private note "${noteTitle}" and all historical revisions permanently and securely shredded.`,
    });

    return NextResponse.json({
      success: true,
      message: `Note "${noteTitle}" and all associated revisions have been securely and permanently shredded.`,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/secure-delete:', err);
    return NextResponse.json({ error: 'Failed to securely delete note', details: err?.message }, { status: 500 });
  }
}
