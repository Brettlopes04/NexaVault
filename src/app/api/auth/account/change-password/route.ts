import { NextResponse } from 'next/server';
import { requireAuth, comparePassword, hashPassword, validatePasswordPolicy } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';
import { EmailService } from '@/lib/services/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const { currentPassword, newPassword } = await req.json();

    if (!newPassword) {
      return NextResponse.json({ error: 'New password is required.' }, { status: 400 });
    }

    const policy = validatePasswordPolicy(newPassword);
    if (!policy.valid) {
      return NextResponse.json({ error: policy.error }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // If user already has a password, verify current password
    if (user.passwordHash) {
      if (!currentPassword) {
        return NextResponse.json({ error: 'Current password is required.' }, { status: 400 });
      }

      const { match } = await comparePassword(currentPassword, user.passwordHash);
      if (!match) {
        return NextResponse.json({ error: 'Incorrect current password.' }, { status: 400 });
      }
    }

    const newHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    await SecurityAuditService.logSecurityEvent({
      userId: user.id,
      eventType: 'SECURITY_SETTING_CHANGED',
      details: user.passwordHash ? 'Changed account password' : 'Set initial account password',
      ipAddress: ip,
      userAgent,
    });

    await EmailService.sendPasswordChangedNotification(user.email, user.name || 'User', ip);

    return NextResponse.json({
      success: true,
      message: 'Account password successfully updated.',
      secureVaultNote: 'Your SecureVault zero-knowledge encrypted passwords and secrets remain protected by your separate client-side master password and recovery key.',
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Change password error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
