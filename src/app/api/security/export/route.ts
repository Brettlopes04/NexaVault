import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { PrivacyService } from '@/lib/services/security/privacyService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const exportData = await PrivacyService.exportUserData(user.userId);

    const json = JSON.stringify(exportData, null, 2);
    const filename = `nexavault-export-${new Date().toISOString().slice(0, 10)}.json`;

    return new Response(json, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST() {
  return GET();
}
