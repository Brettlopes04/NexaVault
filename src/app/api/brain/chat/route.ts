import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { RagService } from '@/lib/ai/ragService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    // Fetch user's active or recent brain conversation
    const conversation = await prisma.brainConversation.findFirst({
      where: { userId: user.userId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!conversation) {
      return NextResponse.json({ conversation: null, messages: [] });
    }

    return NextResponse.json({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
      },
      messages: conversation.messages.map((m) => ({
        id: m.id,
        role: m.role.toLowerCase(),
        content: m.content,
        citations: m.citations ? JSON.parse(m.citations) : [],
        isReported: m.isReported,
        createdAt: m.createdAt,
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { question, conversationId, fileIds, folderId, fileType } = body;

    if (!question || typeof question !== 'string' || !question.trim()) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }

    // 1. Get or create conversation thread
    let currentConv = conversationId
      ? await prisma.brainConversation.findFirst({
          where: { id: conversationId, userId: user.userId },
          include: { messages: { orderBy: { createdAt: 'asc' } } },
        })
      : null;

    if (!currentConv) {
      currentConv = await prisma.brainConversation.create({
        data: {
          userId: user.userId,
          title: question.trim().slice(0, 45) + (question.trim().length > 45 ? '...' : ''),
        },
        include: { messages: true },
      });
    }

    // 2. Save User Message
    await prisma.brainMessage.create({
      data: {
        conversationId: currentConv.id,
        role: 'USER',
        content: question.trim(),
      },
    });

    // 3. Format history for RAG context
    const history = (currentConv.messages || []).map((m) => ({
      role: m.role.toLowerCase() as 'user' | 'assistant',
      content: m.content,
    }));

    // 4. Grounded Question Answering
    const ragResult = await RagService.answerQuestion(
      user.userId,
      question.trim(),
      {
        fileIds,
        folderId,
        fileType,
      },
      history
    );

    // 5. Save Assistant Message with Citations
    const assistantMessage = await prisma.brainMessage.create({
      data: {
        conversationId: currentConv.id,
        role: 'ASSISTANT',
        content: ragResult.answer,
        citations: JSON.stringify(ragResult.citations),
      },
    });

    // 6. Update conversation timestamp
    await prisma.brainConversation.update({
      where: { id: currentConv.id },
      data: { updatedAt: new Date() },
    });

    return NextResponse.json({
      conversationId: currentConv.id,
      message: {
        id: assistantMessage.id,
        role: 'assistant',
        content: ragResult.answer,
        citations: ragResult.citations,
        noEvidenceFound: ragResult.noEvidenceFound,
        suggestedQuestions: ragResult.suggestedQuestions,
        createdAt: assistantMessage.createdAt,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Brain chat error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await requireAuth();

    // Delete all brain conversations and messages for current user
    await prisma.brainConversation.deleteMany({
      where: { userId: user.userId },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
