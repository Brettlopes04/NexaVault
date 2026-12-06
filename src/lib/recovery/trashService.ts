/**
 * NexaVault File Recovery Center - Enhanced Trash & Retention Engine
 * Recoverable deletion, customizable retention countdowns, reference protection,
 * and restore to original or user-selected folders.
 */

import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { TrashItemDetail, RetentionPolicyConfig } from './types';

export class TrashService {
  /**
   * List all items in Trash with retention countdowns & reference checks
   */
  static async listTrashItems(userId: string): Promise<TrashItemDetail[]> {
    const records = await prisma.trashRecord.findMany({
      where: { userId },
      include: {
        file: {
          include: {
            albumItems: true,
            vaultItems: true,
            shareLinks: true,
          },
        },
        folder: true,
      },
      orderBy: { deletedAt: 'desc' },
    });

    // Fetch folder names for original parents
    const parentIds = Array.from(
      new Set(
        records
          .map((r) => r.originalParentId || r.folder?.parentId || r.file?.folderId)
          .filter(Boolean) as string[]
      )
    );

    const parentFolders = await prisma.folder.findMany({
      where: { id: { in: parentIds } },
      select: { id: true, name: true },
    });
    const parentNameMap = new Map(parentFolders.map((p) => [p.id, p.name]));

    const now = Date.now();

    return records.map((r) => {
      const isFile = !!r.fileId;
      const purgeTime = new Date(r.scheduledPurgeAt).getTime();
      const daysRemaining = Math.max(0, Math.ceil((purgeTime - now) / (1000 * 60 * 60 * 24)));

      const parentId = r.originalParentId || r.folder?.parentId || r.file?.folderId || null;
      const originalParentName = parentId ? parentNameMap.get(parentId) || 'Unknown Folder' : 'Root Drive';

      return {
        id: r.id,
        fileId: r.fileId,
        folderId: r.folderId,
        type: isFile ? 'file' : 'folder',
        name: isFile ? r.file?.name || 'Untitled' : r.folder?.name || 'Untitled Folder',
        extension: r.file?.extension,
        mimeType: r.file?.mimeType,
        size: Number(r.file?.size || 0),
        deletedAt: r.deletedAt.toISOString(),
        scheduledPurgeAt: r.scheduledPurgeAt.toISOString(),
        daysRemaining,
        originalParentId: parentId,
        originalParentName,
        activeReferences: {
          inAlbums: r.file?.albumItems?.length || 0,
          inVault: r.file?.vaultItems?.length || 0,
          inShareLinks: r.file?.shareLinks?.length || 0,
        },
      };
    });
  }

  /**
   * Restore a trash item to its original location or a user-selected folder
   */
  static async restoreTrashItem(
    userId: string,
    trashRecordId: string,
    targetFolderId?: string | null
  ): Promise<boolean> {
    const record = await prisma.trashRecord.findFirst({
      where: { id: trashRecordId, userId },
      include: { file: true, folder: true },
    });

    if (!record) {
      throw new Error('Trash item not found');
    }

    // Determine destination folder
    let destinationFolderId: string | null = null;

    if (targetFolderId !== undefined) {
      destinationFolderId = targetFolderId;
    } else if (record.originalParentId) {
      // Check if original parent folder still exists and is not deleted
      const originalParent = await prisma.folder.findFirst({
        where: { id: record.originalParentId, userId, deletedAt: null },
      });
      if (originalParent) {
        destinationFolderId = originalParent.id;
      }
    }

    if (record.fileId) {
      await prisma.$transaction(async (tx) => {
        await tx.fileItem.update({
          where: { id: record.fileId! },
          data: {
            deletedAt: null,
            folderId: destinationFolderId,
          },
        });
        await tx.trashRecord.delete({
          where: { id: trashRecordId },
        });
        await tx.activityLog.create({
          data: {
            userId,
            action: 'RESTORE_TRASH',
            fileId: record.fileId,
            details: `Restored file "${record.file?.name}" to ${destinationFolderId ? 'specified folder' : 'Root Drive'}`,
          },
        });
      });
    } else if (record.folderId) {
      await prisma.$transaction(async (tx) => {
        await tx.folder.update({
          where: { id: record.folderId! },
          data: {
            deletedAt: null,
            parentId: destinationFolderId,
          },
        });
        await tx.trashRecord.delete({
          where: { id: trashRecordId },
        });
        await tx.activityLog.create({
          data: {
            userId,
            action: 'RESTORE_TRASH',
            folderId: record.folderId,
            details: `Restored folder "${record.folder?.name}" to ${destinationFolderId ? 'specified folder' : 'Root Drive'}`,
          },
        });
      });
    }

    return true;
  }

