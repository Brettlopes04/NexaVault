import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { PortabilityService } from '@/lib/services/backup/portabilityService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);
    const type = url.searchParams.get('type') || 'documents';

    if (type === 'vault') {
      const data = await PortabilityService.exportEncryptedVault(user.userId);
      return NextResponse.json(data);
    }

    const data = await PortabilityService.exportStandardData(user.userId);
    return NextResponse.json(data);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Export failed' }, { status: 400 });
  }
}
