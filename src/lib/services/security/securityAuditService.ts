/**
 * Privacy-Conscious Security Audit Service
 * Enforces strict redaction of sensitive credentials, sanitizes IP addresses,
 * and maintains an append-only audit trail.
 */

import prisma from '@/lib/prisma';
import { SecurityAuditLogItem } from './types';

// Sensitive patterns to scrub from details
const SENSITIVE_PATTERNS = [
  /password\s*[:=]\s*['"]?[^\s'"]+/gi,
  /secret\s*[:=]\s*['"]?[^\s'"]+/gi,
  /key\s*[:=]\s*['"]?[^\s'"]+/gi,
  /token\s*[:=]\s*['"]?[^\s'"]+/gi,
  /bearer\s+[a-zA-Z0-9_\-\.]+/gi,
  /\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, // Credit card numbers
  /\b[A-Za-z0-9+/]{32,}={0,2}\b/g, // Base64 keys/tokens
];

export class SecurityAuditService {
  /**
   * Redact sensitive information from audit messages
   */
  static redactSensitiveData(message: string): string {
    if (!message) return '';
    let scrubbed = message;
    for (const pattern of SENSITIVE_PATTERNS) {
      scrubbed = scrubbed.replace(pattern, '[REDACTED_SECRET]');
    }
    return scrubbed;
  }

  /**
   * Privacy-conscious IP address masking
   */
  static sanitizeIp(ip: string | null | undefined): string {
    if (!ip) return '127.0.0.1';
    const clean = ip.trim();
    if (clean === '127.0.0.1' || clean === '::1' || clean === 'localhost') {
      return '127.0.0.1';
    }
    // IPv4: mask last octet
    if (clean.includes('.')) {
      const parts = clean.split('.');
      if (parts.length === 4) {
        return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
      }
    }
    // IPv6: mask host bits
    if (clean.includes(':')) {
      const parts = clean.split(':');
      return `${parts.slice(0, 3).join(':')}::xxxx`;
    }
    return 'Masked IP';
  }

  /**
   * Parse User-Agent into clean device identifier
   */
  static parseUserAgent(ua: string | null | undefined): { browser: string; os: string; deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown' } {
    if (!ua) {
      return { browser: 'Unknown Browser', os: 'Unknown OS', deviceType: 'unknown' };
    }

    let os = 'Unknown OS';
    if (/windows/i.test(ua)) os = 'Windows';
    else if (/macintosh|mac os x/i.test(ua)) os = 'macOS';
    else if (/linux/i.test(ua)) os = 'Linux';
    else if (/android/i.test(ua)) os = 'Android';
    else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';

    let browser = 'Unknown Browser';
    if (/edg/i.test(ua)) browser = 'Microsoft Edge';
    else if (/chrome|crios/i.test(ua)) browser = 'Google Chrome';
    else if (/firefox|fxios/i.test(ua)) browser = 'Mozilla Firefox';
    else if (/safari/i.test(ua)) browser = 'Apple Safari';
    else if (/curl/i.test(ua)) browser = 'CLI / cURL';
    else if (/powershell/i.test(ua)) browser = 'PowerShell Script';

    let deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown' = 'desktop';
    if (/tablet|ipad/i.test(ua)) deviceType = 'tablet';
    else if (/mobile|iphone|android.*mobile/i.test(ua)) deviceType = 'mobile';

    return { browser, os, deviceType };
  }

  /**
   * Log an immutable security event
   */
  static async logSecurityEvent(params: {
    userId: string;
    eventType: string;
    details?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    const { userId, eventType, details, ipAddress, userAgent } = params;

    const scrubbedDetails = details ? this.redactSensitiveData(details) : null;
    const sanitizedIp = this.sanitizeIp(ipAddress);
    const { browser, os } = this.parseUserAgent(userAgent);
    const cleanAgent = userAgent ? `${browser} on ${os}` : null;

    await prisma.securityAuditLog.create({
      data: {
        userId,
        eventType,
        details: scrubbedDetails,
        ipAddress: sanitizedIp,
        userAgent: cleanAgent,
      },
    });
  }

  /**
   * Fetch paginated audit history for user
   */
  static async getAuditLogs(
    userId: string,
    limit: number = 30,
    offset: number = 0,
    eventTypeFilter?: string
  ): Promise<{ logs: SecurityAuditLogItem[]; totalCount: number }> {
    const where: any = { userId };
    if (eventTypeFilter && eventTypeFilter !== 'ALL') {
      where.eventType = eventTypeFilter;
    }

    const [logs, totalCount] = await Promise.all([
      prisma.securityAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.securityAuditLog.count({ where }),
    ]);

    return {
      logs: logs.map((l) => ({
        id: l.id,
        eventType: l.eventType,
        details: l.details,
        ipAddress: l.ipAddress,
        userAgent: l.userAgent,
        createdAt: l.createdAt.toISOString(),
      })),
      totalCount,
    };
  }
}
