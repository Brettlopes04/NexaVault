import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const stickies = await prisma.noteStickyItem.findMany({
      where: { userId: user.userId },
      orderBy: [
        { isPinned: 'desc' },
        { updatedAt: 'desc' },
      ],
    });

    return NextResponse.json({
      stickies: stickies.map((s) => ({
        id: s.id,
        userId: s.userId,
        text: s.text,
        color: s.color,
        posX: s.posX,
        posY: s.posY,
        width: s.width,
        height: s.height,
        isMinimized: s.isMinimized,
        isPinned: s.isPinned,
        linkedNoteId: s.linkedNoteId,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      disclaimer: 'In-App NexaVault Web Sticky Note (workspace canvas, non-OS widget)',
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { action, stickyId, text, color, posX, posY, width, height, isPinned } = body;

    // Convert sticky note to full note
    if (action === 'convert_to_note') {
      if (!stickyId) {
        return NextResponse.json({ error: 'stickyId is required to convert to note' }, { status: 400 });
      }

      const sticky = await prisma.noteStickyItem.findFirst({
        where: { id: stickyId, userId: user.userId },
      });

      if (!sticky) {
        return NextResponse.json({ error: 'Sticky note not found' }, { status: 404 });
      }

      // Generate a clean title from the first line or default
      const firstLine = sticky.text.split('\n')[0]?.trim();
      const noteTitle = firstLine ? (firstLine.length > 50 ? `${firstLine.substring(0, 47)}...` : firstLine) : 'Converted Sticky Note';

      // Map sticky color to nearest NoteColor theme
      let mappedColor = 'amber';
      if (sticky.color.includes('bbf7d0')) mappedColor = 'emerald';
      else if (sticky.color.includes('bae6fd')) mappedColor = 'blue';
      else if (sticky.color.includes('e9d5ff')) mappedColor = 'purple';
      else if (sticky.color.includes('fbcfe8')) mappedColor = 'rose';
      else if (sticky.color.includes('334155')) mappedColor = 'slate';

      const htmlContent = sticky.text
        .split('\n')
        .map((l) => `<p>${l || '<br/>'}</p>`)
        .join('');

      const newNote = await prisma.noteItem.create({
        data: {
          userId: user.userId,
          title: noteTitle,
          content: JSON.stringify({
            schemaVersion: 2,
            bodyHtml: `<h2>${noteTitle}</h2>${htmlContent}`,
            plainText: sticky.text,
            themeColor: mappedColor,
            drawings: [],
            audioRecordings: [],
            attachments: [],
            checklists: [],
          }),
          plainText: sticky.text,
          type: 'RICH_TEXT',
          color: mappedColor,
          isPinned: sticky.isPinned,
          tags: JSON.stringify(['sticky-converted']),
          version: 1,
        },
      });

      // Update sticky with reference to newly created note
      await prisma.noteStickyItem.update({
        where: { id: sticky.id },
        data: { linkedNoteId: newNote.id },
      });

      return NextResponse.json({
        success: true,
        message: 'Sticky note converted to full note',
        noteId: newNote.id,
        note: {
          ...newNote,
          content: JSON.parse(newNote.content),
          tags: JSON.parse(newNote.tags),
        },
      });
    }

    // Normal Sticky Note Creation
    const created = await prisma.noteStickyItem.create({
      data: {
        userId: user.userId,
        text: text || '',
        color: color || '#fef08a',
        posX: typeof posX === 'number' ? posX : 40,
        posY: typeof posY === 'number' ? posY : 40,
        width: typeof width === 'number' ? width : 220,
        height: typeof height === 'number' ? height : 220,
        isPinned: Boolean(isPinned),
      },
    });

    return NextResponse.json(
      {
        success: true,
        sticky: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { id, text, color, posX, posY, width, height, isMinimized, isPinned } = body;

    if (!id) {
      return NextResponse.json({ error: 'Sticky id is required' }, { status: 400 });
    }

    const existing = await prisma.noteStickyItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Sticky note not found' }, { status: 404 });
    }

    const updatePayload: any = {};
    if (text !== undefined) updatePayload.text = text;
    if (color !== undefined) updatePayload.color = color;
    if (posX !== undefined) updatePayload.posX = posX;
    if (posY !== undefined) updatePayload.posY = posY;
    if (width !== undefined) updatePayload.width = width;
    if (height !== undefined) updatePayload.height = height;
    if (isMinimized !== undefined) updatePayload.isMinimized = Boolean(isMinimized);
    if (isPinned !== undefined) updatePayload.isPinned = Boolean(isPinned);

    const updated = await prisma.noteStickyItem.update({
      where: { id },
      data: updatePayload,
    });

    return NextResponse.json({
      success: true,
      sticky: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Sticky id query parameter is required' }, { status: 400 });
    }

    const existing = await prisma.noteStickyItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Sticky note not found' }, { status: 404 });
    }

    await prisma.noteStickyItem.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Sticky note deleted' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
