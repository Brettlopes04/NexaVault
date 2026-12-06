import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const searches = await prisma.noteSavedSearch.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      searches: searches.map((s) => ({
        id: s.id,
        name: s.name,
        query: s.query,
        filterJson: (() => {
          try {
            return JSON.parse(s.filterJson || '{}');
          } catch {
            return {};
          }
        })(),
        createdAt: s.createdAt.toISOString(),
      })),
      smartCollections: [
        { id: 'recent', name: 'Recently Edited', icon: 'Clock', query: '', filter: { days: 7 } },
        { id: 'audio_notes', name: 'Voice & Transcripts', icon: 'Volume2', query: '', filter: { hasAudio: true } },
        { id: 'pdf_annotated', name: 'PDF Documents', icon: 'FileText', query: '', filter: { hasPdf: true } },
        { id: 'checklists', name: 'Tasks & Checklists', icon: 'CheckSquare', query: '', filter: { hasChecklists: true } },
        { id: 'untagged', name: 'Untagged Notes', icon: 'Tag', query: '', filter: { untagged: true } },
        { id: 'favorites', name: 'Star Favorites', icon: 'Star', query: '', filter: { isFavorite: true } },
        { id: 'pinned', name: 'Pinned Notes', icon: 'Pin', query: '', filter: { isPinned: true } },
      ],
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { name, query, filterJson } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Search name is required' }, { status: 400 });
    }

    const created = await prisma.noteSavedSearch.create({
      data: {
        userId: user.userId,
        name: name.trim(),
        query: query ? query.trim() : '',
        filterJson: typeof filterJson === 'object' ? JSON.stringify(filterJson) : filterJson || '{}',
      },
    });

    return NextResponse.json(
      {
        success: true,
        search: {
          id: created.id,
          name: created.name,
          query: created.query,
          filterJson: JSON.parse(created.filterJson),
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Search id query parameter is required' }, { status: 400 });
    }

    const existing = await prisma.noteSavedSearch.findFirst({
      where: { id, userId: user.userId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Saved search not found or unauthorized' }, { status: 404 });
    }

    await prisma.noteSavedSearch.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Saved search deleted' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
