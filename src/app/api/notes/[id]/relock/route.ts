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

    const note = await prisma.noteItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    if (!note.isLocked && note.lockType === 'NONE') {
      return NextResponse.json({ message: 'Note is not a private or locked note.' }, { status: 200 });
    }

    const updated = await prisma.noteItem.update({
      where: { id },
      data: {
        isLocked: true,
        unlockedUntil: null,
        lockedAt: new Date(),
      },
    });

    await SecurityAuditService.logSecurityEvent({
      userId: user.userId,
      eventType: 'NOTE_RELOCKED',
      details: `Note "${note.title}" manually or automatically relocked`,
    });

    return NextResponse.json({
      success: true,
      message: 'Note relocked successfully',
      isLocked: true,
      lockType: updated.lockType,
      lockedAt: updated.lockedAt?.toISOString(),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error in POST /api/notes/[id]/relock:', err);
    return NextResponse.json({ error: 'Failed to relock note', details: err?.message }, { status: 500 });
  }
}
