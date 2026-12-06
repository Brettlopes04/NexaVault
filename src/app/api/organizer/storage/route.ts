import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { StorageService } from '@/lib/organizer/storageService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const insights = await StorageService.getStorageInsights(user.userId);
    return NextResponse.json(insights);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
