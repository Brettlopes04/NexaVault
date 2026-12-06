import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { TrashService } from '@/lib/recovery/trashService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const items = await TrashService.listTrashItems(user.userId);
    return NextResponse.json({ trash: items });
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
    const { action, trashRecordId, trashRecordIds, targetFolderId } = body;

    if (action === 'RESTORE_BATCH' && Array.isArray(trashRecordIds)) {
      const result = await TrashService.batchRestore(user.userId, trashRecordIds, targetFolderId);
      return NextResponse.json(result);
    }

    if (action === 'RESTORE' && trashRecordId) {
      const success = await TrashService.restoreTrashItem(user.userId, trashRecordId, targetFolderId);
      return NextResponse.json({ success });
    }

    return NextResponse.json({ error: 'Invalid restore action' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { action, trashRecordId } = body;

    if (action === 'EMPTY_TRASH') {
      const result = await TrashService.emptyTrash(user.userId);
      return NextResponse.json(result);
    }

    if (action === 'DELETE_PERMANENT' && trashRecordId) {
      const success = await TrashService.permanentDelete(user.userId, trashRecordId);
      return NextResponse.json({ success });
    }

    return NextResponse.json({ error: 'Invalid delete action' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
