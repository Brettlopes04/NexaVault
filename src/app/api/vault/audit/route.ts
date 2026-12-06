import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const logs = await prisma.securityAuditLog.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return NextResponse.json({ logs });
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
    const { eventType, details } = body;

    if (!eventType || typeof eventType !== 'string') {
      return NextResponse.json({ error: 'Valid eventType is required' }, { status: 400 });
    }

    const log = await prisma.securityAuditLog.create({
      data: {
        userId: user.userId,
        eventType: eventType.slice(0, 50),
        details: details ? String(details).slice(0, 255) : null,
      },
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
