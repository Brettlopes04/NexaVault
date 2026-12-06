import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;

    const original = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId }
    });

    if (!original) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const duplicate = await prisma.noteItem.create({
      data: {
        userId: user.userId,
        folderId: original.folderId,
        title: `${original.title} (Copy)`,
        content: original.content,
        plainText: original.plainText,
        type: original.type,
        color: original.color,
        isPinned: false,
        isFavorite: original.isFavorite,
        isArchived: false,
        tags: original.tags,
        hasHandwriting: original.hasHandwriting,
        hasAudio: original.hasAudio,
        hasPdf: original.hasPdf,
        hasAttachments: original.hasAttachments,
        attachments: original.attachments,
        audioRecordings: original.audioRecordings,
        canvasDrawings: original.canvasDrawings,
        pdfAnnotations: original.pdfAnnotations,
        version: 1,
        lastEditedAt: new Date(),
      },
      include: {
        folder: {
          select: { id: true, name: true, color: true, icon: true, isNotebook: true }
        }
      }
    });

    await prisma.noteVersion.create({
      data: {
        noteId: duplicate.id,
        version: 1,
        title: duplicate.title,
        content: duplicate.content,
        summary: `Duplicated from "${original.title}"`,
      }
    });

    let parsedContent;
    try {
      parsedContent = JSON.parse(duplicate.content);
    } catch {
      parsedContent = { schemaVersion: 1, bodyHtml: '', plainText: '', drawings: [], audioRecordings: [], attachments: [], checklists: [] };
    }

    return NextResponse.json({
      note: {
        ...duplicate,
        content: parsedContent,
        tags: JSON.parse(duplicate.tags || '[]'),
        createdAt: duplicate.createdAt.toISOString(),
        updatedAt: duplicate.updatedAt.toISOString(),
        lastEditedAt: duplicate.lastEditedAt.toISOString(),
      }
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes/[id]/duplicate:', err);
    return NextResponse.json({ error: 'Failed to duplicate note', details: err?.message }, { status: 500 });
  }
}
