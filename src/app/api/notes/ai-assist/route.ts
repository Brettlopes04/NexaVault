import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { NoteAiService, NoteAiAction, NoteTone } from '@/lib/services/ai/noteAiService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const {
      text,
      action = 'summarize',
      tone = 'professional',
      targetLanguage = 'Spanish',
      noteTitle = 'Untitled Note',
      transcriptText,
      noteId,
      isLocked,
    } = body;

    // Privacy boundary protection: Private / locked notes cannot be sent to AI processing
    if (isLocked) {
      return NextResponse.json({
        error: 'Privacy Boundary Blocked: AI processing is disabled for locked private notes to prevent confidential data exposure.',
      }, { status: 403 });
    }

    if (noteId) {
      const dbNote = await prisma.noteItem.findFirst({
        where: { id: noteId, userId: user.userId },
        select: { isLocked: true },
      });
      if (dbNote?.isLocked) {
        return NextResponse.json({
          error: 'Privacy Boundary Blocked: AI processing is disabled for locked private notes to prevent confidential data exposure.',
        }, { status: 403 });
      }
    }

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return NextResponse.json({ error: 'Text content is required for AI transformation.' }, { status: 400 });
    }

    const result = await NoteAiService.processAiAction({
      text,
      action: action as NoteAiAction,
      tone: tone as NoteTone,
      targetLanguage,
      noteTitle,
      transcriptText,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (err.message?.includes('Privacy Boundary Blocked')) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error('AI Note Assist error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
