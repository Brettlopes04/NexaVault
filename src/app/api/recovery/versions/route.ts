import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { VersionService } from '@/lib/recovery/versionService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json({ error: 'fileId is required' }, { status: 400 });
    }

    const versions = await VersionService.getFileVersions(fileId, user.userId);
    return NextResponse.json({ versions });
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
    const formData = await req.formData();
    const fileId = formData.get('fileId') as string | null;
    const file = formData.get('file') as File | null;
    const changeSummary = formData.get('changeSummary') as string | null;

    if (!fileId || !file) {
      return NextResponse.json({ error: 'fileId and file are required' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await VersionService.replaceFileVersion({
      fileId,
      userId: user.userId,
      buffer,
      filename: file.name,
      changeSummary: changeSummary || undefined,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
