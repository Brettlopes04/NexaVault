/**
 * NexaVault Disaster Recovery - Restore Service
 *
 * Implements preview, conflict resolution, safe scoped restoration,
 * and post-restore integrity auditing.
 */

import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';
import {
  RestoreScope,
  ConflictStrategy,
  BackupManifest,
  RestorePreviewReport,
  RestorePreviewItem,
  RestoreExecutionResult,
} from './types';

export class RestoreService {
  /**
   * Preview backup contents and detect potential conflicts against live state
   */
  static async previewRestore(
    userId: string,
    snapshotId: string
  ): Promise<RestorePreviewReport> {
    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id: snapshotId, userId },
    });
    if (!snapshot) throw new Error('Snapshot not found');

    const manifest: BackupManifest = JSON.parse(snapshot.manifest);
    const existingFiles = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, name: true, folderId: true },
    });
    const existingFileNames = new Set(existingFiles.map((f) => f.name.toLowerCase()));

    const items: RestorePreviewItem[] = [];
    let conflictingCount = 0;

    for (const f of manifest.files) {
      const hasConflict = existingFileNames.has(f.name.toLowerCase());
      if (hasConflict) conflictingCount++;

      items.push({
        name: f.name,
        path: f.folderPath || 'Root',
        size: f.size,
        type: 'FILE',
        conflict: hasConflict,
      });
    }

    manifest.directories.forEach((dir) => {
      items.push({
        name: dir.name,
        path: dir.path || 'Root',
        size: 0,
        type: 'FOLDER',
        conflict: false,
      });
    });

    manifest.vaultItems.forEach((vi) => {
      items.push({
        name: vi.title,
        path: vi.category,
        size: 0,
        type: 'VAULT_ITEM',
        conflict: false,
      });
    });

    return {
      snapshotId: snapshot.id,
      backupName: snapshot.name,
      backupType: snapshot.type,
      generatedAt: manifest.generatedAt,
      totalFiles: manifest.counts.files,
      totalFolders: manifest.counts.folders,
      totalVaultItems: manifest.counts.vaultItems,
      totalSizeBytes: manifest.counts.totalSizeBytes,
      conflictingFilesCount: conflictingCount,
      items,
    };
  }

  /**
   * Execute Scoped Restore Workflow with Conflict Resolution
   */
  static async executeRestore(
    userId: string,
    options: {
      snapshotId: string;
      scope?: RestoreScope;
      conflictStrategy?: ConflictStrategy;
      targetFolderId?: string;
    }
  ): Promise<RestoreExecutionResult> {
    const startTime = Date.now();
    const scope: RestoreScope = options.scope || 'FULL';
    const conflictStrategy: ConflictStrategy = options.conflictStrategy || 'RESTORE_AS_COPY';

    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id: options.snapshotId, userId },
    });
    if (!snapshot) throw new Error('Backup snapshot not found');

    const manifest: BackupManifest = JSON.parse(snapshot.manifest);
    const errors: string[] = [];
    let restoredFilesCount = 0;
    let skippedFilesCount = 0;
    let failedFilesCount = 0;
    let restoredVaultCount = 0;

    // 1. If RESTORE_AS_COPY, create a designated timestamped restore folder
    let restoreRootFolderId: string | null = options.targetFolderId || null;
    let destinationFolderName = 'Restored Root';

    if (conflictStrategy === 'RESTORE_AS_COPY' && !options.targetFolderId && (scope === 'FULL' || scope === 'FILES_ONLY')) {
      const folderName = `Restored Archive (${new Date().toISOString().substring(0, 16).replace('T', ' ')})`;
      const createdFolder = await prisma.folder.create({
        data: {
          name: folderName,
          userId,
        },
      });
      restoreRootFolderId = createdFolder.id;
      destinationFolderName = folderName;
    }

    // Map old folder IDs to new restored folder IDs
    const folderIdMap = new Map<string, string>();
    if (restoreRootFolderId) {
      folderIdMap.set('ROOT', restoreRootFolderId);
    }

    // 2. Recreate Folder Hierarchy
    if (scope === 'FULL' || scope === 'FILES_ONLY' || scope === 'METADATA_ONLY') {
      for (const dir of manifest.directories) {
        try {
          const parentRestoredId = dir.parentId && folderIdMap.has(dir.parentId)
            ? folderIdMap.get(dir.parentId)!
            : restoreRootFolderId;

          const newFolder = await prisma.folder.create({
            data: {
              name: dir.name,
              userId,
              parentId: parentRestoredId,
            },
          });
          folderIdMap.set(dir.id, newFolder.id);
        } catch (err: any) {
          errors.push(`Folder restore failed for ${dir.name}: ${err.message}`);
        }
      }
    }

    // 3. Restore Files
    if (scope === 'FULL' || scope === 'FILES_ONLY') {
      const storageProvider = getStorageProvider();

      for (const f of manifest.files) {
        try {
          // Check conflict
          const targetParentId = f.folderId && folderIdMap.has(f.folderId)
            ? folderIdMap.get(f.folderId)!
            : restoreRootFolderId;

          const existing = await prisma.fileItem.findFirst({
            where: {
              userId,
              name: f.name,
              folderId: targetParentId,
              deletedAt: null,
            },
            include: { physicalObject: true },
          });

          if (existing) {
            if (conflictStrategy === 'SKIP') {
              skippedFilesCount++;
              continue;
            } else if (conflictStrategy === 'OVERWRITE') {
              // Archive existing as a recoverable FileVersion before overwriting
              if (existing.physicalObject) {
                const verCount = await prisma.fileVersion.count({ where: { fileId: existing.id } });
                await prisma.fileVersion.create({
                  data: {
                    fileId: existing.id,
                    versionNumber: verCount + 1,
                    physicalObjectId: existing.physicalObject.id,
                    size: existing.size,
                    createdById: userId,
                    changeSource: 'RESTORE_OVERWRITE_BACKUP',
                  },
                });
              }

              // Update existing file to reference restored physical blob
              let physObj = await prisma.physicalObject.findFirst({
                where: { contentHash: f.contentHash },
              });
              if (!physObj && f.storageKey) {
                physObj = await prisma.physicalObject.create({
                  data: {
                    contentHash: f.contentHash,
                    size: f.size,
                    mimeType: f.mimeType,
                    storageKey: f.storageKey,
                    refCount: 1,
                  },
                });
              }

              if (physObj) {
                await prisma.fileItem.update({
                  where: { id: existing.id },
                  data: {
                    physicalObjectId: physObj.id,
                    size: f.size,
                    category: f.category,
                    tags: f.tags || null,
                  },
                });
                restoredFilesCount++;
              }
              continue;
            }
          }

          // Case: New file or RESTORE_AS_COPY
          let finalFileName = f.name;
          if (existing && conflictStrategy === 'RESTORE_AS_COPY') {
            const ext = f.extension ? `.${f.extension}` : '';
            const base = f.name.replace(new RegExp(`${ext}$`), '');
            finalFileName = `${base} (Restored)${ext}`;
          }

          // Link to physical object
          let physObj = await prisma.physicalObject.findFirst({
            where: { contentHash: f.contentHash },
          });

          if (!physObj && f.storageKey) {
            physObj = await prisma.physicalObject.create({
              data: {
                contentHash: f.contentHash,
                size: f.size,
                mimeType: f.mimeType,
                storageKey: f.storageKey,
                refCount: 1,
              },
            });
          }

          if (physObj) {
            await prisma.fileItem.create({
              data: {
                userId,
                name: finalFileName,
                extension: f.extension,
                mimeType: f.mimeType,
                size: f.size,
                category: f.category,
                tags: f.tags || null,
                folderId: targetParentId,
                physicalObjectId: physObj.id,
              },
            });
            restoredFilesCount++;
          } else {
            failedFilesCount++;
            errors.push(`Physical blob missing for file "${f.name}"`);
          }
        } catch (err: any) {
          failedFilesCount++;
          errors.push(`Failed restoring file "${f.name}": ${err.message}`);
        }
      }
    }

    // 4. Restore Vault Items (Strict zero-knowledge encrypted payloads)
    if (scope === 'FULL' || scope === 'VAULT_ONLY') {
      for (const vi of manifest.vaultItems) {
        try {
          // Check if item with same title exists
          const existingVi = await prisma.vaultItem.findFirst({
            where: {
              userId,
              title: vi.title,
              category: vi.category as any,
              deletedAt: null,
            },
          });

          if (existingVi && conflictStrategy === 'SKIP') {
            continue;
          }

          const finalTitle = existingVi && conflictStrategy === 'RESTORE_AS_COPY'
            ? `${vi.title} (Restored)`
            : vi.title;

          await prisma.vaultItem.create({
            data: {
              userId,
              title: finalTitle,
              category: vi.category as any,
              encryptedData: vi.encryptedData,
              iv: vi.iv,
              isFavorite: vi.isFavorite,
            },
          });
          restoredVaultCount++;
        } catch (err: any) {
          errors.push(`Failed restoring vault item "${vi.title}": ${err.message}`);
        }
      }
    }

    const durationMs = Date.now() - startTime;
    const status = failedFilesCount === 0 ? 'COMPLETED' : restoredFilesCount > 0 ? 'PARTIAL' : 'FAILED';

    // 5. Record Restore Audit Log
    const auditLog = await prisma.restoreAuditLog.create({
      data: {
        userId,
        snapshotId: snapshot.id,
        scope,
        conflictStrategy,
        targetFolder: destinationFolderName,
        status,
        restoredFilesCount,
        skippedFilesCount,
        failedFilesCount,
        restoredVaultCount,
        details: JSON.stringify({
          snapshotName: snapshot.name,
          durationMs,
          destinationFolder: destinationFolderName,
          errors,
        }),
      },
    });

    // 6. Send In-App Notification
    await prisma.inAppNotification.create({
      data: {
        userId,
        title: 'Restore Completed',
        message: `Restored ${restoredFilesCount} files and ${restoredVaultCount} secrets from "${snapshot.name}" (${conflictStrategy}).`,
        type: status === 'COMPLETED' ? 'SUCCESS' : 'WARNING',
      },
    }).catch(() => {});

    return {
      restoreLogId: auditLog.id,
      status,
      scope,
      conflictStrategy,
      destinationFolder: destinationFolderName,
      restoredFilesCount,
      skippedFilesCount,
      failedFilesCount,
      restoredVaultCount,
      errors,
      durationMs,
    };
  }

  /**
   * List Restore History Audit Logs
   */
  static async listRestoreHistory(userId: string) {
    const logs = await prisma.restoreAuditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return logs.map((l) => ({
      id: l.id,
      snapshotId: l.snapshotId,
      scope: l.scope,
      conflictStrategy: l.conflictStrategy,
      targetFolder: l.targetFolder,
      status: l.status,
      restoredFilesCount: l.restoredFilesCount,
      skippedFilesCount: l.skippedFilesCount,
      failedFilesCount: l.failedFilesCount,
      restoredVaultCount: l.restoredVaultCount,
      details: JSON.parse(l.details || '{}'),
      createdAt: l.createdAt.toISOString(),
    }));
  }
}
