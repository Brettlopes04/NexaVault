import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SmartFolderService } from '@/lib/organizer/smartFolderService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const smartFolders = await SmartFolderService.listSmartFolders(user.userId);
    return NextResponse.json({ smartFolders });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { name, icon, color, rules, sortField, sortOrder } = body;

    if (!name || !rules || !Array.isArray(rules)) {
      return NextResponse.json({ error: 'Name and rules array are required' }, { status: 400 });
    }

    const created = await SmartFolderService.createSmartFolder(user.userId, {
      name,
      icon,
      color,
      rules,
      sortField,
      sortOrder,
    });

    return NextResponse.json({ success: true, smartFolder: created });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
