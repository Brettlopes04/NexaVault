import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    const profile = await prisma.vaultProfile.findUnique({
      where: { userId: user.userId },
    });

    if (!profile) {
      return NextResponse.json({
        profile: {
          isInitialized: false,
          autoLockMinutes: 15,
        },
      });
    }

    return NextResponse.json({
      profile: {
        isInitialized: profile.isInitialized,
        salt: profile.salt,
        wrappedVaultKey: profile.wrappedVaultKey,
        vaultKeyIv: profile.vaultKeyIv,
        recoveryWrappedVaultKey: profile.recoveryWrappedVaultKey,
        recoveryKeyIv: profile.recoveryKeyIv,
        autoLockMinutes: profile.autoLockMinutes,
        updatedAt: profile.updatedAt,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const {
      salt,
      wrappedVaultKey,
      vaultKeyIv,
      recoveryWrappedVaultKey,
      recoveryKeyIv,
      autoLockMinutes,
    } = body;

    if (!salt || !wrappedVaultKey || !vaultKeyIv) {
      return NextResponse.json(
        { error: 'Missing required vault profile cryptographic parameters.' },
        { status: 400 }
      );
    }

    const profile = await prisma.vaultProfile.upsert({
      where: { userId: user.userId },
      create: {
        userId: user.userId,
        isInitialized: true,
        salt,
        wrappedVaultKey,
        vaultKeyIv,
        recoveryWrappedVaultKey: recoveryWrappedVaultKey || null,
        recoveryKeyIv: recoveryKeyIv || null,
        autoLockMinutes: autoLockMinutes || 15,
      },
      update: {
        isInitialized: true,
        salt,
        wrappedVaultKey,
        vaultKeyIv,
        recoveryWrappedVaultKey: recoveryWrappedVaultKey !== undefined ? recoveryWrappedVaultKey : undefined,
        recoveryKeyIv: recoveryKeyIv !== undefined ? recoveryKeyIv : undefined,
        autoLockMinutes: autoLockMinutes !== undefined ? autoLockMinutes : undefined,
      },
    });

    // Log security event
    await prisma.securityAuditLog.create({
      data: {
        userId: user.userId,
        eventType: 'VAULT_INITIALIZED',
        details: 'Vault profile cryptographic parameters updated',
      },
    });

    return NextResponse.json({
      success: true,
      profile: {
        isInitialized: profile.isInitialized,
        salt: profile.salt,
        wrappedVaultKey: profile.wrappedVaultKey,
        vaultKeyIv: profile.vaultKeyIv,
        recoveryWrappedVaultKey: profile.recoveryWrappedVaultKey,
        recoveryKeyIv: profile.recoveryKeyIv,
        autoLockMinutes: profile.autoLockMinutes,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
