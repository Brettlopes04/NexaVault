/**
 * NexaVault Privacy Controls and Data Portability Service
 * Handles user privacy preferences, data exports, and retention policy disclosures.
 */

import prisma from '@/lib/prisma';
import { PrivacySettingsDTO } from './types';
import { SecurityAuditService } from './securityAuditService';

export class PrivacyService {
  /**
   * Update privacy and session preferences
   */
  static async updateSettings(userId: string, dto: Partial<PrivacySettingsDTO>): Promise<PrivacySettingsDTO> {
    const userUpdate: any = {};

    if (dto.sessionTimeoutDays !== undefined) userUpdate.sessionTimeoutDays = dto.sessionTimeoutDays;
    if (dto.clipboardClearSeconds !== undefined) userUpdate.clipboardClearSeconds = dto.clipboardClearSeconds;
    if (dto.allowAiProcessing !== undefined) userUpdate.allowAiProcessing = dto.allowAiProcessing;
    if (dto.allowDocumentIndexing !== undefined) userUpdate.allowDocumentIndexing = dto.allowDocumentIndexing;
    if (dto.allowTelemetry !== undefined) userUpdate.allowTelemetry = dto.allowTelemetry;

    const [updatedUser] = await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: userUpdate,
      }),
      dto.autoLockMinutes !== undefined
        ? prisma.vaultProfile.updateMany({
            where: { userId },
            data: { autoLockMinutes: dto.autoLockMinutes },
          })
        : Promise.resolve(),
    ]);

    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'PRIVACY_SETTINGS_UPDATED',
      details: 'Updated privacy and session timeout preferences',
    });

    const vaultProfile = await prisma.vaultProfile.findUnique({ where: { userId } });

    return {
      sessionTimeoutDays: updatedUser.sessionTimeoutDays,
      clipboardClearSeconds: updatedUser.clipboardClearSeconds,
      autoLockMinutes: vaultProfile?.autoLockMinutes ?? 15,
      allowAiProcessing: updatedUser.allowAiProcessing,
      allowDocumentIndexing: updatedUser.allowDocumentIndexing,
      allowTelemetry: updatedUser.allowTelemetry,
    };
  }

  /**
   * Generate comprehensive personal data export package (JSON)
   * Strictly redacts master passwords, private encryption keys, and raw authentication secrets.
   */
  static async exportUserData(userId: string) {
    const [user, files, folders, links, userShares, auditLogs, vaultItems] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          usedStorageBytes: true,
          storageQuotaBytes: true,
          trashRetentionDays: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.fileItem.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          name: true,
          extension: true,
          mimeType: true,
          size: true,
          category: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.folder.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, name: true, createdAt: true },
      }),
      prisma.shareLink.findMany({
        where: { createdById: userId },
        select: {
          id: true,
          permission: true,
          isPasswordProtected: true,
          expiresAt: true,
          accessCount: true,
          createdAt: true,
        },
      }),
      prisma.userShare.findMany({
        where: { OR: [{ ownerId: userId }, { recipientId: userId }] },
        select: {
          id: true,
          permission: true,
          status: true,
          expiresAt: true,
          createdAt: true,
        },
      }),
      prisma.securityAuditLog.findMany({
        where: { userId },
        select: {
          id: true,
          eventType: true,
          details: true,
          createdAt: true,
        },
        take: 100,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.vaultItem.findMany({
        where: { userId },
        select: {
          id: true,
          title: true,
          category: true,
          isFavorite: true,
          createdAt: true,
          updatedAt: true,
          // encryptedData is included so user has encrypted backup, but salt & master passwords are never included
          encryptedData: true,
          iv: true,
        },
      }),
    ]);

    await SecurityAuditService.logSecurityEvent({
      userId,
      eventType: 'DATA_EXPORT_GENERATED',
      details: 'User generated and downloaded a full personal data archive',
    });

    return {
      exportedAt: new Date().toISOString(),
      formatVersion: '1.0',
      system: 'NexaVault Personal Cloud & Vault',
      account: user,
      filesInventory: files,
      foldersInventory: folders,
      sharingLinks: links,
      collaborations: userShares,
      vaultEncryptedBackup: vaultItems,
      recentAuditLogs: auditLogs,
      securityNotice:
        'This archive contains your personal data inventory and encrypted vault items. Keep it in a secure location.',
    };
  }

  /**
   * Data retention disclosure information
   */
  static getRetentionDisclosures() {
    return {
      trashRetention: '30 days default (configurable up to 90 days). Purged permanently upon expiration.',
      sessionTokens: '7 days default with automatic rolling renewal during active sessions.',
      auditTrail: 'Persistent immutable log of security-sensitive operations for non-repudiation.',
      telemetry: 'Zero third-party tracking. All audit data remains on your private instance.',
      localFileBlobs: 'Stored in local encrypted/deduped blob storage; wiped immediately upon permanent deletion.',
    };
  }
}
