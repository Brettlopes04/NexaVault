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

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId }
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const restored = await prisma.noteItem.update({
      where: { id },
      data: {
        deletedAt: null,
        lastEditedAt: new Date(),
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Note restored from Trash',
      note: {
        ...restored,
        createdAt: restored.createdAt.toISOString(),
        updatedAt: restored.updatedAt.toISOString(),
        lastEditedAt: restored.lastEditedAt.toISOString(),
        deletedAt: null,
      }
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes/[id]/restore:', err);
    return NextResponse.json({ error: 'Failed to restore note', details: err?.message }, { status: 500 });
  }
}
