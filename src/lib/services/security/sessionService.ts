/**
 * NexaVault Session and Device Management Service
 * Server-side session tracking, device classification, revocation, and reauthentication controls.
 */

import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { SecurityAuditService } from './securityAuditService';
import { SessionDetail } from './types';

export class SessionService {
  /**
   * Create a new database session upon login
   */
  static async createSession(
    userId: string,
    userAgent?: string,
    ipAddress?: string,
    sessionDays: number = 7
  ): Promise<{ sessionId: string; sessionToken: string }> {
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const { browser, os, deviceType } = SecurityAuditService.parseUserAgent(userAgent);
    const sanitizedIp = SecurityAuditService.sanitizeIp(ipAddress);
    const expiresAt = new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000);

    const session = await prisma.userSession.create({
      data: {
        userId,
        sessionToken,
        deviceType,
        browser,
        os,
        ipAddress: sanitizedIp,
        expiresAt,
      },
    });

    // Log sign-in event
    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'SIGN_IN',
      details: `Signed in via ${browser} on ${os}`,
      ipAddress,
      userAgent,
    });

    return {
      sessionId: session.id,
      sessionToken: session.sessionToken,
    };
  }

  /**
   * Validate that a session is active and not revoked
   */
  static async validateSession(sessionId: string): Promise<{ valid: boolean; session?: any }> {
    if (!sessionId) return { valid: false };

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) return { valid: false };
    if (session.isRevoked) return { valid: false };
    if (session.expiresAt && session.expiresAt < new Date()) return { valid: false };

    // Update lastActiveAt if more than 2 minutes have elapsed
    const now = Date.now();
    if (now - new Date(session.lastActiveAt).getTime() > 2 * 60 * 1000) {
      await prisma.userSession.update({
        where: { id: sessionId },
        data: { lastActiveAt: new Date() },
      });
    }

    return { valid: true, session };
  }

  /**
   * Get all active (unrevoked & unexpired) sessions for user
   */
  static async getActiveSessions(userId: string, currentSessionId?: string): Promise<SessionDetail[]> {
    const now = new Date();

    const sessions = await prisma.userSession.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: { gt: now },
      },
      orderBy: { lastActiveAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      deviceType: s.deviceType as any,
      browser: s.browser || 'Browser',
      os: s.os || 'OS',
      ipAddress: s.ipAddress || '127.0.0.1',
      lastActiveAt: s.lastActiveAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      isCurrent: s.id === currentSessionId,
      isRevoked: s.isRevoked,
    }));
  }

  /**
   * Revoke a single session
   */
  static async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const session = await prisma.userSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) throw new Error('Session not found or access denied');

    await prisma.userSession.update({
      where: { id: sessionId },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
      },
    });

    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'SESSION_REVOKED',
      details: `Revoked session on ${session.browser || 'Unknown browser'} (${session.os || 'Unknown OS'})`,
    });

    return true;
  }

  /**
   * Revoke all other sessions except current
   */
  static async revokeOtherSessions(userId: string, currentSessionId: string): Promise<number> {
    const result = await prisma.userSession.updateMany({
      where: {
        userId,
        id: { not: currentSessionId },
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
      },
    });

    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'SESSIONS_REVOKED_OTHERS',
      details: `Revoked ${result.count} other active session(s)`,
    });

    return result.count;
  }

  /**
   * Revoke all sessions for user
   */
  static async revokeAllUserSessions(userId: string): Promise<number> {
    const result = await prisma.userSession.updateMany({
      where: {
        userId,
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
      },
    });

    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'SESSIONS_REVOKED_ALL',
      details: `Revoked all active session(s) (${result.count})`,
    });

    return result.count;
  }
}
