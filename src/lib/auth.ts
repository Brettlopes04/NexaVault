import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import argon2 from 'argon2';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import prisma from './prisma';

const DEFAULT_DEV_JWT = 'nexavault-super-secret-jwt-key-change-this-in-production-32-chars';
if (
  process.env.NODE_ENV === 'production' &&
  (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEFAULT_DEV_JWT)
) {
  console.warn('[SECURITY WARNING] JWT_SECRET is using the default development fallback. Set a unique 64-char JWT_SECRET before public deployment.');
}

const JWT_SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || DEFAULT_DEV_JWT
);

export interface UserSessionPayload {
  userId: string;
  email: string;
  name?: string | null;
  role: string;
  sessionId?: string;
  image?: string | null;
  emailVerified?: boolean;
}

/**
 * Validates password policy compliance:
 * - Minimum 12 characters
 * - Allows long passphrases (up to 256 characters)
 * - Allows password managers and clipboard paste
 * - Prevents trivial or blank passwords
 */
export function validatePasswordPolicy(password: string): { valid: boolean; error?: string } {
  if (!password || typeof password !== 'string') {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 12) {
    return { valid: false, error: 'Password must be at least 12 characters long.' };
  }
  if (password.length > 256) {
    return { valid: false, error: 'Password cannot exceed 256 characters.' };
  }
  if (/^(.)\1+$/.test(password)) {
    return { valid: false, error: 'Password cannot be a single repeating character.' };
  }
  return { valid: true };
}

/**
 * Hash password using calibrated Argon2id parameters
 */
export async function hashPassword(password: string): Promise<string> {
  return await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MB
    timeCost: 3,       // 3 iterations
    parallelism: 4,    // 4 threads
  });
}

/**
 * Compare password against stored hash.
 * Supports Argon2id natively, and gracefully verifies legacy bcrypt hashes.
 */
export async function comparePassword(password: string, hash: string): Promise<{ match: boolean; needsRehash: boolean }> {
  if (!hash) return { match: false, needsRehash: false };

  // If Argon2 hash
  if (hash.startsWith('$argon2')) {
    try {
      const match = await argon2.verify(hash, password);
      return { match, needsRehash: false };
    } catch {
      return { match: false, needsRehash: false };
    }
  }

  // If legacy bcrypt hash ($2a$, $2b$, $2y$)
  if (hash.startsWith('$2')) {
    try {
      const match = await bcrypt.compare(password, hash);
      return { match, needsRehash: match }; // If match, needsRehash to upgrade to Argon2id
    } catch {
      return { match: false, needsRehash: false };
    }
  }

  return { match: false, needsRehash: false };
}

/**
 * SHA-256 hash helper for one-time tokens stored in database
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generate cryptographically secure random token (default 32 bytes -> 64 hex chars)
 */
export function generateSecureToken(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Create Email Verification Token in database (valid for 24 hours)
 */
export async function createEmailVerificationToken(userId: string): Promise<string> {
  // Invalidate any previous pending tokens for this user
  await prisma.emailVerificationToken.deleteMany({ where: { userId } });

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

/**
 * Verify Email Verification Token
 */
export async function verifyEmailVerificationToken(rawToken: string): Promise<{ success: boolean; userId?: string; error?: string }> {
  const tokenHash = hashToken(rawToken);

  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record) {
    return { success: false, error: 'Invalid or already used verification token.' };
  }

  if (record.expiresAt < new Date()) {
    await prisma.emailVerificationToken.delete({ where: { id: record.id } });
    return { success: false, error: 'Verification token has expired. Please request a new one.' };
  }

  // Mark user verified and delete used token
  await prisma.user.update({
    where: { id: record.userId },
    data: { emailVerified: true, status: 'ACTIVE' },
  });

  await prisma.emailVerificationToken.delete({ where: { id: record.id } });

  return { success: true, userId: record.userId };
}

/**
 * Create Password Reset Token in database (valid for 1 hour, single-use)
 */
export async function createPasswordResetToken(userId: string): Promise<string> {
  // Invalidate any previous un-used reset tokens
  await prisma.passwordResetToken.deleteMany({ where: { userId } });

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

/**
 * Verify Password Reset Token
 */
export async function verifyPasswordResetToken(rawToken: string): Promise<{ success: boolean; userId?: string; error?: string }> {
  const tokenHash = hashToken(rawToken);

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.usedAt) {
    return { success: false, error: 'Invalid or already used reset token.' };
  }

  if (record.expiresAt < new Date()) {
    await prisma.passwordResetToken.delete({ where: { id: record.id } });
    return { success: false, error: 'Password reset link has expired. Please request a new one.' };
  }

  return { success: true, userId: record.userId };
}

/**
 * Mark Password Reset Token used
 */
export async function consumePasswordResetToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await prisma.passwordResetToken.updateMany({
    where: { tokenHash },
    data: { usedAt: new Date() },
  });
}

/**
 * Sign JWT session token
 */
export async function createSessionToken(payload: UserSessionPayload, expiresInDays: number = 7): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${expiresInDays}d`)
    .sign(JWT_SECRET_KEY);
}

/**
 * Verify JWT session token and check database session validity
 */
export async function verifySessionToken(token: string): Promise<UserSessionPayload | null> {
  try {
    const verified = await jwtVerify(token, JWT_SECRET_KEY);
    const payload = verified.payload as unknown as UserSessionPayload;

    // Server-side database revocation check
    if (payload.sessionId) {
      const dbSession = await prisma.userSession.findUnique({
        where: { id: payload.sessionId },
      });

      if (!dbSession || dbSession.isRevoked || (dbSession.expiresAt && dbSession.expiresAt < new Date())) {
        return null;
      }

      // Rolling update on lastActiveAt (debounced to once every 2 mins)
      const now = Date.now();
      if (now - new Date(dbSession.lastActiveAt).getTime() > 2 * 60 * 1000) {
        await prisma.userSession.update({
          where: { id: payload.sessionId },
          data: { lastActiveAt: new Date() },
        });
      }
    }

    return payload;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<UserSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('nexavault_token')?.value;
    if (!token) return null;
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<UserSessionPayload> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  return user;
}
