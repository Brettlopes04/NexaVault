import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { HybridSearchService } from '@/lib/ai/hybridSearchService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);

    const query = searchParams.get('q') || '';
    const folderId = searchParams.get('folderId') || undefined;
    const fileType = searchParams.get('fileType') || undefined;
    const fileIdsParam = searchParams.get('fileIds');
    const fileIds = fileIdsParam ? fileIdsParam.split(',').filter(Boolean) : undefined;
    const limit = parseInt(searchParams.get('limit') || '10', 10);

    if (!query.trim()) {
      return NextResponse.json({ results: [] });
    }

    const results = await HybridSearchService.search(user.userId, query, {
      folderId,
      fileType,
      fileIds,
      limit,
    });

    return NextResponse.json({ results });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
