import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { GoogleAuthService } from '@/lib/services/googleAuthService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireAuth();

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        oauthAccounts: {
          select: {
            id: true,
            provider: true,
            email: true,
            displayName: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({
      providers: user.oauthAccounts.map((p) => ({
        id: p.id,
        provider: p.provider,
        email: p.email,
        displayName: p.displayName,
        connectedAt: p.createdAt,
      })),
      hasPassword: Boolean(user.passwordHash),
      emailVerified: user.emailVerified,
      googleConfigured: GoogleAuthService.isConfigured(),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
