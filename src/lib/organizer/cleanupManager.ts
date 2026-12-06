/**
 * NexaVault Smart Vault Organizer - Safe Cleanup & Audit Manager
 * Handles:
 *  - Moving duplicate files to trash (never permanent auto-delete)
 *  - Suggestion approval and rollback
 *  - 1-click Undo mechanism for all cleanup actions
 *  - Full audit logging
 */

import prisma from '../prisma';
import { DriveService } from '../services/driveService';
import { CleanupAuditItem } from './types';

export class CleanupManager {
  /**
   * Move selected duplicate files safely to Trash
   */
  static async trashDuplicates(
    userId: string,
    fileIds: string[]
  ): Promise<{ success: boolean; filesTrashed: number; bytesReclaimed: number; auditId: string }> {
    if (!fileIds || fileIds.length === 0) {
      throw new Error('No files selected for cleanup');
    }

    // Verify ownership and get file details
    const files = await prisma.fileItem.findMany({
      where: {
        id: { in: fileIds },
        userId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        size: true,
        folderId: true,
      },
    });

    if (files.length === 0) {
      throw new Error('None of the specified files could be found');
    }

    let totalBytesReclaimed = 0;
    const trashedDetails: { fileId: string; name: string; size: number; folderId: string | null }[] = [];

    // Safely move each file to Trash via DriveService
    for (const file of files) {
      await DriveService.moveToTrash(userId, 'file', file.id);
      totalBytesReclaimed += Number(file.size);
      trashedDetails.push({
        fileId: file.id,
        name: file.name,
        size: Number(file.size),
        folderId: file.folderId,
      });
    }

    // Create Audit Log entry
    const auditRecord = await prisma.cleanupAuditLog.create({
      data: {
        userId,
        action: 'TRASH_DUPLICATES',
        details: JSON.stringify({
          files: trashedDetails,
          bytesReclaimed: totalBytesReclaimed,
        }),
        revertable: true,
        reverted: false,
      },
    });

    return {
      success: true,
      filesTrashed: files.length,
      bytesReclaimed: totalBytesReclaimed,
      auditId: auditRecord.id,
    };
  }

  /**
   * Apply an organization suggestion with full reversible audit
   */
  static async applySuggestion(userId: string, suggestionId: string): Promise<boolean> {
    const suggestion = await prisma.orgSuggestion.findFirst({
      where: { id: suggestionId, userId, status: 'PENDING' },
      include: { file: true },
    });

    if (!suggestion || !suggestion.file) {
      throw new Error('Pending suggestion not found');
    }

    const file = suggestion.file;
    let previousState: any = {};

    switch (suggestion.type) {
      case 'MOVE_FOLDER': {
        previousState = { folderId: file.folderId };

        // Find or create target folder
        let targetFolder = await prisma.folder.findFirst({
          where: { userId, name: suggestion.suggestedValue, deletedAt: null },
        });

        if (!targetFolder) {
          targetFolder = await prisma.folder.create({
            data: {
              userId,
              name: suggestion.suggestedValue,
            },
          });
        }

        await prisma.fileItem.update({
          where: { id: file.id },
          data: { folderId: targetFolder.id },
        });
        break;
      }

      case 'RENAME': {
        previousState = { name: file.name };
        await prisma.fileItem.update({
          where: { id: file.id },
          data: { name: suggestion.suggestedValue },
        });
        break;
      }

      case 'TAG': {
        previousState = { tags: file.tags };
        await prisma.fileItem.update({
          where: { id: file.id },
          data: { tags: suggestion.suggestedValue },
        });
        break;
      }

      case 'CATEGORY': {
        previousState = { category: file.category };
        await prisma.fileItem.update({
          where: { id: file.id },
          data: { category: suggestion.suggestedValue },
        });
        break;
      }

      default:
        break;
    }

    // Mark suggestion as APPLIED
    await prisma.orgSuggestion.update({
      where: { id: suggestion.id },
      data: {
        status: 'APPLIED',
        appliedAt: new Date(),
      },
    });

    // Record audit log
    await prisma.cleanupAuditLog.create({
      data: {
        userId,
        action: 'APPLY_SUGGESTION',
        details: JSON.stringify({
          suggestionId: suggestion.id,
          fileId: file.id,
          type: suggestion.type,
          previousState,
          newState: suggestion.suggestedValue,
        }),
        revertable: true,
        reverted: false,
      },
    });

    return true;
  }

  /**
   * Dismiss a suggestion
   */
  static async dismissSuggestion(userId: string, suggestionId: string): Promise<boolean> {
    const suggestion = await prisma.orgSuggestion.findFirst({
      where: { id: suggestionId, userId },
    });

    if (!suggestion) throw new Error('Suggestion not found');

    await prisma.orgSuggestion.update({
      where: { id: suggestionId },
      data: { status: 'DISMISSED' },
    });

    return true;
  }

  /**
   * Undo/Revert an operation using its audit log entry
   */
  static async revertOperation(userId: string, auditId: string): Promise<{ success: boolean; message: string }> {
    const log = await prisma.cleanupAuditLog.findFirst({
      where: { id: auditId, userId, reverted: false },
    });

    if (!log) {
      throw new Error('Audit log not found or already reverted');
    }

    let details: any = {};
    try {
      details = JSON.parse(log.details);
    } catch {}

    if (log.action === 'TRASH_DUPLICATES') {
      const files: any[] = details.files || [];
      for (const item of files) {
        // Find corresponding trash record
        const trashRec = await prisma.trashRecord.findFirst({
          where: { fileId: item.fileId, userId },
        });
        if (trashRec) {
          await DriveService.restoreFromTrash(userId, trashRec.id);
        }
      }

      await prisma.cleanupAuditLog.update({
        where: { id: auditId },
        data: { reverted: true },
      });

      return {
        success: true,
        message: `Restored ${files.length} duplicate files from Trash.`,
      };
    }

    if (log.action === 'APPLY_SUGGESTION') {
      const fileId = details.fileId;
      const prev = details.previousState;

      if (details.type === 'MOVE_FOLDER') {
        await prisma.fileItem.update({
          where: { id: fileId },
          data: { folderId: prev.folderId },
        });
      } else if (details.type === 'RENAME') {
        await prisma.fileItem.update({
          where: { id: fileId },
          data: { name: prev.name },
        });
      } else if (details.type === 'TAG') {
        await prisma.fileItem.update({
          where: { id: fileId },
          data: { tags: prev.tags },
        });
      } else if (details.type === 'CATEGORY') {
        await prisma.fileItem.update({
          where: { id: fileId },
          data: { category: prev.category },
        });
      }

      if (details.suggestionId) {
        await prisma.orgSuggestion.update({
          where: { id: details.suggestionId },
          data: { status: 'REVERTED' },
        });
      }

      await prisma.cleanupAuditLog.update({
        where: { id: auditId },
        data: { reverted: true },
      });

      return {
        success: true,
        message: 'Reverted organization change.',
      };
    }

    throw new Error('Unsupported revert action');
  }

  /**
   * List cleanup & organizer audit logs
   */
  static async listAuditLogs(userId: string): Promise<CleanupAuditItem[]> {
    const logs = await prisma.cleanupAuditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      action: l.action as any,
      details: JSON.parse(l.details || '{}'),
      revertable: l.revertable,
      reverted: l.reverted,
      createdAt: l.createdAt.toISOString(),
    }));
  }
}
