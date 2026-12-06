import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json({ error: 'fileId query parameter is required' }, { status: 400 });
    }

    const comments = await SharingService.getFileComments(fileId, user.userId);
    return NextResponse.json({ comments });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { fileId, content } = body;

    if (!fileId || !content) {
      return NextResponse.json({ error: 'fileId and content are required' }, { status: 400 });
    }

    const comment = await SharingService.addFileComment(fileId, user.userId, content);
    return NextResponse.json({ success: true, comment });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get('commentId');

    if (!commentId) {
      return NextResponse.json({ error: 'commentId query parameter is required' }, { status: 400 });
    }

    await SharingService.deleteFileComment(commentId, user.userId);
    return NextResponse.json({ success: true, message: 'Comment deleted successfully' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 400 });
  }
}
