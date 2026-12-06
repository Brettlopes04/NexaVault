import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SearchService } from '@/lib/services/searchService';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q') || undefined;
    const category = (searchParams.get('category') as any) || 'all';
    const isFavorite = searchParams.get('favorite') === 'true';

    const results = await SearchService.search(user.userId, {
      query,
      category,
      isFavorite,
    });

    return NextResponse.json(results);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
