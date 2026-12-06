import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { messageId, note } = body;

    if (!messageId) {
      return NextResponse.json({ error: 'messageId is required' }, { status: 400 });
    }

    // Verify message belongs to user's conversation
    const message = await prisma.brainMessage.findFirst({
      where: {
        id: messageId,
        conversation: { userId: user.userId },
      },
    });

    if (!message) {
      return NextResponse.json({ error: 'Message not found' }, { status: 404 });
    }

    await prisma.brainMessage.update({
      where: { id: messageId },
      data: {
        isReported: true,
        feedbackNote: note || 'Reported as incorrect or ungrounded',
      },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
