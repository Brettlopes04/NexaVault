import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  verifyPasswordResetToken,
  consumePasswordResetToken,
  validatePasswordPolicy,
  hashPassword,
} from '@/lib/auth';
import { SessionService } from '@/lib/services/security/sessionService';
import { EmailService } from '@/lib/services/emailService';
import { SecurityAuditService } from '@/lib/services/security/securityAuditService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { token, newPassword } = await req.json();

    if (!token || !newPassword) {
      return NextResponse.json({ error: 'Reset token and new password are required.' }, { status: 400 });
    }

    // 1. Validate Password Policy
    const policy = validatePasswordPolicy(newPassword);
    if (!policy.valid) {
      return NextResponse.json({ error: policy.error }, { status: 400 });
    }

    // 2. Verify Reset Token
    const verification = await verifyPasswordResetToken(token);
    if (!verification.success || !verification.userId) {
      return NextResponse.json({ error: verification.error || 'Invalid or expired reset token.' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: verification.userId },
    });

    if (!user) {
      return NextResponse.json({ error: 'User account not found.' }, { status: 404 });
    }

    // 3. Hash New Password with Argon2id
    const newHash = await hashPassword(newPassword);

    // 4. Update Password & Consume Token
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    await consumePasswordResetToken(token);

    // 5. Revoke all active sessions for security
    await SessionService.revokeAllUserSessions(user.id);

    // 6. Security Audit Log
    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || '';

    await SecurityAuditService.logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET',
      details: 'Password was successfully reset via email token',
      ipAddress: ip,
      userAgent,
    });

    // 7. Security Email Notification
    await EmailService.sendPasswordChangedNotification(user.email, user.name || 'User', ip);

    return NextResponse.json({
      success: true,
      message: 'Your password has been successfully reset. You can now sign in with your new credentials.',
      secureVaultNote: 'Note: Your SecureVault zero-knowledge encrypted items remain protected by your separate client-side master password and recovery key.',
    });
  } catch (err: any) {
    console.error('Reset password error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
