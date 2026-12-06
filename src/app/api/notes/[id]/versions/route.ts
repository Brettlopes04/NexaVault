import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { UniversalNoteSchema } from '@/types/notes';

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

    // Verify ownership
    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
      select: { id: true, title: true, version: true }
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const versions = await prisma.noteVersion.findMany({
      where: { noteId: id },
      orderBy: { version: 'desc' }
    });

    const parsedVersions = versions.map((v) => {
      let parsedContent: UniversalNoteSchema;
      try {
        parsedContent = JSON.parse(v.content);
      } catch {
        parsedContent = {
          schemaVersion: 1,
          bodyHtml: v.content || '',
          plainText: '',
          drawings: [],
          audioRecordings: [],
          attachments: [],
          checklists: []
        };
      }

      return {
        id: v.id,
        noteId: v.noteId,
        version: v.version,
        title: v.title,
        content: parsedContent,
        summary: v.summary,
        changeSource: v.changeSource || 'AUTO_SAVE',
        authorId: v.authorId,
        createdAt: v.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      currentVersion: note.version,
      versions: parsedVersions,
    });
  } catch (err: any) {
    console.error('Error in GET /api/notes/[id]/versions:', err);
    return NextResponse.json({ error: 'Failed to fetch versions', details: err?.message }, { status: 500 });
  }
}

// Rollback / restore to a previous version
export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const { versionId } = body;

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId }
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const targetVersion = await prisma.noteVersion.findFirst({
      where: { id: versionId, noteId: id }
    });

    if (!targetVersion) {
      return NextResponse.json({ error: 'Version not found' }, { status: 404 });
    }

    let parsedContent: UniversalNoteSchema;
    try {
      parsedContent = JSON.parse(targetVersion.content);
    } catch {
      parsedContent = { schemaVersion: 1, bodyHtml: targetVersion.content || '', plainText: '', drawings: [], audioRecordings: [], attachments: [], checklists: [] };
    }

    const newVersionNumber = note.version + 1;

    // Apply restored content to NoteItem
    const updatedNote = await prisma.noteItem.update({
      where: { id },
      data: {
        title: targetVersion.title,
        content: targetVersion.content,
        plainText: parsedContent.plainText || '',
        hasHandwriting: parsedContent.drawings && parsedContent.drawings.length > 0,
        hasAudio: parsedContent.audioRecordings && parsedContent.audioRecordings.length > 0,
        hasPdf: !!parsedContent.pdfDocument?.fileId,
        hasAttachments: parsedContent.attachments && parsedContent.attachments.length > 0,
        version: newVersionNumber,
        lastEditedAt: new Date(),
      },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        }
      }
    });

    // Create a new version entry documenting the rollback
    await prisma.noteVersion.create({
      data: {
        noteId: id,
        version: newVersionNumber,
        title: updatedNote.title,
        content: updatedNote.content,
        summary: `Restored to Revision v${targetVersion.version}`,
        changeSource: 'VERSION_RESTORE',
        authorId: user.userId,
      }
    });

    return NextResponse.json({
      success: true,
      message: `Restored note to revision v${targetVersion.version}`,
      note: {
        ...updatedNote,
        content: parsedContent,
        tags: JSON.parse(updatedNote.tags || '[]'),
        createdAt: updatedNote.createdAt.toISOString(),
        updatedAt: updatedNote.updatedAt.toISOString(),
        lastEditedAt: updatedNote.lastEditedAt.toISOString(),
      }
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes/[id]/versions:', err);
    return NextResponse.json({ error: 'Failed to restore version', details: err?.message }, { status: 500 });
  }
}