  /**
   * Batch restore multiple trash items
   */
  static async batchRestore(
    userId: string,
    trashRecordIds: string[],
    targetFolderId?: string | null
  ): Promise<{ restoredCount: number }> {
    let restoredCount = 0;
    for (const id of trashRecordIds) {
      try {
        await this.restoreTrashItem(userId, id, targetFolderId);
        restoredCount++;
      } catch (err) {
        console.error(`Failed to restore trash record ${id}:`, err);
      }
    }
    return { restoredCount };
  }

  /**
   * Safe Permanent Deletion (with reference validation)
   */
  static async permanentDelete(userId: string, trashRecordId: string): Promise<boolean> {
    const record = await prisma.trashRecord.findFirst({
      where: { id: trashRecordId, userId },
      include: {
        file: {
          include: { physicalObject: true },
        },
        folder: true,
      },
    });

    if (!record) throw new Error('Trash item not found');

    if (record.file) {
      const file = record.file;
      const size = Number(file.size);

      await prisma.$transaction(async (tx) => {
        // Delete trash record
        await tx.trashRecord.delete({
          where: { id: trashRecordId },
        });

        // Unlink or clean relations
        await tx.albumItem.deleteMany({ where: { fileId: file.id } });
        await tx.shareLink.deleteMany({ where: { fileId: file.id } });
        await tx.vaultItem.updateMany({
          where: { linkedFileId: file.id },
          data: { linkedFileId: null },
        });
        await tx.fileVersion.deleteMany({ where: { fileId: file.id } });
        await tx.fileItem.delete({ where: { id: file.id } });

        // Decrement user storage
        await tx.user.update({
          where: { id: userId },
          data: { usedStorageBytes: { decrement: size } },
        });

        // Decrement physicalObject refCount
        if (file.physicalObjectId) {
          const po = await tx.physicalObject.findUnique({
            where: { id: file.physicalObjectId },
          });
          if (po) {
            if (po.refCount <= 1) {
              await tx.physicalObject.delete({ where: { id: po.id } });
              // Safely remove blob from storage provider
              const storage = getStorageProvider();
              await storage.delete(po.storageKey).catch(() => {});
            } else {
              await tx.physicalObject.update({
                where: { id: po.id },
                data: { refCount: { decrement: 1 } },
              });
            }
          }
        }
      });
    } else if (record.folder) {
      await prisma.$transaction(async (tx) => {
        await tx.trashRecord.delete({ where: { id: trashRecordId } });
        await tx.folder.delete({ where: { id: record.folderId! } });
      });
    }

    return true;
  }

  /**
   * Empty entire Trash for user safely
   */
  static async emptyTrash(userId: string): Promise<{ deletedCount: number }> {
    const records = await prisma.trashRecord.findMany({
      where: { userId },
      select: { id: true },
    });

    let count = 0;
    for (const r of records) {
      await this.permanentDelete(userId, r.id).catch(() => {});
      count++;
    }

    return { deletedCount: count };
  }

  /**
   * Get and Update Retention Policy Configuration
   */
  static async getRetentionConfig(userId: string): Promise<RetentionPolicyConfig> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { trashRetentionDays: true },
    });

    return {
      trashRetentionDays: user?.trashRetentionDays || 30,
      autoPurgeEnabled: true,
      maxVersionsPerFile: 10,
    };
  }

  static async updateRetentionConfig(userId: string, days: number): Promise<RetentionPolicyConfig> {
    const validDays = [7, 15, 30, 60, 90, 180, 365].includes(days) ? days : 30;

    await prisma.user.update({
      where: { id: userId },
      data: { trashRetentionDays: validDays },
    });

    // Recalculate scheduledPurgeAt for active trash records
    const records = await prisma.trashRecord.findMany({
      where: { userId },
    });

    for (const r of records) {
      const newPurge = new Date(r.deletedAt.getTime() + validDays * 24 * 60 * 60 * 1000);
      await prisma.trashRecord.update({
        where: { id: r.id },
        data: { scheduledPurgeAt: newPurge },
      });
    }

    return {
      trashRetentionDays: validDays,
      autoPurgeEnabled: true,
      maxVersionsPerFile: 10,
    };
  }
}
