import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import {
  extractOdtOrRtfHtml,
  extractPptxPreview,
  extractSpreadsheetPreview,
  inspectBinaryMetadata,
} from '@/lib/preview/documentService';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'full'; // 'thumb' | 'preview' | 'full'
    const format = searchParams.get('format') || '';
    const linkToken = searchParams.get('token') || undefined;

    const user = await getCurrentUser();
    const auth = await SharingService.checkFilePermission(id, user?.userId || null, 'VIEW', linkToken);

    if (!auth.granted || !auth.file) {
      return NextResponse.json({ error: auth.reason || 'Forbidden' }, { status: 403 });
    }

    const file = auth.file;
    const storage = getStorageProvider();
    let targetKey = file.physicalObject.storageKey;
    let mimeType = file.mimeType;
    const ext = (file.extension || '').toLowerCase();

    if (type === 'thumb' && file.photoMetadata?.thumbnailKey) {
      targetKey = file.photoMetadata.thumbnailKey;
      mimeType = 'image/webp';
    } else if (type === 'preview' && file.photoMetadata?.previewKey) {
      targetKey = file.photoMetadata.previewKey;
      mimeType = 'image/webp';
    }

    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    if (format === 'docx-html') {
      const buffer = await storage.download(file.physicalObject.storageKey);
      if (ext === 'rtf' || ext === 'odt') {
        const html = await extractOdtOrRtfHtml(buffer, ext);
        return NextResponse.json({ html });
      }
      const mammoth = await import('mammoth');
      const result = await mammoth.convertToHtml({ buffer });
      return NextResponse.json({ html: result.value || '<p>Empty document</p>' });
    }

    if (format === 'spreadsheet') {
      const buffer = await storage.download(file.physicalObject.storageKey);
      return NextResponse.json(extractSpreadsheetPreview(buffer));
    }

    if (format === 'pptx') {
      const buffer = await storage.download(file.physicalObject.storageKey);
      return NextResponse.json(await extractPptxPreview(buffer));
    }

    if (format === 'metadata') {
      const head = await storage.readRange(file.physicalObject.storageKey, 0, 4095);
      return NextResponse.json(inspectBinaryMetadata(head, ext));
    }

    if (providerName === 'local') {
      const buffer = await storage.download(targetKey);
      const lowerMime = (mimeType || '').toLowerCase();
      // Prevent stored XSS from untrusted HTML or SVG uploads when viewed directly
      const safeMime =
        lowerMime.includes('html') || lowerMime.includes('svg')
          ? 'text/plain; charset=utf-8'
          : mimeType || 'application/octet-stream';

      const isPdf = lowerMime === 'application/pdf';
      const headers: Record<string, string> = {
        'Content-Type': safeMime,
        'Content-Disposition': `inline; filename="${encodeURIComponent(file.name)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      };
      if (!isPdf) {
        headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
      }

      return new NextResponse(new Uint8Array(buffer), { headers });
    } else {
      const signedUrl = await storage.getSignedUrl(targetKey, 'read', 3600);
      return NextResponse.redirect(signedUrl);
    }
  } catch (err: any) {
    console.error('Preview error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
