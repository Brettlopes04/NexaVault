import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { PhotoService } from '@/lib/services/photoService';

export async function GET() {
  try {
    const user = await requireAuth();
    const timeline = await PhotoService.getPhotoTimeline(user.userId);
    return NextResponse.json({ timeline });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
