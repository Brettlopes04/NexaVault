import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { UniversalNoteSchema } from '@/types/notes';

export const dynamic = 'force-dynamic';

/**
 * Note Conflict Resolution Handler
 * Supports:
 * - KEEP_SERVER: Discard local changes and reload current server revision
 * - OVERWRITE_FORCE: Force local version over server version (creates auditable revision)
 * - SAVE_COPY: Safely preserves conflicting version as an independent note copy
 * - MANUAL_MERGE: Applies user-inspected compatible text merge
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const {
      noteId,
      resolution, // 'KEEP_SERVER' | 'OVERWRITE_FORCE' | 'SAVE_COPY' | 'MANUAL_MERGE'
      localPayload,
      mergedTitle,
      mergedContent,
    } = body;

    if (!noteId || !resolution) {
      return NextResponse.json({ error: 'Missing required noteId or resolution strategy' }, { status: 400 });
    }

    const serverNote = await prisma.noteItem.findFirst({
      where: { id: noteId, userId: user.userId },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true },
        },
      },
    });

    if (!serverNote) {
      return NextResponse.json({ error: 'Server note not found or access denied' }, { status: 404 });
    }

    let parsedServerContent: UniversalNoteSchema;
    try {
      parsedServerContent = JSON.parse(serverNote.content);
    } catch {
      parsedServerContent = { schemaVersion: 1, bodyHtml: '', plainText: '', drawings: [], audioRecordings: [], attachments: [], checklists: [] };
    }

    // 1. KEEP_SERVER: Accept active server version
    if (resolution === 'KEEP_SERVER') {
      return NextResponse.json({
        success: true,
        resolution: 'KEEP_SERVER',
        message: `Accepted active server revision v${serverNote.version}.`,
        note: {
          ...serverNote,
          content: parsedServerContent,
          tags: JSON.parse(serverNote.tags || '[]'),
          createdAt: serverNote.createdAt.toISOString(),
          updatedAt: serverNote.updatedAt.toISOString(),
          lastEditedAt: serverNote.lastEditedAt.toISOString(),
        },
      });
    }

    // 2. SAVE_COPY: Create an independent note preserving conflicting local version
    if (resolution === 'SAVE_COPY') {
      const copyTitle = localPayload?.title
        ? `${localPayload.title} (Conflicting Copy)`
        : `${serverNote.title} (Conflicting Copy)`;

      const copyContent = localPayload?.content || parsedServerContent;
      const copyContentJson = JSON.stringify(copyContent);

      const copyNote = await prisma.noteItem.create({
        data: {
          userId: user.userId,
          folderId: serverNote.folderId,
          title: copyTitle,
          content: copyContentJson,
          plainText: copyContent.plainText || localPayload?.plainText || '',
          color: localPayload?.color || serverNote.color,
          type: localPayload?.type || serverNote.type,
          tags: localPayload?.tags ? JSON.stringify(localPayload.tags) : serverNote.tags,
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          hasHandwriting: (copyContent.drawings && copyContent.drawings.length > 0) || serverNote.hasHandwriting,
          hasAudio: (copyContent.audioRecordings && copyContent.audioRecordings.length > 0) || serverNote.hasAudio,
          hasPdf: !!copyContent.pdfDocument?.fileId || serverNote.hasPdf,
          hasAttachments: (copyContent.attachments && copyContent.attachments.length > 0) || serverNote.hasAttachments,
          version: 1,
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
          noteId: copyNote.id,
          version: 1,
          title: copyNote.title,
          content: copyNote.content,
          summary: `Preserved conflicting offline copy of note "${serverNote.title}"`,
          changeSource: 'CONFLICT_MERGE',
          authorId: user.userId,
        },
      });

      return NextResponse.json({
        success: true,
        resolution: 'SAVE_COPY',
        message: `Saved conflicting version as new note "${copyTitle}".`,
        createdCopyId: copyNote.id,
        note: {
          ...copyNote,
          content: copyContent,
          tags: JSON.parse(copyNote.tags || '[]'),
          createdAt: copyNote.createdAt.toISOString(),
          updatedAt: copyNote.updatedAt.toISOString(),
          lastEditedAt: copyNote.lastEditedAt.toISOString(),
        },
      });
    }

    // 3. OVERWRITE_FORCE: Overwrite server version with local data as a new auditable version
    if (resolution === 'OVERWRITE_FORCE') {
      const newVersion = serverNote.version + 1;
      const content = localPayload?.content || parsedServerContent;
      const contentJson = JSON.stringify(content);

      const updated = await prisma.noteItem.update({
        where: { id: serverNote.id },
        data: {
          title: localPayload?.title || serverNote.title,
          content: contentJson,
          plainText: content.plainText || localPayload?.plainText || serverNote.plainText,
          color: localPayload?.color || serverNote.color,
          tags: localPayload?.tags ? JSON.stringify(localPayload.tags) : serverNote.tags,
          version: newVersion,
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
          noteId: updated.id,
          version: newVersion,
          title: updated.title,
          content: updated.content,
          summary: 'Forced local version overwrite after conflict inspection',
          changeSource: 'CONFLICT_OVERWRITE',
          authorId: user.userId,
        },
      });

      return NextResponse.json({
        success: true,
        resolution: 'OVERWRITE_FORCE',
        message: `Overwrote note with local changes as revision v${newVersion}.`,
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

    // 4. MANUAL_MERGE: Apply manually reviewed merged text & content
    if (resolution === 'MANUAL_MERGE') {
      const newVersion = serverNote.version + 1;
      const content = mergedContent || parsedServerContent;
      const title = mergedTitle || serverNote.title;
      const contentJson = JSON.stringify(content);

      const updated = await prisma.noteItem.update({
        where: { id: serverNote.id },
        data: {
          title,
          content: contentJson,
          plainText: content.plainText || '',
          version: newVersion,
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
          noteId: updated.id,
          version: newVersion,
          title: updated.title,
          content: updated.content,
          summary: 'Applied manual merge of compatible changes',
          changeSource: 'CONFLICT_MERGE',
          authorId: user.userId,
        },
      });

      return NextResponse.json({
        success: true,
        resolution: 'MANUAL_MERGE',
        message: `Merged revisions into revision v${newVersion}.`,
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

    return NextResponse.json({ error: `Unsupported resolution strategy "${resolution}"` }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/conflicts/resolve:', err);
    return NextResponse.json({ error: 'Failed to resolve conflict', details: err?.message }, { status: 500 });
  }
}
