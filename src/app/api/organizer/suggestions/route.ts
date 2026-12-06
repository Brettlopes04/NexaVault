import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SuggestionEngine } from '@/lib/organizer/suggestionEngine';
import { CleanupManager } from '@/lib/organizer/cleanupManager';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || undefined;

    const suggestions = await SuggestionEngine.getSuggestions(user.userId, status);
    return NextResponse.json({ suggestions });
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
    const { action, suggestionId } = body;

    if (action === 'generate') {
      const suggestions = await SuggestionEngine.generateSuggestions(user.userId);
      return NextResponse.json({ success: true, count: suggestions.length, suggestions });
    }

    if (action === 'apply' && suggestionId) {
      const success = await CleanupManager.applySuggestion(user.userId, suggestionId);
      return NextResponse.json({ success });
    }

    return NextResponse.json({ error: 'Invalid action or missing suggestionId' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const { suggestionId } = body;

    if (!suggestionId) {
      return NextResponse.json({ error: 'suggestionId is required' }, { status: 400 });
    }

    const success = await CleanupManager.dismissSuggestion(user.userId, suggestionId);
    return NextResponse.json({ success });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
