import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { UniversalNoteSchema, NoteItemData } from '@/types/notes';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;

    const note = await prisma.noteItem.findFirst({
      where: {
        id,
        userId: user.userId,
      },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        },
        _count: {
          select: { versions: true }
        }
      }
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    let isEffectivelyLocked = note.isLocked;
    if (note.isLocked && note.lockType === 'COSMETIC' && note.unlockedUntil && new Date(note.unlockedUntil) > new Date()) {
      isEffectivelyLocked = false;
    }

    let parsedContent: UniversalNoteSchema;
    let displayPlainText = note.plainText || '';

    if (isEffectivelyLocked) {
      displayPlainText = note.lockType === 'ENCRYPTED' 
        ? '🔒 Protected Note (Zero-Knowledge Encrypted)' 
        : '🔒 Protected Note (Cosmetic Lock)';
      parsedContent = {
        schemaVersion: 1,
        bodyHtml: `<p>🔒 <em>${displayPlainText}</em></p>`,
        plainText: displayPlainText,
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      };
    } else {
      try {
        parsedContent = JSON.parse(note.content);
      } catch {
        parsedContent = {
          schemaVersion: 1,
          bodyHtml: note.content || '',
          plainText: note.plainText || '',
          drawings: [],
          audioRecordings: [],
          attachments: [],
          checklists: [],
        };
      }
    }

    let parsedTags: string[] = [];
    try {
      parsedTags = JSON.parse(note.tags);
    } catch {
      parsedTags = [];
    }

    return NextResponse.json({
      note: {
        ...note,
        isLocked: isEffectivelyLocked,
        content: parsedContent,
        plainText: displayPlainText,
        tags: parsedTags,
        versionCount: note._count.versions,
        createdAt: note.createdAt.toISOString(),
        updatedAt: note.updatedAt.toISOString(),
        lastEditedAt: note.lastEditedAt.toISOString(),
        deletedAt: note.deletedAt ? note.deletedAt.toISOString() : null,
        lockedAt: note.lockedAt ? note.lockedAt.toISOString() : null,
        unlockedUntil: note.unlockedUntil ? note.unlockedUntil.toISOString() : null,
      }
    });
  } catch (err: any) {
    console.error('Error in GET /api/notes/[id]:', err);
    return NextResponse.json({ error: 'Failed to fetch note', details: err?.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId }
    });

    if (!existing) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Concurrency Conflict Detection
    if (body.expectedVersion !== undefined && body.expectedVersion !== null) {
      if (body.expectedVersion < existing.version) {
        return NextResponse.json(
          {
            error: 'CONFLICT',
            message: 'Note has been modified elsewhere since you opened it.',
            currentVersion: existing.version,
            serverUpdatedAt: existing.lastEditedAt.toISOString(),
          },
          { status: 409 }
        );
      }
    }

    const {
      title,
      folderId,
      type,
      color,
      content,
      tags,
      isPinned,
      isFavorite,
      isArchived,
      isLocked,
      lockType,
      encryptedData,
      encryptionIv,
    } = body;

    const updateData: any = {
      lastEditedAt: new Date(),
    };

    if (title !== undefined) updateData.title = title.trim() || 'Untitled Note';
    if (folderId !== undefined) updateData.folderId = folderId || null;
    if (type !== undefined) updateData.type = type;
    if (color !== undefined) updateData.color = color;
    if (isPinned !== undefined) updateData.isPinned = Boolean(isPinned);
    if (isFavorite !== undefined) updateData.isFavorite = Boolean(isFavorite);
    if (isArchived !== undefined) updateData.isArchived = Boolean(isArchived);
    if (isLocked !== undefined) updateData.isLocked = Boolean(isLocked);
    if (lockType !== undefined) updateData.lockType = lockType;
    if (encryptedData !== undefined) updateData.encryptedData = encryptedData;
    if (encryptionIv !== undefined) updateData.encryptionIv = encryptionIv;
    if (tags !== undefined) updateData.tags = JSON.stringify(Array.isArray(tags) ? tags : []);

    let newVersionNumber = existing.version + 1;
    updateData.version = newVersionNumber;

    if (encryptedData && encryptionIv && (lockType === 'ENCRYPTED' || existing.lockType === 'ENCRYPTED')) {
      updateData.plainText = '🔒 Protected Private Note (Zero-Knowledge Encrypted)';
      updateData.content = JSON.stringify({
        schemaVersion: 1,
        bodyHtml: '<p>🔒 <em>Protected Private Note (Zero-Knowledge Encrypted)</em></p>',
        plainText: updateData.plainText,
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      });
    } else if (content !== undefined) {
      updateData.content = JSON.stringify(content);
      updateData.plainText = content.plainText || '';
      updateData.hasHandwriting = (content.drawings && content.drawings.length > 0) || type === 'HANDWRITING';
      updateData.hasAudio = (content.audioRecordings && content.audioRecordings.length > 0) || type === 'AUDIO';
      updateData.hasPdf = !!content.pdfDocument?.fileId || type === 'PDF_ANNOTATION';
      updateData.hasAttachments = (content.attachments && content.attachments.length > 0);
    }

    const updatedNote = await prisma.noteItem.update({
      where: { id },
      data: updateData,
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        }
      }
    });

    // Create a version snapshot if content changed meaningfully or if explicitly requested
    if (body.createSnapshot || (content && newVersionNumber % 5 === 0)) {
      await prisma.noteVersion.create({
        data: {
          noteId: id,
          version: newVersionNumber,
          title: updatedNote.title,
          content: updatedNote.content,
          summary: body.snapshotSummary || 'Saved checkpoint',
          changeSource: body.changeSource || (body.createSnapshot ? 'MANUAL_SAVE' : 'AUTO_SAVE'),
          authorId: user.userId,
        }
      });

      // Enforce retention policy: prune excess AUTO_SAVE versions if > 50
      const versionCount = await prisma.noteVersion.count({ where: { noteId: id } });
      if (versionCount > 50) {
        const oldAutoVersions = await prisma.noteVersion.findMany({
          where: { noteId: id, changeSource: 'AUTO_SAVE' },
          orderBy: { version: 'asc' },
          take: versionCount - 50,
        });
        if (oldAutoVersions.length > 0) {
          await prisma.noteVersion.deleteMany({
            where: { id: { in: oldAutoVersions.map((v) => v.id) } },
          });
        }
      }
    }

    let parsedContent: UniversalNoteSchema;
    try {
      parsedContent = JSON.parse(updatedNote.content);
    } catch {
      parsedContent = content || { schemaVersion: 1, bodyHtml: '', plainText: '', drawings: [], audioRecordings: [], attachments: [], checklists: [] };
    }

    let parsedTags: string[] = [];
    try {
      parsedTags = JSON.parse(updatedNote.tags);
    } catch {
      parsedTags = [];
    }

    return NextResponse.json({
      note: {
        ...updatedNote,
        content: parsedContent,
        tags: parsedTags,
        createdAt: updatedNote.createdAt.toISOString(),
        updatedAt: updatedNote.updatedAt.toISOString(),
        lastEditedAt: updatedNote.lastEditedAt.toISOString(),
        deletedAt: updatedNote.deletedAt ? updatedNote.deletedAt.toISOString() : null,
      }
    });
  } catch (err: any) {
    console.error('Error in PUT /api/notes/[id]:', err);
    return NextResponse.json({ error: 'Failed to update note', details: err?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId }
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Permanent delete if already in trash
    if (note.deletedAt !== null) {
      await prisma.noteItem.delete({
        where: { id }
      });
      return NextResponse.json({ success: true, message: 'Note permanently deleted' });
    }

    // Soft delete to Trash
    const trashed = await prisma.noteItem.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isPinned: false, // unpin when moving to trash
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Note moved to Trash',
      deletedAt: trashed.deletedAt?.toISOString()
    });
  } catch (err: any) {
    console.error('Error in DELETE /api/notes/[id]:', err);
    return NextResponse.json({ error: 'Failed to delete note', details: err?.message }, { status: 500 });
  }
}
