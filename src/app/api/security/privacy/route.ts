import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { PrivacyService } from '@/lib/services/security/privacyService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: { vaultProfile: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({
      settings: {
        sessionTimeoutDays: dbUser.sessionTimeoutDays,
        clipboardClearSeconds: dbUser.clipboardClearSeconds,
        autoLockMinutes: dbUser.vaultProfile?.autoLockMinutes ?? 15,
        allowAiProcessing: dbUser.allowAiProcessing,
        allowDocumentIndexing: dbUser.allowDocumentIndexing,
        allowTelemetry: dbUser.allowTelemetry,
      },
      retentionDisclosures: PrivacyService.getRetentionDisclosures(),
    });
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
    const body = await req.json();

    const updated = await PrivacyService.updateSettings(user.userId, body);
    return NextResponse.json({ success: true, settings: updated });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
