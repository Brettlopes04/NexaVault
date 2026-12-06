import { NextResponse } from 'next/server';
import fs from 'fs';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id, userId: user.userId },
    });
    if (!snapshot || !snapshot.storageKey || !fs.existsSync(snapshot.storageKey)) {
      return NextResponse.json({ error: 'Backup archive file not found' }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(snapshot.storageKey);
    const filename = `${snapshot.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.nexabackup`;

    return new Response(fileBuffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': fileBuffer.length.toString(),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Download failed' }, { status: 500 });
  }
}
