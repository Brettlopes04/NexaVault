import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { TrashService } from '@/lib/recovery/trashService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const config = await TrashService.getRetentionConfig(user.userId);
    return NextResponse.json(config);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { trashRetentionDays } = body;

    if (!trashRetentionDays || typeof trashRetentionDays !== 'number') {
      return NextResponse.json({ error: 'trashRetentionDays number is required' }, { status: 400 });
    }

    const updated = await TrashService.updateRetentionConfig(user.userId, trashRetentionDays);
    return NextResponse.json(updated);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
