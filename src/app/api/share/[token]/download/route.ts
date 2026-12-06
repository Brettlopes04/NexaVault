import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { ShareSecurity } from '@/lib/services/sharing/shareSecurity';
import { getStorageProvider } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const user = await getCurrentUser();
    const tokenHash = ShareSecurity.hashToken(token);

    const link = await prisma.shareLink.findFirst({
      where: {
        OR: [{ token }, { tokenHash }],
      },
      include: {
        file: { include: { physicalObject: true } },
      },
    });

    if (!link || !link.file) {
      return NextResponse.json({ error: 'File or share link not found' }, { status: 404 });
    }

    if (link.isRevoked) {
      return NextResponse.json({ error: 'Share link has been revoked' }, { status: 403 });
    }

    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      return NextResponse.json({ error: 'Share link has expired' }, { status: 403 });
    }

    if (link.maxUses !== null && link.accessCount >= link.maxUses) {
      return NextResponse.json({ error: 'Maximum access limit reached' }, { status: 403 });
    }

    if (!link.allowDownload) {
      return NextResponse.json(
        { error: 'Forbidden: Download permission is disabled for this link' },
        { status: 403 }
      );
    }

    // Extract client IP and user agent
    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    // Log download event
    await prisma.shareAccessLog.create({
      data: {
        shareLinkId: link.id,
        fileId: link.file.id,
        userId: user?.userId || null,
        action: 'DOWNLOAD',
        ipAddress: ip,
        userAgent,
      },
    });

    const storage = getStorageProvider();
    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    if (providerName === 'local') {
      const buffer = await storage.download(link.file.physicalObject.storageKey);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          'Content-Type': link.file.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(link.file.name)}"`,
          'Content-Length': String(link.file.size),
        },
      });
    } else {
      const signedUrl = await storage.getSignedUrl(link.file.physicalObject.storageKey, 'read', 3600);
      return NextResponse.redirect(signedUrl);
    }
  } catch (err: any) {
    console.error('Share download error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
