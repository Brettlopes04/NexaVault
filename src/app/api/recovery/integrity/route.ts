import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { IntegrityService } from '@/lib/recovery/integrityService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const report = await IntegrityService.getLatestReport(user.userId);
    return NextResponse.json({ report });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST() {
  try {
    const user = await requireAuth();
    const report = await IntegrityService.runIntegrityScan(user.userId);
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
