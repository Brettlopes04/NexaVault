/**
 * Cryptographic helpers and rate-limiting controls for NexaVault Secure Sharing
 */

import crypto from 'crypto';
import { comparePassword, hashPassword } from '@/lib/auth';

interface RateLimitRecord {
  attempts: number;
  blockedUntil: number;
}

const rateLimitCache = new Map<string, RateLimitRecord>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export class ShareSecurity {
  /**
   * Generate an unguessable 256-bit cryptographically secure token
   */
  static generateSecureToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Compute cryptographic SHA-256 hash of raw token for tamper-proof index lookup
   */
  static hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
  }

  /**
   * Hash link password with bcrypt salt
   */
  static async hashLinkPassword(password: string): Promise<string> {
    return await hashPassword(password);
  }

  /**
   * Verify link password against bcrypt hash
   */
  static async verifyLinkPassword(password: string, hash: string): Promise<boolean> {
    const res = await comparePassword(password, hash);
    return res.match;
  }

  /**
   * Rate-limiting key generator
   */
  private static getRateLimitKey(identifier: string, ip: string): string {
    return `${identifier}:${ip || 'anon'}`;
  }

  /**
   * Check if an IP/token is currently rate-limited
   */
  static checkRateLimit(identifier: string, ip: string): { allowed: boolean; retryAfterSeconds?: number } {
    const key = this.getRateLimitKey(identifier, ip);
    const record = rateLimitCache.get(key);

    if (!record) return { allowed: true };

    const now = Date.now();
    if (now < record.blockedUntil) {
      const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);
      return { allowed: false, retryAfterSeconds };
    }

    if (now >= record.blockedUntil && record.blockedUntil > 0) {
      rateLimitCache.delete(key);
    }

    return { allowed: true };
  }

  /**
   * Record a failed password attempt and trigger lockout if limit reached
   */
  static recordFailedAttempt(identifier: string, ip: string): { blocked: boolean; attemptsLeft: number } {
    const key = this.getRateLimitKey(identifier, ip);
    const now = Date.now();
    const record = rateLimitCache.get(key) || { attempts: 0, blockedUntil: 0 };

    record.attempts += 1;
    if (record.attempts >= MAX_FAILED_ATTEMPTS) {
      record.blockedUntil = now + LOCKOUT_DURATION_MS;
      rateLimitCache.set(key, record);
      return { blocked: true, attemptsLeft: 0 };
    }

    rateLimitCache.set(key, record);
    return { blocked: false, attemptsLeft: MAX_FAILED_ATTEMPTS - record.attempts };
  }

  /**
   * Reset rate limit upon successful authentication
   */
  static resetRateLimit(identifier: string, ip: string): void {
    const key = this.getRateLimitKey(identifier, ip);
    rateLimitCache.delete(key);
  }
}
