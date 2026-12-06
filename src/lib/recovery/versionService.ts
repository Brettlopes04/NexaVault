/**
 * NexaVault File Recovery Center - Production Versioning Engine
 * Safe replacement workflow: Upload → Verify Hash → Persist Version → Atomic Pointer Update
 */

import crypto from 'crypto';
import path from 'path';
import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { FileVersionItem } from './types';

export class VersionService {
  /**
   * Calculate SHA-256 hash of buffer
   */
  static calculateHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Ensure that an initial version (Version 1) exists for any file
   */
  static async ensureInitialVersion(fileId: string, userId: string) {
    const existing = await prisma.fileVersion.findFirst({
      where: { fileId },
    });

    if (existing) return existing;

    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId },
      include: { physicalObject: true },
    });

    if (!file || !file.physicalObject) return null;

    return await prisma.fileVersion.create({
      data: {
        fileId: file.id,
        versionNumber: 1,
        physicalObjectId: file.physicalObjectId,
        size: Number(file.size),
        createdById: userId,
        changeSource: 'INITIAL',
        changeSummary: 'Initial file upload',
        isCurrent: true,
        retentionStatus: 'ACTIVE',
        createdAt: file.createdAt,
      },
    });
  }

  /**
   * Safe Atomic File Replacement & Version Creation
   */
  static async replaceFileVersion(params: {
    fileId: string;
    userId: string;
    buffer: Buffer;
    filename?: string;
    changeSummary?: string;
  }): Promise<{ success: boolean; version: FileVersionItem }> {
    const { fileId, userId, buffer, filename, changeSummary } = params;

    // 1. Verify file authorization
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId, deletedAt: null },
      include: { physicalObject: true },
    });

    if (!file) {
      throw new Error('File not found or access denied');
    }

    // Ensure initial version exists before proceeding
    await this.ensureInitialVersion(fileId, userId);

    // 2. Integrity Verification: Calculate SHA-256 hash
    const contentHash = this.calculateHash(buffer);
    const size = buffer.length;
    const ext = file.extension.toLowerCase();
    const mimeType = file.mimeType || 'application/octet-stream';

    const storage = getStorageProvider();
    const providerName = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

    // 3. Physical Storage (with hash deduplication)
    let physicalObj = await prisma.physicalObject.findUnique({
      where: { contentHash },
    });

    if (physicalObj) {
      await prisma.physicalObject.update({
        where: { id: physicalObj.id },
        data: { refCount: { increment: 1 } },
      });
    } else {
      const storageKey = `objects/${contentHash.substring(0, 2)}/${contentHash.substring(2, 4)}/${contentHash}.${ext}`;
      // Safely upload buffer to storage first
      await storage.upload(storageKey, buffer, mimeType);

      physicalObj = await prisma.physicalObject.create({
        data: {
          contentHash,
          storageKey,
          provider: providerName,
          size,
          mimeType,
          refCount: 1,
        },
      });
    }

    // 4. Atomic Database Transaction: Update pointers & insert version record
    const result = await prisma.$transaction(async (tx) => {
      // Find highest version number
      const latestVersion = await tx.fileVersion.findFirst({
        where: { fileId },
        orderBy: { versionNumber: 'desc' },
      });

      const nextVersionNumber = (latestVersion?.versionNumber || 1) + 1;

      // Mark all existing versions as not current
      await tx.fileVersion.updateMany({
        where: { fileId },
        data: { isCurrent: false },
      });

      // Create new FileVersion record
      const newVersion = await tx.fileVersion.create({
        data: {
          fileId,
          versionNumber: nextVersionNumber,
          physicalObjectId: physicalObj.id,
          size,
          createdById: userId,
          changeSource: 'REPLACEMENT',
          changeSummary: changeSummary || `Uploaded new revision (${(size / 1024 / 1024).toFixed(2)} MB)`,
          isCurrent: true,
          retentionStatus: 'ACTIVE',
        },
        include: {
          physicalObject: true,
          createdBy: { select: { name: true, email: true } },
        },
      });

      // Atomically update FileItem current pointers
      const sizeDelta = size - Number(file.size);
      await tx.fileItem.update({
        where: { id: fileId },
        data: {
          physicalObjectId: physicalObj.id,
          size,
          currentVersionId: newVersion.id,
          name: filename || file.name,
          updatedAt: new Date(),
        },
      });

      // Adjust user storage bytes
      if (sizeDelta !== 0) {
        await tx.user.update({
          where: { id: userId },
          data: { usedStorageBytes: { increment: sizeDelta } },
        });
      }

      // Log activity
      await tx.activityLog.create({
        data: {
          userId,
          action: 'VERSION_REPLACE',
          fileId,
          details: `Replaced file "${file.name}" with Version ${nextVersionNumber}`,
        },
      });

      return newVersion;
    });

    return {
      success: true,
      version: {
        id: result.id,
        fileId: result.fileId,
        versionNumber: result.versionNumber,
        size: Number(result.size),
        contentHash: physicalObj.contentHash,
        changeSource: result.changeSource,
        changeSummary: result.changeSummary,
        isCurrent: result.isCurrent,
        retentionStatus: result.retentionStatus,
        createdAt: result.createdAt.toISOString(),
        createdByName: result.createdBy?.name || result.createdBy?.email,
      },
    };
  }

  /**
   * Restore a historical version as the new active current version
   */
  static async restoreVersion(
    fileId: string,
    userId: string,
    versionId: string
  ): Promise<{ success: boolean; newVersionNumber: number }> {
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId, deletedAt: null },
    });

    if (!file) throw new Error('File not found or access denied');

    const targetVersion = await prisma.fileVersion.findFirst({
      where: { id: versionId, fileId },
      include: { physicalObject: true },
    });

    if (!targetVersion || !targetVersion.physicalObject) {
      throw new Error('Historical version not found');
    }

    const newVersion = await prisma.$transaction(async (tx) => {
      // Find latest version number
      const latest = await tx.fileVersion.findFirst({
        where: { fileId },
        orderBy: { versionNumber: 'desc' },
      });

      const nextVersionNumber = (latest?.versionNumber || 1) + 1;

      // Unset previous current pointers
      await tx.fileVersion.updateMany({
        where: { fileId },
        data: { isCurrent: false },
      });

      // Increment physical object refCount
      await tx.physicalObject.update({
        where: { id: targetVersion.physicalObjectId },
        data: { refCount: { increment: 1 } },
      });

      // Create new version marking the restoration
      const created = await tx.fileVersion.create({
        data: {
          fileId,
          versionNumber: nextVersionNumber,
          physicalObjectId: targetVersion.physicalObjectId,
          size: targetVersion.size,
          createdById: userId,
          changeSource: 'RESTORE',
          changeSummary: `Restored from Version ${targetVersion.versionNumber}`,
          isCurrent: true,
          retentionStatus: 'ACTIVE',
        },
      });

      // Update current file pointer
      await tx.fileItem.update({
        where: { id: fileId },
        data: {
          physicalObjectId: targetVersion.physicalObjectId,
          size: targetVersion.size,
          currentVersionId: created.id,
          updatedAt: new Date(),
        },
      });

      // Activity log
      await tx.activityLog.create({
        data: {
          userId,
          action: 'VERSION_RESTORE',
          fileId,
          details: `Restored Version ${targetVersion.versionNumber} as new Version ${nextVersionNumber}`,
        },
      });

      return created;
    });

    return {
      success: true,
      newVersionNumber: newVersion.versionNumber,
    };
  }

  /**
   * Get all version records for a file
   */
  static async getFileVersions(fileId: string, userId: string): Promise<FileVersionItem[]> {
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) throw new Error('File not found');

    await this.ensureInitialVersion(fileId, userId);

    const versions = await prisma.fileVersion.findMany({
      where: { fileId },
      include: {
        physicalObject: { select: { contentHash: true } },
        createdBy: { select: { name: true, email: true } },
      },
      orderBy: { versionNumber: 'desc' },
    });

    return versions.map((v) => ({
      id: v.id,
      fileId: v.fileId,
      versionNumber: v.versionNumber,
      size: Number(v.size),
      contentHash: v.physicalObject?.contentHash || '',
      changeSource: v.changeSource,
      changeSummary: v.changeSummary,
      isCurrent: v.isCurrent,
      retentionStatus: v.retentionStatus,
      createdAt: v.createdAt.toISOString(),
      createdByName: v.createdBy?.name || v.createdBy?.email,
    }));
  }

  /**
   * Download a specific historical version
   */
  static async downloadFileVersion(fileId: string, userId: string, versionId: string): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId },
    });
    if (!file) throw new Error('File not found');

    const version = await prisma.fileVersion.findFirst({
      where: { id: versionId, fileId },
      include: { physicalObject: true },
    });

    if (!version || !version.physicalObject) {
      throw new Error('Version not found');
    }

    const storage = getStorageProvider();
    const buffer = await storage.download(version.physicalObject.storageKey);

    const extMatch = file.name.match(/\.([^/.]+)$/);
    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const versionedName = `${baseName}_v${version.versionNumber}${extMatch ? '.' + extMatch[1] : ''}`;

    return {
      buffer,
      mimeType: version.physicalObject.mimeType || file.mimeType,
      filename: versionedName,
    };
  }

  /**
   * Delete an eligible non-current version
   */
  static async deleteVersion(fileId: string, userId: string, versionId: string): Promise<boolean> {
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, userId },
    });
    if (!file) throw new Error('File not found');

    const version = await prisma.fileVersion.findFirst({
      where: { id: versionId, fileId },
    });

    if (!version) throw new Error('Version not found');

    if (version.isCurrent) {
      throw new Error('Cannot delete the active current version. Please restore an alternative version first or delete the file.');
    }

    await prisma.$transaction(async (tx) => {
      // Decrement refCount
      await tx.physicalObject.update({
        where: { id: version.physicalObjectId },
        data: { refCount: { decrement: 1 } },
      });

      await tx.fileVersion.delete({
        where: { id: versionId },
      });
    });

    return true;
  }
}
