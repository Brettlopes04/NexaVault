import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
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

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const lockType: 'COSMETIC' | 'ENCRYPTED' = body.lockType === 'ENCRYPTED' ? 'ENCRYPTED' : 'COSMETIC';
    const { encryptedData, encryptionIv } = body;

    let updatedNote;

    if (lockType === 'ENCRYPTED') {
      if (!encryptedData || !encryptionIv) {
        return NextResponse.json(
          { error: 'Missing encryptedData or encryptionIv required for cryptographic lock.' },
          { status: 400 }
        );
      }

      // Zero-knowledge cryptographic lock:
      // Plaintext is cleared from the database, replaced with ciphertext and IV
      const maskedContent = JSON.stringify({
        schemaVersion: 1,
        bodyHtml: '<p>🔒 <em>Protected Private Note (Zero-Knowledge Encrypted)</em></p>',
        plainText: '🔒 Protected Private Note (Zero-Knowledge Encrypted)',
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      });

      updatedNote = await prisma.noteItem.update({
        where: { id },
        data: {
          isLocked: true,
          lockType: 'ENCRYPTED',
          encryptedData,
          encryptionIv,
          content: maskedContent,
          plainText: '🔒 Protected Private Note (Zero-Knowledge Encrypted)',
          lockedAt: new Date(),
          unlockedUntil: null,
          version: { increment: 1 },
          lastEditedAt: new Date(),
        },
      });

      // Snapshot encrypted revision
      await prisma.noteVersion.create({
        data: {
          noteId: id,
          version: updatedNote.version,
          title: updatedNote.title,
          content: maskedContent,
          isLocked: true,
          lockType: 'ENCRYPTED',
          encryptedData,
          encryptionIv,
          summary: 'Encrypted with Zero-Knowledge AES-256-GCM Vault Key',
          changeSource: 'NOTE_LOCKED',
          authorId: user.userId,
        },
      });
    } else {
      // Cosmetic Privacy Lock:
      // Content remains stored securely in DB but is masked from lists/previews and requires reauth
      updatedNote = await prisma.noteItem.update({
        where: { id },
        data: {
          isLocked: true,
          lockType: 'COSMETIC',
          lockedAt: new Date(),
          unlockedUntil: null,
          version: { increment: 1 },
          lastEditedAt: new Date(),
        },
      });

      await prisma.noteVersion.create({
        data: {
          noteId: id,
          version: updatedNote.version,
          title: updatedNote.title,
          content: updatedNote.content,
          isLocked: true,
          lockType: 'COSMETIC',
          summary: 'Locked with Cosmetic Privacy screen protection',
          changeSource: 'NOTE_LOCKED',
          authorId: user.userId,
        },
      });
    }

    await SecurityAuditService.logSecurityEvent({
      userId: user.userId,
      eventType: 'NOTE_LOCKED',
      details: `Note "${updatedNote.title}" locked with ${lockType} protection`,
    });

    return NextResponse.json({
      success: true,
      message: `Note locked successfully with ${lockType} protection`,
      note: {
        id: updatedNote.id,
        title: updatedNote.title,
        isLocked: updatedNote.isLocked,
        lockType: updatedNote.lockType,
        lockedAt: updatedNote.lockedAt?.toISOString(),
        version: updatedNote.version,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/lock:', err);
    return NextResponse.json({ error: 'Failed to lock note', details: err?.message }, { status: 500 });
  }
}
