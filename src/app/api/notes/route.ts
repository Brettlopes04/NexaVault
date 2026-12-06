import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { UniversalNoteSchema, NoteTemplateId, NoteColor, NoteContentType } from '@/types/notes';

function getDefaultNoteContent(templateId?: NoteTemplateId, color?: NoteColor): UniversalNoteSchema {
  let initialHtml = '<p></p>';
  let checklists: Array<{ id: string; text: string; completed: boolean }> = [];

  if (templateId === 'meeting') {
    initialHtml = `
      <h2>Meeting Notes</h2>
      <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
      <p><strong>Attendees:</strong> </p>
      <hr/>
      <h3>Agenda</h3>
      <ul><li>Discussion point 1</li><li>Discussion point 2</li></ul>
      <h3>Action Items</h3>
    `;
    checklists = [
      { id: 'item_1', text: 'Follow up on discussion topics', completed: false },
      { id: 'item_2', text: 'Distribute summary notes', completed: false }
    ];
  } else if (templateId === 'checklist') {
    initialHtml = `<h2>Task Checklist</h2><p>Daily priorities and goals:</p>`;
    checklists = [
      { id: 'chk_1', text: 'Review project priorities', completed: false },
      { id: 'chk_2', text: 'Respond to urgent communications', completed: false },
      { id: 'chk_3', text: 'Complete daily review', completed: false }
    ];
  } else if (templateId === 'cornell') {
    initialHtml = `
      <h2>Cornell Study Notes</h2>
      <p><strong>Topic / Subject:</strong> </p>
      <hr/>
      <h3>Notes & Key Concepts</h3>
      <p>Record notes and main thoughts here...</p>
      <hr/>
      <h3>Summary</h3>
      <p>Brief 2-3 sentence overview of findings:</p>
    `;
  }

  return {
    schemaVersion: 1,
    bodyHtml: initialHtml,
    plainText: '',
    templateId: templateId || 'blank',
    themeColor: color || 'default',
    drawings: [],
    audioRecordings: [],
    attachments: [],
    checklists,
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('filter') || 'all';
    const folderId = searchParams.get('folderId');
    const search = searchParams.get('search')?.trim().toLowerCase();
    const tag = searchParams.get('tag');
    const color = searchParams.get('color');
    const type = searchParams.get('type');
    const sort = searchParams.get('sort') || 'lastEdited';
    const order = (searchParams.get('order') || 'desc') as 'asc' | 'desc';

    // Base query conditions
    let where: any = {
      userId: user.userId,
    };

    // Filter by tab / category
    if (filter === 'shared') {
      where = {
        deletedAt: null,
        shares: {
          some: {
            recipientId: user.userId,
            status: 'ACCEPTED',
          },
        },
      };
    } else if (filter === 'reminders') {
      where = {
        userId: user.userId,
        deletedAt: null,
        reminders: {
          some: {
            status: { in: ['PENDING', 'TRIGGERED', 'SNOOZED'] },
          },
        },
      };
    } else if (filter === 'trash') {
      where.deletedAt = { not: null };
    } else {
      where.deletedAt = null;

      if (filter === 'archive') {
        where.isArchived = true;
      } else {
        where.isArchived = false;

        if (filter === 'pinned') where.isPinned = true;
        if (filter === 'favorites') where.isFavorite = true;
        if (filter === 'handwriting') where.hasHandwriting = true;
        if (filter === 'audio') where.hasAudio = true;
        if (filter === 'pdf') where.hasPdf = true;
      }
    }

    // Specific Folder / Notebook
    if (folderId && folderId !== 'null' && folderId !== 'root') {
      where.folderId = folderId;
    } else if (folderId === 'root') {
      where.folderId = null;
    }

    // Color filter
    if (color && color !== 'all') {
      where.color = color;
    }

    // Content Type filter
    if (type && type !== 'all') {
      where.type = type;
    }

    // Search query across title, plainText, and tags
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { plainText: { contains: search } },
        { tags: { contains: search } },
      ];
    }

    // Tag filter
    if (tag) {
      where.tags = { contains: tag };
    }

    // Ordering
    let orderBy: any = { lastEditedAt: 'desc' };
    if (sort === 'created') orderBy = { createdAt: order };
    else if (sort === 'title') orderBy = { title: order };
    else orderBy = { lastEditedAt: order };

    // Notes listing
    const notes = await prisma.noteItem.findMany({
      where,
      orderBy: [
        { isPinned: 'desc' },
        orderBy
      ],
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        }
      }
    });

    const parsedNotes = notes.map((n) => {
      let isEffectivelyLocked = n.isLocked;
      if (n.isLocked && n.lockType === 'COSMETIC' && n.unlockedUntil && new Date(n.unlockedUntil) > new Date()) {
        isEffectivelyLocked = false;
      }

      let parsedContent: UniversalNoteSchema;
      let displayPlainText = n.plainText || '';

      if (isEffectivelyLocked) {
        displayPlainText = n.lockType === 'ENCRYPTED' 
          ? '🔒 Protected Note (Zero-Knowledge Encrypted)' 
          : '🔒 Protected Note (Cosmetic Lock)';
        parsedContent = {
          schemaVersion: 1,
          bodyHtml: `<p>🔒 <em>${displayPlainText}</em></p>`,
          plainText: displayPlainText,
          drawings: [],
          audioRecordings: [],
          attachments: [],
          checklists: []
        };
      } else {
        try {
          parsedContent = JSON.parse(n.content);
        } catch {
          parsedContent = {
            schemaVersion: 1,
            bodyHtml: n.content || '',
            plainText: n.plainText || '',
            drawings: [],
            audioRecordings: [],
            attachments: [],
            checklists: []
          };
        }
      }

      let parsedTags: string[] = [];
      try {
        parsedTags = JSON.parse(n.tags);
      } catch {
        parsedTags = [];
      }

      return {
        ...n,
        isLocked: isEffectivelyLocked,
        content: parsedContent,
        plainText: displayPlainText,
        tags: parsedTags,
        createdAt: n.createdAt.toISOString(),
        updatedAt: n.updatedAt.toISOString(),
        lastEditedAt: n.lastEditedAt.toISOString(),
        deletedAt: n.deletedAt ? n.deletedAt.toISOString() : null,
        lockedAt: n.lockedAt ? n.lockedAt.toISOString() : null,
        unlockedUntil: n.unlockedUntil ? n.unlockedUntil.toISOString() : null,
      };
    });

    // Counts for sidebar badges
    const [allCount, pinnedCount, favCount, archiveCount, trashCount, handwritingCount, audioCount, pdfCount, sharedCount, remindersCount] =
      await Promise.all([
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false, isPinned: true } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false, isFavorite: true } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: true } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: { not: null } } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false, hasHandwriting: true } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false, hasAudio: true } }),
        prisma.noteItem.count({ where: { userId: user.userId, deletedAt: null, isArchived: false, hasPdf: true } }),
        prisma.noteItem.count({ where: { deletedAt: null, shares: { some: { recipientId: user.userId, status: 'ACCEPTED' } } } }),
        prisma.noteReminder.count({ where: { userId: user.userId, status: { in: ['PENDING', 'TRIGGERED', 'SNOOZED'] } } }),
      ]);

    return NextResponse.json({
      notes: parsedNotes,
      counts: {
        all: allCount,
        pinned: pinnedCount,
        favorites: favCount,
        archive: archiveCount,
        trash: trashCount,
        handwriting: handwritingCount,
        audio: audioCount,
        pdf: pdfCount,
        shared: sharedCount,
        reminders: remindersCount,
      }
    });
  } catch (err: any) {
    console.error('Error in GET /api/notes:', err);
    return NextResponse.json({ error: 'Failed to fetch notes', details: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      title = 'Untitled Note',
      folderId,
      type = 'RICH_TEXT',
      color = 'default',
      templateId = 'blank',
      content,
      tags = [],
      isPinned = false,
      isFavorite = false,
      isLocked = false,
      lockType = 'NONE',
      encryptedData = null,
      encryptionIv = null,
    } = body;

    const finalContent: UniversalNoteSchema = content || getDefaultNoteContent(templateId, color);
    let plainText = finalContent.plainText || '';
    let storedContentStr = JSON.stringify(finalContent);

    if (isLocked && lockType === 'ENCRYPTED' && encryptedData && encryptionIv) {
      plainText = '🔒 Protected Private Note (Zero-Knowledge Encrypted)';
      storedContentStr = JSON.stringify({
        schemaVersion: 1,
        bodyHtml: '<p>🔒 <em>Protected Private Note (Zero-Knowledge Encrypted)</em></p>',
        plainText,
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      });
    }

    const hasHandwriting = (finalContent.drawings && finalContent.drawings.length > 0) || type === 'HANDWRITING';
    const hasAudio = (finalContent.audioRecordings && finalContent.audioRecordings.length > 0) || type === 'AUDIO';
    const hasPdf = !!finalContent.pdfDocument?.fileId || type === 'PDF_ANNOTATION';
    const hasAttachments = (finalContent.attachments && finalContent.attachments.length > 0);

    const note = await prisma.noteItem.create({
      data: {
        userId: user.userId,
        folderId: folderId || null,
        title: title.trim() || 'Untitled Note',
        content: storedContentStr,
        plainText,
        type: (type as NoteContentType) || 'RICH_TEXT',
        color: (color as NoteColor) || 'default',
        isPinned: Boolean(isPinned),
        isFavorite: Boolean(isFavorite),
        isArchived: false,
        isLocked: Boolean(isLocked),
        lockType: isLocked ? lockType : 'NONE',
        encryptedData,
        encryptionIv,
        lockedAt: isLocked ? new Date() : null,
        tags: JSON.stringify(Array.isArray(tags) ? tags : []),
        hasHandwriting,
        hasAudio,
        hasPdf,
        hasAttachments,
        version: 1,
        lastEditedAt: new Date(),
      },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        }
      }
    });

    // Record initial Version 1 snapshot
    await prisma.noteVersion.create({
      data: {
        noteId: note.id,
        version: 1,
        title: note.title,
        content: note.content,
        isLocked: note.isLocked,
        lockType: note.lockType,
        encryptedData: note.encryptedData,
        encryptionIv: note.encryptionIv,
        summary: note.isLocked ? `Initial note creation (${note.lockType} Protected)` : 'Initial note creation',
      }
    });

    return NextResponse.json({
      note: {
        ...note,
        content: finalContent,
        tags: Array.isArray(tags) ? tags : [],
        createdAt: note.createdAt.toISOString(),
        updatedAt: note.updatedAt.toISOString(),
        lastEditedAt: note.lastEditedAt.toISOString(),
      }
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes:', err);
    return NextResponse.json({ error: 'Failed to create note', details: err?.message }, { status: 500 });
  }
}
