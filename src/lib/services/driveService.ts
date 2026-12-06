import prisma from '../prisma';
import { getStorageProvider } from '../storage';

export class DriveService {
  /** Get folder breadcrumbs hierarchy */
  static async getBreadcrumbs(folderId: string | null, userId: string) {
    const breadcrumbs = [];
    let currentId = folderId;

    while (currentId) {
      const folder = await prisma.folder.findFirst({
        where: { id: currentId, userId, deletedAt: null },
        select: { id: true, name: true, parentId: true },
      });
      if (!folder) break;
      breadcrumbs.unshift(folder);
      currentId = folder.parentId;
    }

    return breadcrumbs;
  }

  /** Get folder contents (folders and files) */
  static async getFolderContents(userId: string, folderId: string | null = null) {
    const folders = await prisma.folder.findMany({
      where: {
        userId,
        parentId: folderId || null,
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
    });

    const files = await prisma.fileItem.findMany({
      where: {
        userId,
        folderId: folderId || null,
        deletedAt: null,
      },
      include: {
        photoMetadata: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const breadcrumbs = await this.getBreadcrumbs(folderId, userId);

    return {
      currentFolderId: folderId,
      breadcrumbs,
      folders,
      files: files.map((f) => ({
        ...f,
        size: Number(f.size),
      })),
    };
  }

  /** Create a new folder */
  static async createFolder(userId: string, name: string, parentId?: string | null) {
    const folder = await prisma.folder.create({
      data: {
        name: name.trim(),
        userId,
        parentId: parentId || null,
      },
    });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'CREATE_FOLDER',
        folderId: folder.id,
        details: `Created folder "${folder.name}"`,
      },
    });

    return folder;
  }

  /** Rename folder */
  static async renameFolder(userId: string, folderId: string, newName: string) {
    const folder = await prisma.folder.updateMany({
      where: { id: folderId, userId, deletedAt: null },
      data: { name: newName.trim() },
    });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'RENAME_FOLDER',
        folderId,
        details: `Renamed folder to "${newName.trim()}"`,
      },
    });

    return folder;
  }

  /** Rename file */
  static async renameFile(userId: string, fileId: string, newName: string) {
    const file = await prisma.fileItem.updateMany({
      where: { id: fileId, userId, deletedAt: null },
      data: { name: newName.trim() },
    });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'RENAME_FILE',
        fileId,
        details: `Renamed file to "${newName.trim()}"`,
      },
    });

    return file;
  }

  /** Move items (file / folder) to target folder with cycle prevention */
  static async moveItems(userId: string, fileIds: string[], folderIds: string[], targetFolderId: string | null) {
    if (targetFolderId) {
      const target = await prisma.folder.findFirst({
        where: { id: targetFolderId, userId, deletedAt: null },
      });
      if (!target) throw new Error('Destination folder not found');

      // Prevent moving a folder into itself or any of its descendants
      if (folderIds.length > 0) {
        const movingSet = new Set(folderIds);
        let cursor: string | null = targetFolderId;
        const visited = new Set<string>();
        while (cursor && !visited.has(cursor)) {
          if (movingSet.has(cursor)) {
            throw new Error('Cannot move a folder into itself or one of its subfolders.');
          }
          visited.add(cursor);
          const parentRec: { parentId: string | null } | null = await prisma.folder.findFirst({
            where: { id: cursor, userId },
            select: { parentId: true },
          });
          cursor = parentRec?.parentId || null;
        }
      }
    }

    if (fileIds.length > 0) {
      await prisma.fileItem.updateMany({
        where: { id: { in: fileIds }, userId, deletedAt: null },
        data: { folderId: targetFolderId },
      });
    }

    if (folderIds.length > 0) {
      await prisma.folder.updateMany({
        where: { id: { in: folderIds }, userId, deletedAt: null },
        data: { parentId: targetFolderId },
      });
    }
  }

  /** Recursively copy a folder and all nested subfolders/files */
  private static async copyFolderRecursive(
    userId: string,
    sourceFolderId: string,
    targetParentId: string | null,
    isRootCopy: boolean
  ) {
    const srcFolder = await prisma.folder.findFirst({
      where: { id: sourceFolderId, userId, deletedAt: null },
    });
    if (!srcFolder) return null;

    const sameParent = (srcFolder.parentId || null) === (targetParentId || null);
    const folderName = isRootCopy && sameParent ? `${srcFolder.name} (Copy)` : srcFolder.name;

    const newFolder = await prisma.folder.create({
      data: {
        name: folderName,
        userId,
        parentId: targetParentId,
      },
    });

    const childFiles = await prisma.fileItem.findMany({
      where: { folderId: sourceFolderId, userId, deletedAt: null },
    });
    for (const f of childFiles) {
      await prisma.physicalObject.update({
        where: { id: f.physicalObjectId },
        data: { refCount: { increment: 1 } },
      });
      await prisma.fileItem.create({
        data: {
          name: f.name,
          extension: f.extension,
          mimeType: f.mimeType,
          size: f.size,
          userId,
          folderId: newFolder.id,
          physicalObjectId: f.physicalObjectId,
          isPhoto: f.isPhoto,
          isVideo: f.isVideo,
          category: f.category,
          tags: f.tags,
        },
      });
    }

    const childFolders = await prisma.folder.findMany({
      where: { parentId: sourceFolderId, userId, deletedAt: null },
      select: { id: true },
    });
    for (const sub of childFolders) {
      await this.copyFolderRecursive(userId, sub.id, newFolder.id, false);
    }

    return newFolder;
  }

  /** Copy files and folders to target folder (content-deduplicated) */
  static async copyItems(
    userId: string,
    fileIds: string[],
    targetFolderId: string | null,
    folderIds: string[] = []
  ) {
    const createdFiles = [];
    const createdFolders = [];

    if (fileIds.length > 0) {
      const sourceFiles = await prisma.fileItem.findMany({
        where: { id: { in: fileIds }, userId, deletedAt: null },
      });

      for (const src of sourceFiles) {
        const sameFolder = (src.folderId || null) === (targetFolderId || null);
        const copyName = sameFolder ? `Copy of ${src.name}` : src.name;

        await prisma.physicalObject.update({
          where: { id: src.physicalObjectId },
          data: { refCount: { increment: 1 } },
        });

        const dup = await prisma.fileItem.create({
          data: {
            name: copyName,
            extension: src.extension,
            mimeType: src.mimeType,
            size: src.size,
            userId,
            folderId: targetFolderId,
            physicalObjectId: src.physicalObjectId,
            isPhoto: src.isPhoto,
            isVideo: src.isVideo,
            category: src.category,
            tags: src.tags,
          },
        });
        createdFiles.push({ ...dup, size: Number(dup.size) });
      }
    }

    for (const fid of folderIds) {
      // Prevent copying folder into itself
      if (targetFolderId === fid) {
        throw new Error('Cannot copy a folder into itself.');
      }
      const copied = await this.copyFolderRecursive(userId, fid, targetFolderId, true);
      if (copied) createdFolders.push(copied);
    }

    return { files: createdFiles, folders: createdFolders };
  }

  /** Get all non-deleted folders for destination picker */
  static async getFolderTree(userId: string) {
    return await prisma.folder.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, name: true, parentId: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Toggle favorite state */
  static async toggleFavorite(userId: string, type: 'file' | 'folder', id: string) {
    if (type === 'file') {
      const item = await prisma.fileItem.findFirst({ where: { id, userId } });
      if (!item) throw new Error('File not found');
      return await prisma.fileItem.update({
        where: { id },
        data: { isFavorite: !item.isFavorite },
      });
    } else {
      const item = await prisma.folder.findFirst({ where: { id, userId } });
      if (!item) throw new Error('Folder not found');
      return await prisma.folder.update({
        where: { id },
        data: { isFavorite: !item.isFavorite },
      });
    }
  }

  /** Soft-delete item to trash */
  static async moveToTrash(userId: string, type: 'file' | 'folder', id: string) {
    const now = new Date();
    const purgeDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days retention

    if (type === 'file') {
      const file = await prisma.fileItem.findFirst({ where: { id, userId } });
      if (!file) throw new Error('File not found');

      await prisma.fileItem.update({
        where: { id },
        data: { deletedAt: now },
      });

      await prisma.trashRecord.create({
        data: {
          fileId: id,
          userId,
          originalParentId: file.folderId,
          deletedAt: now,
          scheduledPurgeAt: purgeDate,
        },
      });
    } else {
      const folder = await prisma.folder.findFirst({ where: { id, userId } });
      if (!folder) throw new Error('Folder not found');

      await prisma.folder.update({
        where: { id },
        data: { deletedAt: now },
      });

      await prisma.trashRecord.create({
        data: {
          folderId: id,
          userId,
          originalParentId: folder.parentId,
          deletedAt: now,
          scheduledPurgeAt: purgeDate,
        },
      });
    }
  }

  /** Restore item from trash (falls back to root if original parent no longer exists) */
  static async restoreFromTrash(userId: string, trashRecordId: string) {
    const record = await prisma.trashRecord.findFirst({
      where: { id: trashRecordId, userId },
    });
    if (!record) throw new Error('Trash record not found');

    let safeParentId: string | null = record.originalParentId || null;
    if (safeParentId) {
      const parentExists = await prisma.folder.findFirst({
        where: { id: safeParentId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!parentExists) safeParentId = null;
    }

    if (record.fileId) {
      await prisma.fileItem.update({
        where: { id: record.fileId },
        data: { deletedAt: null, folderId: safeParentId },
      });
    } else if (record.folderId) {
      await prisma.folder.update({
        where: { id: record.folderId },
        data: { deletedAt: null, parentId: safeParentId },
      });
    }

    await prisma.trashRecord.delete({ where: { id: trashRecordId } });
  }

  /** Permanently delete item */
  static async deletePermanently(userId: string, trashRecordId: string) {
    const record = await prisma.trashRecord.findFirst({
      where: { id: trashRecordId, userId },
      include: { file: { include: { physicalObject: true } } },
    });
    if (!record) throw new Error('Trash record not found');

    const storage = getStorageProvider();

    if (record.fileId && record.file) {
      const file = record.file;
      const physicalObj = file.physicalObject;

      // Delete file record
      await prisma.fileItem.delete({ where: { id: record.fileId } });

      // Decrement user used storage
      await prisma.user.update({
        where: { id: userId },
        data: { usedStorageBytes: { decrement: file.size } },
      });

      // Decrement PhysicalObject refCount; delete object if zero
      if (physicalObj) {
        if (physicalObj.refCount <= 1) {
          await storage.delete(physicalObj.storageKey);
          await prisma.physicalObject.delete({ where: { id: physicalObj.id } });
        } else {
          await prisma.physicalObject.update({
            where: { id: physicalObj.id },
            data: { refCount: { decrement: 1 } },
          });
        }
      }
    } else if (record.folderId) {
      await prisma.folder.delete({ where: { id: record.folderId } });
    }

    await prisma.trashRecord.delete({ where: { id: trashRecordId } });
  }
}
