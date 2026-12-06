import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { UniversalNoteSchema } from '@/types/notes';

export const dynamic = 'force-dynamic';

/**
 * Cross-Device Notes Synchronization Endpoint
 * GET: Polling / delta synchronization since a given timestamp
 * POST: Batch upstream note synchronization with concurrency control
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const sinceParam = searchParams.get('since');
    const folderId = searchParams.get('folderId');

    const sinceDate = sinceParam ? new Date(Number(sinceParam)) : new Date(0);

    const whereClause: any = {
      userId: user.userId,
      updatedAt: { gte: sinceDate },
    };

    if (folderId) {
      whereClause.folderId = folderId;
    }

    const notes = await prisma.noteItem.findMany({
      where: whereClause,
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true },
        },
        _count: {
          select: { versions: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const parsedNotes = notes.map((note) => {
      let parsedContent: UniversalNoteSchema;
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

      let parsedTags: string[] = [];
      try {
        parsedTags = JSON.parse(note.tags);
      } catch {
        parsedTags = [];
      }

      return {
        ...note,
        content: parsedContent,
        tags: parsedTags,
        versionCount: note._count.versions,
        createdAt: note.createdAt.toISOString(),
        updatedAt: note.updatedAt.toISOString(),
        lastEditedAt: note.lastEditedAt.toISOString(),
        deletedAt: note.deletedAt ? note.deletedAt.toISOString() : null,
      };
    });

    // Also fetch deleted notes since timestamp to synchronize deletions across devices
    const deletedNotes = await prisma.noteItem.findMany({
      where: {
        userId: user.userId,
        deletedAt: { gte: sinceDate },
      },
      select: { id: true, deletedAt: true },
    });

    // Fetch user folders to keep hierarchy consistent
    const folders = await prisma.noteFolder.findMany({
      where: {
        userId: user.userId,
        updatedAt: { gte: sinceDate },
      },
      include: {
        _count: {
          select: { notes: { where: { deletedAt: null } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({
      serverTime: Date.now(),
      notes: parsedNotes,
      deletedNoteIds: deletedNotes.map((d) => d.id),
      folders: folders.map((f) => ({
        ...f,
        notesCount: f._count.notes,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in GET /api/notes/sync:', err);
    return NextResponse.json({ error: 'Failed to synchronize notes', details: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const items = body.items || (body.item ? [body.item] : []);

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Missing items array in sync request' }, { status: 400 });
    }

    const results = [];

    for (const item of items) {
      const {
        noteId,
        idempotencyKey,
        expectedVersion,
        title,
        content,
        plainText,
        folderId,
        color,
        type,
        tags,
        isPinned,
        isFavorite,
        isArchived,
        deletedAt,
        changeSource,
      } = item;

      // 1. Idempotency Check
      if (idempotencyKey) {
        const existingExec = await prisma.automationExecution.findUnique({
          where: { idempotencyKey },
        }).catch(() => null);

        if (existingExec && existingExec.status === 'COMPLETED') {
          results.push({
            noteId,
            status: 'COMPLETED',
            isDuplicate: true,
            message: 'Idempotent duplicate item already synchronized.',
          });
          continue;
        }
      }

      // 2. Concurrency & Existence Check
      const existing = noteId
        ? await prisma.noteItem.findFirst({
            where: { id: noteId, userId: user.userId },
          })
        : null;

      if (existing) {
        // Concurrency conflict check
        if (expectedVersion !== undefined && expectedVersion !== null && expectedVersion < existing.version) {
          let serverContent: UniversalNoteSchema;
          try {
            serverContent = JSON.parse(existing.content);
          } catch {
            serverContent = { schemaVersion: 1, bodyHtml: '', plainText: '', drawings: [], audioRecordings: [], attachments: [], checklists: [] };
          }

          results.push({
            noteId: existing.id,
            status: 'CONFLICT',
            conflictType: 'CONCURRENT_EDIT',
            serverNote: {
              id: existing.id,
              version: existing.version,
              title: existing.title,
              content: serverContent,
              tags: JSON.parse(existing.tags || '[]'),
              lastEditedAt: existing.lastEditedAt.toISOString(),
            },
            message: `Conflict: Note "${existing.title}" is at version v${existing.version}, expected v${expectedVersion}.`,
          });
          continue;
        }

        // Handle deletion sync
        if (deletedAt) {
          await prisma.noteItem.update({
            where: { id: existing.id },
            data: { deletedAt: new Date(deletedAt) },
          });
          results.push({ noteId: existing.id, status: 'COMPLETED', action: 'DELETED' });
          continue;
        }

        // Apply update
        const newVersionNumber = existing.version + 1;
        const contentJson = content ? JSON.stringify(content) : existing.content;
        const textPlain = plainText || content?.plainText || existing.plainText;

        const updated = await prisma.noteItem.update({
          where: { id: existing.id },
          data: {
            title: title !== undefined ? (title.trim() || 'Untitled Note') : existing.title,
            content: contentJson,
            plainText: textPlain,
            folderId: folderId !== undefined ? folderId : existing.folderId,
            color: color || existing.color,
            type: type || existing.type,
            tags: tags ? JSON.stringify(tags) : existing.tags,
            isPinned: isPinned !== undefined ? Boolean(isPinned) : existing.isPinned,
            isFavorite: isFavorite !== undefined ? Boolean(isFavorite) : existing.isFavorite,
            isArchived: isArchived !== undefined ? Boolean(isArchived) : existing.isArchived,
            hasHandwriting: (content?.drawings && content.drawings.length > 0) || existing.hasHandwriting,
            hasAudio: (content?.audioRecordings && content.audioRecordings.length > 0) || existing.hasAudio,
            hasPdf: !!content?.pdfDocument?.fileId || existing.hasPdf,
            hasAttachments: (content?.attachments && content.attachments.length > 0) || existing.hasAttachments,
            version: newVersionNumber,
            lastEditedAt: new Date(),
          },
        });

        // Record auditable version snapshot
        await prisma.noteVersion.create({
          data: {
            noteId: updated.id,
            version: newVersionNumber,
            title: updated.title,
            content: updated.content,
            summary: item.snapshotSummary || 'Synchronized revision',
            changeSource: changeSource || 'OFFLINE_SYNC',
            authorId: user.userId,
          },
        });

        // Retention policy pruning (keep up to 50 versions)
        const versionCount = await prisma.noteVersion.count({ where: { noteId: updated.id } });
        if (versionCount > 50) {
          const oldVersions = await prisma.noteVersion.findMany({
            where: { noteId: updated.id, changeSource: 'AUTO_SAVE' },
            orderBy: { version: 'asc' },
            take: versionCount - 50,
          });
          if (oldVersions.length > 0) {
            await prisma.noteVersion.deleteMany({
              where: { id: { in: oldVersions.map((v) => v.id) } },
            });
          }
        }

        results.push({
          noteId: updated.id,
          status: 'COMPLETED',
          version: updated.version,
          lastEditedAt: updated.lastEditedAt.toISOString(),
        });
      } else {
        // Create brand new note created offline
        const contentJson = content ? JSON.stringify(content) : '{}';
        const textPlain = plainText || content?.plainText || '';

        const created = await prisma.noteItem.create({
          data: {
            id: noteId || undefined,
            userId: user.userId,
            title: title ? title.trim() : 'Untitled Note',
            content: contentJson,
            plainText: textPlain,
            folderId: folderId || null,
            color: color || 'default',
            type: type || 'RICH_TEXT',
            tags: tags ? JSON.stringify(tags) : '[]',
            isPinned: Boolean(isPinned),
            isFavorite: Boolean(isFavorite),
            isArchived: Boolean(isArchived),
            hasHandwriting: content?.drawings && content.drawings.length > 0,
            hasAudio: content?.audioRecordings && content.audioRecordings.length > 0,
            hasPdf: !!content?.pdfDocument?.fileId,
            hasAttachments: content?.attachments && content.attachments.length > 0,
            version: 1,
            lastEditedAt: new Date(),
          },
        });

        await prisma.noteVersion.create({
          data: {
            noteId: created.id,
            version: 1,
            title: created.title,
            content: created.content,
            summary: 'Initial revision created offline',
            changeSource: changeSource || 'OFFLINE_SYNC',
            authorId: user.userId,
          },
        });

        results.push({
          noteId: created.id,
          status: 'COMPLETED',
          version: 1,
          lastEditedAt: created.lastEditedAt.toISOString(),
        });
      }

      // Record idempotency execution token
      if (idempotencyKey) {
        const rule = (await prisma.automationRule.findFirst({ where: { userId: user.userId } }))
          || (await prisma.automationRule.findFirst())
          || (await prisma.automationRule.create({
            data: {
              userId: user.userId,
              name: 'Sync Execution Logger',
              trigger: 'SYNC_ACTION',
              conditions: '[]',
              actions: '[]',
            },
          }));

        await prisma.automationExecution.create({
          data: {
            userId: user.userId,
            ruleId: rule.id,
            status: 'COMPLETED',
            triggerEvent: 'NOTE_SYNC',
            idempotencyKey,
          },
        }).catch(() => null);
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/sync:', err);
    return NextResponse.json({ error: 'Failed to process note sync', details: err?.message }, { status: 500 });
  }
}
