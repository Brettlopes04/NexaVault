import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth, comparePassword } from '@/lib/auth';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';
import { UniversalNoteSchema } from '@/types/notes';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true },
        },
      },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    if (!note.isLocked) {
      let content: UniversalNoteSchema;
      try {
        content = JSON.parse(note.content);
      } catch {
        content = {
          schemaVersion: 1,
          bodyHtml: note.content || '',
          plainText: note.plainText || '',
          drawings: [],
          audioRecordings: [],
          attachments: [],
          checklists: [],
        };
      }

      return NextResponse.json({
        success: true,
        message: 'Note is already unlocked',
        isLocked: false,
        lockType: 'NONE',
        note: {
          ...note,
          content,
          tags: JSON.parse(note.tags || '[]'),
          createdAt: note.createdAt.toISOString(),
          updatedAt: note.updatedAt.toISOString(),
          lastEditedAt: note.lastEditedAt.toISOString(),
        },
      });
    }

    // 1. Cosmetic Privacy Unlock (Reauthentication via user password)
    if (note.lockType === 'COSMETIC') {
      const { password, permanentUnlock = false } = body;

      if (!password) {
        return NextResponse.json(
          { error: 'Password reauthentication required to unlock this note.' },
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
        return NextResponse.json({ error: 'Please set an account password in Settings to unlock password-protected notes.' }, { status: 400 });
      }

      const { match: isMatch } = await comparePassword(password, dbUser.passwordHash);
      if (!isMatch) {
        await SecurityAuditService.logSecurityEvent({
          userId: user.userId,
          eventType: 'NOTE_UNLOCK_FAILED',
          details: `Failed unlock attempt for cosmetic locked note "${note.title}": incorrect password`,
        });
        return NextResponse.json({ error: 'Incorrect password. Unlock failed.' }, { status: 401 });
      }

      // Valid password: grant temporary 15-minute access or permanently unlock if requested
      const unlockDurationMinutes = 15;
      const unlockedUntil = permanentUnlock ? null : new Date(Date.now() + unlockDurationMinutes * 60 * 1000);

      const updated = await prisma.noteItem.update({
        where: { id },
        data: {
          isLocked: !permanentUnlock,
          lockType: permanentUnlock ? 'NONE' : 'COSMETIC',
          unlockedUntil,
          lockedAt: permanentUnlock ? null : note.lockedAt,
        },
        include: {
          folder: {
            select: { id: true, name: true, color: true, icon: true, isNotebook: true },
          },
        },
      });

      await SecurityAuditService.logSecurityEvent({
        userId: user.userId,
        eventType: permanentUnlock ? 'NOTE_LOCK_REMOVED' : 'NOTE_UNLOCKED',
        details: `Note "${note.title}" ${permanentUnlock ? 'permanently unlocked' : 'temporarily unlocked (15m window)'}`,
      });

      let content: UniversalNoteSchema;
      try {
        content = JSON.parse(updated.content);
      } catch {
        content = {
          schemaVersion: 1,
          bodyHtml: updated.content || '',
          plainText: updated.plainText || '',
          drawings: [],
          audioRecordings: [],
          attachments: [],
          checklists: [],
        };
      }

      return NextResponse.json({
        success: true,
        message: permanentUnlock ? 'Note lock removed permanently' : 'Note unlocked for this session (15m timeout)',
        isLocked: updated.isLocked,
        lockType: updated.lockType,
        unlockedUntil: updated.unlockedUntil?.toISOString() || null,
        note: {
          ...updated,
          content,
          tags: JSON.parse(updated.tags || '[]'),
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
          lastEditedAt: updated.lastEditedAt.toISOString(),
        },
      });
    }

    // 2. Cryptographic Zero-Knowledge Unlock
    if (note.lockType === 'ENCRYPTED') {
      const { permanentUnlock = false, decryptedContent } = body;

      // If user wants to permanently decrypt the note on the server
      if (permanentUnlock && decryptedContent) {
        const plainText = decryptedContent.plainText || '';
        const updated = await prisma.noteItem.update({
          where: { id },
          data: {
            isLocked: false,
            lockType: 'NONE',
            encryptedData: null,
            encryptionIv: null,
            content: JSON.stringify(decryptedContent),
            plainText,
            lockedAt: null,
            unlockedUntil: null,
            version: { increment: 1 },
            lastEditedAt: new Date(),
          },
          include: {
            folder: {
              select: { id: true, name: true, color: true, icon: true, isNotebook: true },
            },
          },
        });

        await prisma.noteVersion.create({
          data: {
            noteId: id,
            version: updated.version,
            title: updated.title,
            content: JSON.stringify(decryptedContent),
            isLocked: false,
            lockType: 'NONE',
            summary: 'Decrypted and converted to standard unencrypted note',
            changeSource: 'NOTE_UNLOCKED',
            authorId: user.userId,
          },
        });

        await SecurityAuditService.logSecurityEvent({
          userId: user.userId,
          eventType: 'NOTE_ENCRYPTION_REMOVED',
          details: `Zero-knowledge encryption permanently removed from note "${note.title}"`,
        });

        return NextResponse.json({
          success: true,
          message: 'Note encryption removed permanently',
          note: {
            ...updated,
            content: decryptedContent,
            tags: JSON.parse(updated.tags || '[]'),
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
            lastEditedAt: updated.lastEditedAt.toISOString(),
          },
        });
      }

      // Return encrypted payload for client-side decryption using Vault Key
      return NextResponse.json({
        success: true,
        lockType: 'ENCRYPTED',
        isLocked: true,
        encryptedData: note.encryptedData,
        encryptionIv: note.encryptionIv,
        title: note.title,
        noteId: note.id,
        version: note.version,
        message: 'Payload ready for client-side zero-knowledge decryption',
      });
    }

    return NextResponse.json({ error: 'Unrecognized lock type' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/unlock:', err);
    return NextResponse.json({ error: 'Failed to unlock note', details: err?.message }, { status: 500 });
  }
}
