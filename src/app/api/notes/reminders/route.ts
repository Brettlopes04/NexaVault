import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const noteId = searchParams.get('noteId');

    const whereClause: any = { userId: user.userId };
    if (noteId) whereClause.noteId = noteId;

    // Retrieve reminders
    const reminders = await prisma.noteReminder.findMany({
      where: whereClause,
      include: {
        note: {
          select: { id: true, title: true, color: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });

    // Check for any due reminders that need in-app notification triggering
    const now = new Date();
    for (const r of reminders) {
      const effectiveDue = r.snoozedUntil || r.dueAt;
      if (r.status === 'PENDING' && new Date(effectiveDue) <= now) {
        // Trigger notification
        await prisma.inAppNotification.create({
          data: {
            userId: user.userId,
            title: `Reminder: ${r.title}`,
            message: `Your reminder for note "${r.note?.title || 'Untitled Note'}" is due.`,
            type: 'INFO',
            link: `/notes?id=${r.noteId}`,
          },
        });

        // Update status and audit history
        let history: any[] = [];
        try {
          history = JSON.parse(r.history || '[]');
        } catch {}
        history.push({
          action: 'TRIGGERED',
          timestamp: new Date().toISOString(),
          details: 'Triggered in-app notification',
        });

        await prisma.noteReminder.update({
          where: { id: r.id },
          data: {
            status: 'TRIGGERED',
            history: JSON.stringify(history),
          },
        });
        r.status = 'TRIGGERED';
      }
    }

    return NextResponse.json({
      reminders: reminders.map((r) => ({
        id: r.id,
        userId: r.userId,
        noteId: r.noteId,
        noteTitle: r.note?.title,
        noteColor: r.note?.color,
        title: r.title,
        dueAt: r.dueAt.toISOString(),
        timeZone: r.timeZone,
        recurrence: r.recurrence,
        status: r.status,
        snoozedUntil: r.snoozedUntil ? r.snoozedUntil.toISOString() : null,
        history: (() => {
          try {
            return JSON.parse(r.history || '[]');
          } catch {
            return [];
          }
        })(),
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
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
    const { noteId, title, dueAt, timeZone = 'UTC', recurrence = 'NONE' } = body;

    if (!noteId) {
      return NextResponse.json({ error: 'noteId is required' }, { status: 400 });
    }
    if (!dueAt) {
      return NextResponse.json({ error: 'dueAt timestamp is required' }, { status: 400 });
    }

    // Verify note exists and belongs to user
    const note = await prisma.noteItem.findFirst({
      where: { id: noteId, userId: user.userId },
    });
    if (!note) {
      return NextResponse.json({ error: 'Note not found or unauthorized' }, { status: 404 });
    }

    const dueDate = new Date(dueAt);
    if (isNaN(dueDate.getTime())) {
      return NextResponse.json({ error: 'Invalid dueAt date format' }, { status: 400 });
    }

    const initialHistory = [
      {
        action: 'CREATED',
        timestamp: new Date().toISOString(),
        details: `Reminder set for ${dueDate.toISOString()} (${timeZone})`,
      },
    ];

    const reminder = await prisma.noteReminder.create({
      data: {
        userId: user.userId,
        noteId,
        title: title || `Reminder for ${note.title}`,
        dueAt: dueDate,
        timeZone,
        recurrence,
        status: 'PENDING',
        history: JSON.stringify(initialHistory),
      },
      include: {
        note: { select: { id: true, title: true } },
      },
    });

    return NextResponse.json(
      {
        success: true,
        reminder: {
          ...reminder,
          dueAt: reminder.dueAt.toISOString(),
          history: initialHistory,
          createdAt: reminder.createdAt.toISOString(),
          updatedAt: reminder.updatedAt.toISOString(),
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
    const { id, action, title, dueAt, timeZone, recurrence, snoozeMinutes } = body;

    if (!id) {
      return NextResponse.json({ error: 'Reminder id is required' }, { status: 400 });
    }

    const existing = await prisma.noteReminder.findFirst({
      where: { id, userId: user.userId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Reminder not found or unauthorized' }, { status: 404 });
    }

    let history: any[] = [];
    try {
      history = JSON.parse(existing.history || '[]');
    } catch {}

    const updatePayload: any = {};

    if (action === 'SNOOZE') {
      const minutes = snoozeMinutes || 15;
      const snoozedTime = new Date(Date.now() + minutes * 60 * 1000);
      updatePayload.snoozedUntil = snoozedTime;
      updatePayload.status = 'SNOOZED';
      history.push({
        action: 'SNOOZED',
        timestamp: new Date().toISOString(),
        details: `Snoozed for ${minutes} minutes until ${snoozedTime.toISOString()}`,
      });
    } else if (action === 'COMPLETE') {
      updatePayload.status = 'COMPLETED';
      history.push({
        action: 'COMPLETED',
        timestamp: new Date().toISOString(),
        details: 'Marked reminder as completed',
      });
    } else if (action === 'DISMISS') {
      updatePayload.status = 'DISMISSED';
      history.push({
        action: 'DISMISSED',
        timestamp: new Date().toISOString(),
        details: 'Dismissed reminder notification',
      });
    } else {
      // General update
      if (title !== undefined) updatePayload.title = title;
      if (dueAt !== undefined) updatePayload.dueAt = new Date(dueAt);
      if (timeZone !== undefined) updatePayload.timeZone = timeZone;
      if (recurrence !== undefined) updatePayload.recurrence = recurrence;
      history.push({
        action: 'UPDATED',
        timestamp: new Date().toISOString(),
        details: 'Updated reminder settings',
      });
    }

    updatePayload.history = JSON.stringify(history);

    const updated = await prisma.noteReminder.update({
      where: { id },
      data: updatePayload,
      include: {
        note: { select: { id: true, title: true } },
      },
    });

    return NextResponse.json({
      success: true,
      reminder: {
        ...updated,
        dueAt: updated.dueAt.toISOString(),
        snoozedUntil: updated.snoozedUntil ? updated.snoozedUntil.toISOString() : null,
        history,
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
      return NextResponse.json({ error: 'Reminder id query parameter is required' }, { status: 400 });
    }

    const existing = await prisma.noteReminder.findFirst({
      where: { id, userId: user.userId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Reminder not found or unauthorized' }, { status: 404 });
    }

    await prisma.noteReminder.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Reminder deleted' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
