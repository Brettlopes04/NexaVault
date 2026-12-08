import { NextResponse } from 'next/server';
import { createReadStream, existsSync } from 'fs';
import { Readable } from 'stream';
import path from 'path';
import { getCurrentUser } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { getLocalStorageBaseDir } from '@/lib/storage/LocalStorageProvider';
import { SharingService } from '@/lib/services/sharing/sharingService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);
    const linkToken = searchParams.get('token') || undefined;

    // Strict server-side permission verification
    const auth = await SharingService.checkFilePermission(id, user?.userId || null, 'DOWNLOAD', linkToken);

    if (!auth.granted || !auth.file) {
      return NextResponse.json({ error: auth.reason || 'Forbidden' }, { status: 403 });
    }

    const file = auth.file;
    const storage = getStorageProvider();
    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    if (providerName === 'local') {
      const baseDir = getLocalStorageBaseDir();
      const safeKey = path.normalize(file.physicalObject.storageKey).replace(/^(\.\.[/\\])+/, '');
      const filePath = path.resolve(/*turbopackIgnore: true*/ baseDir, safeKey);
      if (!filePath.startsWith(baseDir + path.sep) || !existsSync(/*turbopackIgnore: true*/ filePath)) {
        return NextResponse.json({ error: 'File not found in storage' }, { status: 404 });
      }
      const nodeStream = createReadStream(/*turbopackIgnore: true*/ filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
      return new NextResponse(webStream, {
        headers: {
          'Content-Type': file.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(file.name)}"`,
          'Content-Length': String(file.size),
        },
      });
    } else {
      // Return presigned S3/MinIO redirect URL
      const signedUrl = await storage.getSignedUrl(file.physicalObject.storageKey, 'read', 3600);
      return NextResponse.redirect(signedUrl);
    }
  } catch (err: any) {
    console.error('File download error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
