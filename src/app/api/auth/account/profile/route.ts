import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  try {
    const session = await requireAuth();
    const { name, image } = await req.json();

    const updated = await prisma.user.update({
      where: { id: session.userId },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(image !== undefined ? { image: image ? String(image) : null } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        role: true,
        emailVerified: true,
      },
    });

    await SecurityAuditService.logSecurityEvent({
      userId: session.userId,
      eventType: 'SECURITY_SETTING_CHANGED',
      details: 'Updated profile information',
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Update profile error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
