import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    // Verify user has access to this note
    const note = await prisma.noteItem.findFirst({
      where: {
        id,
        OR: [
          { userId: user.userId },
          { shares: { some: { recipientId: user.userId, status: 'ACCEPTED' } } },
        ],
      },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or access denied' }, { status: 404 });
    }

    const comments = await prisma.noteComment.findMany({
      where: { noteId: id },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({
      noteId: id,
      comments: comments.map((c) => ({
        id: c.id,
        content: c.content,
        resolved: c.resolved,
        author: c.user,
        isOwn: c.userId === user.userId,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in GET /api/notes/[id]/comments:', err);
    return NextResponse.json({ error: 'Failed to fetch comments', details: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();

    const content = body.content?.trim();
    if (!content) {
      return NextResponse.json({ error: 'Comment content cannot be empty' }, { status: 400 });
    }

    // Verify access
    const note = await prisma.noteItem.findFirst({
      where: {
        id,
        OR: [
          { userId: user.userId },
          { shares: { some: { recipientId: user.userId, status: 'ACCEPTED' } } },
        ],
      },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found or access denied' }, { status: 404 });
    }

    const comment = await prisma.noteComment.create({
      data: {
        noteId: id,
        userId: user.userId,
        content,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      comment: {
        id: comment.id,
        content: comment.content,
        resolved: comment.resolved,
        author: comment.user,
        isOwn: true,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: comment.updatedAt.toISOString(),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/comments:', err);
    return NextResponse.json({ error: 'Failed to post comment', details: err?.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const { commentId, resolved, content } = body;

    if (!commentId) {
      return NextResponse.json({ error: 'Missing commentId' }, { status: 400 });
    }

    const comment = await prisma.noteComment.findFirst({
      where: { id: commentId, noteId: id },
      include: { note: { select: { userId: true } } },
    });

    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    // Only comment author or note owner can update
    if (comment.userId !== user.userId && comment.note.userId !== user.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updateData: any = {};
    if (resolved !== undefined) updateData.resolved = Boolean(resolved);
    if (content !== undefined && comment.userId === user.userId) updateData.content = content.trim();

    const updated = await prisma.noteComment.update({
      where: { id: commentId },
      data: updateData,
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({
      success: true,
      comment: {
        id: updated.id,
        content: updated.content,
        resolved: updated.resolved,
        author: updated.user,
        isOwn: updated.userId === user.userId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in PUT /api/notes/[id]/comments:', err);
    return NextResponse.json({ error: 'Failed to update comment', details: err?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get('commentId');

    if (!commentId) {
      return NextResponse.json({ error: 'Missing commentId parameter' }, { status: 400 });
    }

    const comment = await prisma.noteComment.findFirst({
      where: { id: commentId, noteId: id },
      include: { note: { select: { userId: true } } },
    });

    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    if (comment.userId !== user.userId && comment.note.userId !== user.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.noteComment.delete({
      where: { id: commentId },
    });

    return NextResponse.json({ success: true, message: 'Comment deleted successfully' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in DELETE /api/notes/[id]/comments:', err);
    return NextResponse.json({ error: 'Failed to delete comment', details: err?.message }, { status: 500 });
  }
}
