import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { VersionService } from '@/lib/recovery/versionService';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ versionId: string }> }
) {
  try {
    const user = await requireAuth();
    const { versionId } = await params;
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const { buffer, mimeType, filename } = await VersionService.downloadFileVersion(
      fileId,
      user.userId,
      versionId
    );

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ versionId: string }> }
) {
  try {
    const user = await requireAuth();
    const { versionId } = await params;
    const body = await req.json().catch(() => ({}));
    const { fileId } = body;

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const result = await VersionService.restoreVersion(fileId, user.userId, versionId);
    return NextResponse.json(result);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ versionId: string }> }
) {
  try {
    const user = await requireAuth();
    const { versionId } = await params;
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const success = await VersionService.deleteVersion(fileId, user.userId, versionId);
    return NextResponse.json({ success });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
