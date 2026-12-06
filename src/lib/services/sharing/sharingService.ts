/**
 * NexaVault Secure Sharing and Collaboration Engine
 * Enforces server-side permissions, token-hashed links, rate limiting,
 * user-to-user invitations, audit history, and collaboration comments.
 */

import prisma from '@/lib/prisma';
import { ShareSecurity } from './shareSecurity';
import {
  CreateShareLinkDTO,
  UpdateShareLinkDTO,
  CreateUserShareDTO,
  SharePermission,
  ShareLinkDetail,
  UserShareDetail,
  ShareAccessLogDetail,
  FileCommentDetail,
  SharingDashboardData,
  ShareLinkStatus,
} from './types';

// Permission hierarchy weights
const PERMISSION_WEIGHTS: Record<SharePermission, number> = {
  VIEW: 1,
  DOWNLOAD: 2,
  EDIT: 3,
  MANAGE: 4,
};

export class SharingService {
  /**
   * 1. CREATE SECURE SHARE LINK
   */
  static async createShareLink(
    userId: string,
    dto: CreateShareLinkDTO,
    baseUrl: string = ''
  ): Promise<ShareLinkDetail> {
    const { fileId, folderId, password, expiresInDays, allowDownload, permission = 'VIEW', maxUses } = dto;

    if (!fileId && !folderId) {
      throw new Error('Either fileId or folderId must be provided');
    }

    // Verify ownership of file or folder
    if (fileId) {
      const file = await prisma.fileItem.findFirst({
        where: { id: fileId, userId, deletedAt: null },
      });
      if (!file) throw new Error('File not found or access denied');
    }

    if (folderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderId, userId, deletedAt: null },
      });
      if (!folder) throw new Error('Folder not found or access denied');
    }

    // Generate unguessable 256-bit token & its cryptographic SHA-256 hash
    const rawToken = ShareSecurity.generateSecureToken();
    const tokenHash = ShareSecurity.hashToken(rawToken);

    let passwordHash: string | null = null;
    if (password && password.trim().length > 0) {
      passwordHash = await ShareSecurity.hashLinkPassword(password.trim());
    }

    let expiresAt: Date | null = null;
    if (expiresInDays && expiresInDays > 0) {
      expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    }

    const effectiveAllowDownload =
      permission === 'DOWNLOAD' || permission === 'EDIT' || permission === 'MANAGE'
        ? true
        : allowDownload ?? true;

    const link = await prisma.shareLink.create({
      data: {
        token: rawToken,
        tokenHash,
        fileId: fileId || null,
        folderId: folderId || null,
        createdById: userId,
        isPasswordProtected: !!passwordHash,
        passwordHash,
        expiresAt,
        allowDownload: effectiveAllowDownload,
        permission,
        maxUses: maxUses && maxUses > 0 ? maxUses : null,
      },
      include: {
        file: true,
        folder: true,
        createdBy: { select: { name: true, email: true } },
      },
    });

    const publicUrl = `${baseUrl}/share/${rawToken}`;

    return {
      id: link.id,
      token: link.token,
      url: publicUrl,
      fileId: link.fileId,
      folderId: link.folderId,
      fileName: link.file?.name,
      folderName: link.folder?.name,
      fileSize: link.file ? Number(link.file.size) : undefined,
      mimeType: link.file?.mimeType,
      createdById: link.createdById,
      createdByName: link.createdBy?.name || link.createdBy?.email,
      isPasswordProtected: link.isPasswordProtected,
      expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
      allowDownload: link.allowDownload,
      permission: link.permission as SharePermission,
      accessCount: link.accessCount,
      maxUses: link.maxUses,
      isRevoked: link.isRevoked,
      revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
      status: 'ACTIVE',
      createdAt: link.createdAt.toISOString(),
    };
  }

  /**
   * 2. ACCESS SHARE LINK BY TOKEN (WITH ENFORCED POLICIES)
   */
  static async getShareLinkData(
    rawToken: string,
    password?: string,
    accessorIp: string = '',
    userAgent: string = '',
    userId?: string
  ) {
    const tokenHash = ShareSecurity.hashToken(rawToken);

    // Look up link by token or tokenHash
    const link = await prisma.shareLink.findFirst({
      where: {
        OR: [{ token: rawToken }, { tokenHash }],
      },
      include: {
        file: {
          include: {
            physicalObject: true,
            photoMetadata: true,
          },
        },
        folder: {
          include: {
            files: { where: { deletedAt: null } },
            children: { where: { deletedAt: null } },
          },
        },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!link) {
      throw new Error('Share link not found or invalid');
    }

    // Check revocation
    if (link.isRevoked) {
      throw new Error('This share link has been revoked by the owner');
    }

    // Check expiry
    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      throw new Error('This share link has expired');
    }

    // Check maximum access limit
    if (link.maxUses !== null && link.accessCount >= link.maxUses) {
      throw new Error('The maximum access limit for this share link has been reached');
    }

    // Rate-limit check on IP / token
    const rateCheck = ShareSecurity.checkRateLimit(link.id, accessorIp);
    if (!rateCheck.allowed) {
      throw new Error(
        `Too many failed attempts. Please retry after ${rateCheck.retryAfterSeconds} seconds`
      );
    }

    // Password verification
    if (link.isPasswordProtected) {
      if (!password || password.trim().length === 0) {
        return {
          isPasswordRequired: true,
          token: link.token,
          fileName: link.file?.name,
          folderName: link.folder?.name,
        };
      }

      const isMatch = await ShareSecurity.verifyLinkPassword(password, link.passwordHash || '');
      if (!isMatch) {
        const attemptResult = ShareSecurity.recordFailedAttempt(link.id, accessorIp);

        // Log failed password attempt
        await prisma.shareAccessLog.create({
          data: {
            shareLinkId: link.id,
            fileId: link.fileId,
            folderId: link.folderId,
            userId: userId || null,
            action: 'FAILED_PASSWORD',
            ipAddress: accessorIp,
            userAgent,
          },
        });

        if (attemptResult.blocked) {
          throw new Error('Too many failed password attempts. Access temporarily locked for 15 minutes.');
        }

        throw new Error(
          `Invalid password for share link. (${attemptResult.attemptsLeft} attempts remaining)`
        );
      }

      // Password correct, reset rate limit
      ShareSecurity.resetRateLimit(link.id, accessorIp);
    }

    // Atomically increment access count
    await prisma.shareLink.update({
      where: { id: link.id },
      data: { accessCount: { increment: 1 } },
    });

    // Log successful view
    await prisma.shareAccessLog.create({
      data: {
        shareLinkId: link.id,
        fileId: link.fileId,
        folderId: link.folderId,
        userId: userId || null,
        action: 'VIEW',
        ipAddress: accessorIp,
        userAgent,
      },
    });

    return {
      isPasswordRequired: false,
      link: {
        id: link.id,
        token: link.token,
        permission: link.permission as SharePermission,
        allowDownload: link.allowDownload,
        expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
        accessCount: link.accessCount + 1,
        maxUses: link.maxUses,
        ownerName: link.createdBy?.name || link.createdBy?.email,
        file: link.file
          ? {
              id: link.file.id,
              name: link.file.name,
              mimeType: link.file.mimeType,
              size: Number(link.file.size),
              extension: link.file.extension,
              isPhoto: link.file.isPhoto,
              isVideo: link.file.isVideo,
              updatedAt: link.file.updatedAt,
            }
          : null,
        folder: link.folder
          ? {
              id: link.folder.id,
              name: link.folder.name,
              filesCount: link.folder.files.length,
              files: link.folder.files.map((f) => ({
                id: f.id,
                name: f.name,
                mimeType: f.mimeType,
                size: Number(f.size),
                extension: f.extension,
              })),
              subfoldersCount: link.folder.children.length,
            }
          : null,
        createdAt: link.createdAt.toISOString(),
      },
    };
  }

  /**
   * 3. UPDATE SHARE LINK
   */
  static async updateShareLink(
    userId: string,
    linkId: string,
    dto: UpdateShareLinkDTO
  ): Promise<boolean> {
    const link = await prisma.shareLink.findFirst({
      where: { id: linkId, createdById: userId },
    });
    if (!link) throw new Error('Share link not found or access denied');

    const updateData: any = {};

    if (dto.password !== undefined) {
      if (dto.password && dto.password.trim().length > 0) {
        updateData.passwordHash = await ShareSecurity.hashLinkPassword(dto.password.trim());
        updateData.isPasswordProtected = true;
      } else {
        updateData.passwordHash = null;
        updateData.isPasswordProtected = false;
      }
    }

    if (dto.expiresInDays !== undefined) {
      if (dto.expiresInDays && dto.expiresInDays > 0) {
        updateData.expiresAt = new Date(Date.now() + dto.expiresInDays * 24 * 60 * 60 * 1000);
      } else {
        updateData.expiresAt = null;
      }
    }

    if (dto.allowDownload !== undefined) {
      updateData.allowDownload = dto.allowDownload;
    }

    if (dto.permission !== undefined) {
      updateData.permission = dto.permission;
      if (dto.permission === 'DOWNLOAD' || dto.permission === 'EDIT') {
        updateData.allowDownload = true;
      }
    }

    if (dto.maxUses !== undefined) {
      updateData.maxUses = dto.maxUses && dto.maxUses > 0 ? dto.maxUses : null;
    }

    if (dto.isRevoked !== undefined) {
      updateData.isRevoked = dto.isRevoked;
      updateData.revokedAt = dto.isRevoked ? new Date() : null;
    }

    await prisma.shareLink.update({
      where: { id: linkId },
      data: updateData,
    });

    return true;
  }

  /**
   * 4. REVOKE SHARE LINK
   */
  static async revokeShareLink(userId: string, linkId: string): Promise<boolean> {
    const link = await prisma.shareLink.findFirst({
      where: { id: linkId, createdById: userId },
    });
    if (!link) throw new Error('Share link not found or access denied');

    await prisma.shareLink.update({
      where: { id: linkId },
      data: { isRevoked: true, revokedAt: new Date() },
    });

    return true;
  }

  /**
   * 5. DELETE SHARE LINK
   */
  static async deleteShareLink(userId: string, linkId: string): Promise<boolean> {
    const link = await prisma.shareLink.findFirst({
      where: { id: linkId, createdById: userId },
    });
    if (!link) throw new Error('Share link not found or access denied');

    await prisma.shareLink.delete({ where: { id: linkId } });
    return true;
  }

  /**
   * 6. INVITE REGISTERED NEXAVAULT USER (USER-TO-USER SHARING)
   */
  static async inviteUser(userId: string, dto: CreateUserShareDTO): Promise<UserShareDetail> {
    const { fileId, folderId, recipientEmail, permission, expiresInDays } = dto;

    if (!fileId && !folderId) {
      throw new Error('Either fileId or folderId must be provided');
    }

    // Verify ownership
    let itemName = '';
    let itemType: 'file' | 'folder' = 'file';
    let fileSize: number | undefined;
    let mimeType: string | undefined;

    if (fileId) {
      const file = await prisma.fileItem.findFirst({
        where: { id: fileId, userId, deletedAt: null },
      });
      if (!file) throw new Error('File not found or access denied');
      itemName = file.name;
      itemType = 'file';
      fileSize = Number(file.size);
      mimeType = file.mimeType;
    } else if (folderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderId, userId, deletedAt: null },
      });
      if (!folder) throw new Error('Folder not found or access denied');
      itemName = folder.name;
      itemType = 'folder';
    }

    // Look up recipient by email
    const recipient = await prisma.user.findUnique({
      where: { email: recipientEmail.toLowerCase().trim() },
    });

    if (!recipient) {
      throw new Error(`User with email "${recipientEmail}" was not found on NexaVault`);
    }

    if (recipient.id === userId) {
      throw new Error('You cannot share a file with yourself');
    }

    let expiresAt: Date | null = null;
    if (expiresInDays && expiresInDays > 0) {
      expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    }

    // Check if share already exists; update or create
    const existing = await prisma.userShare.findFirst({
      where: {
        ownerId: userId,
        recipientId: recipient.id,
        fileId: fileId || null,
        folderId: folderId || null,
      },
    });

    let shareRecord;
    if (existing) {
      shareRecord = await prisma.userShare.update({
        where: { id: existing.id },
        data: {
          permission,
          status: 'PENDING',
          expiresAt,
          updatedAt: new Date(),
        },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          recipient: { select: { id: true, name: true, email: true } },
        },
      });
    } else {
      shareRecord = await prisma.userShare.create({
        data: {
          ownerId: userId,
          recipientId: recipient.id,
          fileId: fileId || null,
          folderId: folderId || null,
          permission,
          status: 'PENDING',
          expiresAt,
        },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          recipient: { select: { id: true, name: true, email: true } },
        },
      });
    }

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'SHARE_INVITE',
        fileId: fileId || null,
        folderId: folderId || null,
        details: `Invited ${recipient.email} with ${permission} access to ${itemType} "${itemName}"`,
      },
    });

    return {
      id: shareRecord.id,
      fileId: shareRecord.fileId,
      folderId: shareRecord.folderId,
      itemName,
      itemType,
      fileSize,
      mimeType,
      ownerId: shareRecord.owner.id,
      ownerName: shareRecord.owner.name || shareRecord.owner.email,
      ownerEmail: shareRecord.owner.email,
      recipientId: shareRecord.recipient.id,
      recipientName: shareRecord.recipient.name || shareRecord.recipient.email,
      recipientEmail: shareRecord.recipient.email,
      permission: shareRecord.permission as SharePermission,
      status: shareRecord.status as any,
      expiresAt: shareRecord.expiresAt ? shareRecord.expiresAt.toISOString() : null,
      createdAt: shareRecord.createdAt.toISOString(),
      updatedAt: shareRecord.updatedAt.toISOString(),
    };
  }

  /**
   * 7. RESPOND TO USER INVITATION (ACCEPT / DECLINE)
   */
  static async respondToInvitation(
    recipientId: string,
    shareId: string,
    action: 'ACCEPT' | 'DECLINE'
  ): Promise<boolean> {
    const share = await prisma.userShare.findFirst({
      where: { id: shareId, recipientId },
      include: { file: true, folder: true, owner: true },
    });

    if (!share) throw new Error('Invitation not found or access denied');

    if (action === 'DECLINE') {
      await prisma.userShare.update({
        where: { id: shareId },
        data: { status: 'DECLINED' },
      });
      return true;
    }

    await prisma.userShare.update({
      where: { id: shareId },
      data: { status: 'ACCEPTED' },
    });

    // Log accept activity
    await prisma.activityLog.create({
      data: {
        userId: recipientId,
        action: 'SHARE_ACCEPT',
        fileId: share.fileId,
        folderId: share.folderId,
        details: `Accepted invitation from ${share.owner.email}`,
      },
    });

    return true;
  }

  /**
   * 8. REVOKE USER SHARE (BY OWNER OR MANAGER)
   */
  static async revokeUserShare(userId: string, shareId: string): Promise<boolean> {
    const share = await prisma.userShare.findFirst({
      where: {
        id: shareId,
        OR: [{ ownerId: userId }, { recipientId: userId }],
      },
    });

    if (!share) throw new Error('Share record not found or access denied');

    await prisma.userShare.update({
      where: { id: shareId },
      data: { status: 'REVOKED' },
    });

    return true;
  }

  /**
   * 9. UPDATE USER SHARE PERMISSION
   */
  static async updateUserSharePermission(
    ownerId: string,
    shareId: string,
    permission: SharePermission,
    expiresInDays?: number | null
  ): Promise<boolean> {
    const share = await prisma.userShare.findFirst({
      where: { id: shareId, ownerId },
    });

    if (!share) throw new Error('Share record not found or access denied');

    let expiresAt: Date | null | undefined = undefined;
    if (expiresInDays !== undefined) {
      expiresAt =
        expiresInDays && expiresInDays > 0
          ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
          : null;
    }

    await prisma.userShare.update({
      where: { id: shareId },
      data: {
        permission,
        ...(expiresAt !== undefined ? { expiresAt } : {}),
      },
    });

    return true;
  }

  /**
   * 10. SERVER-SIDE PERMISSION EVALUATION (STRICT AUTHORIZATION CHECK)
   * Evaluates permissions on EVERY request. Checks ownership, UserShare, and ShareLink.
   */
  static async checkFilePermission(
    fileId: string,
    userId: string | null,
    requiredPermission: SharePermission = 'VIEW',
    linkToken?: string
  ): Promise<{ granted: boolean; reason?: string; file?: any; shareContext?: any }> {
    const file = await prisma.fileItem.findFirst({
      where: { id: fileId, deletedAt: null },
      include: { physicalObject: true },
    });

    if (!file) {
      return { granted: false, reason: 'File not found or deleted' };
    }

    // 1. Direct Owner
    if (userId && file.userId === userId) {
      return { granted: true, file, shareContext: { role: 'OWNER' } };
    }

    // 2. Direct UserShare (or Parent Folder UserShare)
    if (userId) {
      const now = new Date();
      const userShare = await prisma.userShare.findFirst({
        where: {
          recipientId: userId,
          status: 'ACCEPTED',
          OR: [
            { fileId: file.id },
            ...(file.folderId ? [{ folderId: file.folderId }] : []),
          ],
        },
      });

      if (userShare) {
        if (userShare.expiresAt && userShare.expiresAt < now) {
          return { granted: false, reason: 'Your access to this shared file has expired' };
        }

        const userWeight = PERMISSION_WEIGHTS[userShare.permission as SharePermission] || 1;
        const requiredWeight = PERMISSION_WEIGHTS[requiredPermission];

        if (userWeight >= requiredWeight) {
          return {
            granted: true,
            file,
            shareContext: { role: userShare.permission, userShareId: userShare.id },
          };
        } else {
          return {
            granted: false,
            reason: `Permission denied: ${requiredPermission} requires higher privileges than ${userShare.permission}`,
          };
        }
      }
    }

    // 3. ShareLink Token
    if (linkToken) {
      const tokenHash = ShareSecurity.hashToken(linkToken);
      const link = await prisma.shareLink.findFirst({
        where: {
          AND: [
            {
              OR: [{ token: linkToken }, { tokenHash }],
            },
            {
              OR: [
                { fileId: file.id },
                ...(file.folderId ? [{ folderId: file.folderId }] : []),
              ],
            },
          ],
        },
      });

      if (link) {
        if (link.isRevoked) {
          return { granted: false, reason: 'Share link has been revoked' };
        }
        if (link.expiresAt && link.expiresAt < new Date()) {
          return { granted: false, reason: 'Share link has expired' };
        }
        if (link.maxUses !== null && link.accessCount >= link.maxUses) {
          return { granted: false, reason: 'Maximum access limit reached' };
        }

        if (requiredPermission === 'DOWNLOAD' && !link.allowDownload) {
          return { granted: false, reason: 'Download permission is disabled for this link' };
        }

        const linkWeight = PERMISSION_WEIGHTS[link.permission as SharePermission] || 1;
        const requiredWeight = PERMISSION_WEIGHTS[requiredPermission];

        if (linkWeight >= requiredWeight) {
          return {
            granted: true,
            file,
            shareContext: { role: link.permission, shareLinkId: link.id },
          };
        } else {
          return {
            granted: false,
            reason: `Link permission ${link.permission} insufficient for ${requiredPermission}`,
          };
        }
      }
    }

    return { granted: false, reason: 'Access denied: You do not have permission to access this file' };
  }

  /**
   * 11. COLLABORATION: GET FILE COMMENTS
   */
  static async getFileComments(fileId: string, userId: string): Promise<FileCommentDetail[]> {
    // Validate permission to at least VIEW
    const auth = await this.checkFilePermission(fileId, userId, 'VIEW');
    if (!auth.granted) {
      throw new Error(auth.reason || 'Access denied');
    }

    const comments = await prisma.fileComment.findMany({
      where: { fileId },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return comments.map((c) => ({
      id: c.id,
      fileId: c.fileId,
      userId: c.userId,
      userName: c.user.name || c.user.email,
      userEmail: c.user.email,
      content: c.content,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      isOwner: c.userId === auth.file.userId,
    }));
  }

  /**
   * 12. COLLABORATION: ADD FILE COMMENT
   */
  static async addFileComment(
    fileId: string,
    userId: string,
    content: string
  ): Promise<FileCommentDetail> {
    if (!content || content.trim().length === 0) {
      throw new Error('Comment content cannot be empty');
    }

    const auth = await this.checkFilePermission(fileId, userId, 'VIEW');
    if (!auth.granted) {
      throw new Error(auth.reason || 'Access denied');
    }

    const comment = await prisma.fileComment.create({
      data: {
        fileId,
        userId,
        content: content.trim(),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    // Log comment access event
    await prisma.shareAccessLog.create({
      data: {
        fileId,
        userId,
        action: 'COMMENT',
      },
    });

    return {
      id: comment.id,
      fileId: comment.fileId,
      userId: comment.userId,
      userName: comment.user.name || comment.user.email,
      userEmail: comment.user.email,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
      updatedAt: comment.updatedAt.toISOString(),
      isOwner: comment.userId === auth.file.userId,
    };
  }

  /**
   * 13. COLLABORATION: DELETE FILE COMMENT
   */
  static async deleteFileComment(commentId: string, userId: string): Promise<boolean> {
    const comment = await prisma.fileComment.findUnique({
      where: { id: commentId },
      include: { file: true },
    });

    if (!comment) throw new Error('Comment not found');

    // Only comment author or file owner can delete
    if (comment.userId !== userId && comment.file.userId !== userId) {
      throw new Error('Permission denied: You cannot delete this comment');
    }

    await prisma.fileComment.delete({ where: { id: commentId } });
    return true;
  }

  /**
   * 14. GET SHARING DASHBOARD DATA
   */
  static async getDashboardData(userId: string, baseUrl: string = ''): Promise<SharingDashboardData> {
    const now = new Date();

    // 1. Links created by me
    const links = await prisma.shareLink.findMany({
      where: { createdById: userId },
      include: {
        file: true,
        folder: true,
        createdBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const linkDetails: ShareLinkDetail[] = links.map((l) => {
      let status: ShareLinkStatus = 'ACTIVE';
      if (l.isRevoked) status = 'REVOKED';
      else if (l.expiresAt && l.expiresAt < now) status = 'EXPIRED';
      else if (l.maxUses !== null && l.accessCount >= l.maxUses) status = 'LIMIT_REACHED';

      return {
        id: l.id,
        token: l.token,
        url: `${baseUrl}/share/${l.token}`,
        fileId: l.fileId,
        folderId: l.folderId,
        fileName: l.file?.name,
        folderName: l.folder?.name,
        fileSize: l.file ? Number(l.file.size) : undefined,
        mimeType: l.file?.mimeType,
        createdById: l.createdById,
        createdByName: l.createdBy?.name || l.createdBy?.email,
        isPasswordProtected: l.isPasswordProtected,
        expiresAt: l.expiresAt ? l.expiresAt.toISOString() : null,
        allowDownload: l.allowDownload,
        permission: l.permission as SharePermission,
        accessCount: l.accessCount,
        maxUses: l.maxUses,
        isRevoked: l.isRevoked,
        revokedAt: l.revokedAt ? l.revokedAt.toISOString() : null,
        status,
        createdAt: l.createdAt.toISOString(),
      };
    });

    // 2. User shares created by me
    const createdShares = await prisma.userShare.findMany({
      where: { ownerId: userId },
      include: {
        file: true,
        folder: true,
        owner: { select: { id: true, name: true, email: true } },
        recipient: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const createdShareDetails: UserShareDetail[] = createdShares.map((s) => ({
      id: s.id,
      fileId: s.fileId,
      folderId: s.folderId,
      itemName: s.file?.name || s.folder?.name || 'Unknown item',
      itemType: s.fileId ? 'file' : 'folder',
      fileSize: s.file ? Number(s.file.size) : undefined,
      mimeType: s.file?.mimeType,
      ownerId: s.owner.id,
      ownerName: s.owner.name || s.owner.email,
      ownerEmail: s.owner.email,
      recipientId: s.recipient.id,
      recipientName: s.recipient.name || s.recipient.email,
      recipientEmail: s.recipient.email,
      permission: s.permission as SharePermission,
      status: s.status as any,
      expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    // 3. User shares with me (ACCEPTED)
    const receivedShares = await prisma.userShare.findMany({
      where: { recipientId: userId, status: 'ACCEPTED' },
      include: {
        file: true,
        folder: true,
        owner: { select: { id: true, name: true, email: true } },
        recipient: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const receivedShareDetails: UserShareDetail[] = receivedShares.map((s) => ({
      id: s.id,
      fileId: s.fileId,
      folderId: s.folderId,
      itemName: s.file?.name || s.folder?.name || 'Unknown item',
      itemType: s.fileId ? 'file' : 'folder',
      fileSize: s.file ? Number(s.file.size) : undefined,
      mimeType: s.file?.mimeType,
      ownerId: s.owner.id,
      ownerName: s.owner.name || s.owner.email,
      ownerEmail: s.owner.email,
      recipientId: s.recipient.id,
      recipientName: s.recipient.name || s.recipient.email,
      recipientEmail: s.recipient.email,
      permission: s.permission as SharePermission,
      status: s.status as any,
      expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    // 4. Pending Invitations
    const pending = await prisma.userShare.findMany({
      where: { recipientId: userId, status: 'PENDING' },
      include: {
        file: true,
        folder: true,
        owner: { select: { id: true, name: true, email: true } },
        recipient: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const pendingDetails: UserShareDetail[] = pending.map((s) => ({
      id: s.id,
      fileId: s.fileId,
      folderId: s.folderId,
      itemName: s.file?.name || s.folder?.name || 'Unknown item',
      itemType: s.fileId ? 'file' : 'folder',
      fileSize: s.file ? Number(s.file.size) : undefined,
      mimeType: s.file?.mimeType,
      ownerId: s.owner.id,
      ownerName: s.owner.name || s.owner.email,
      ownerEmail: s.owner.email,
      recipientId: s.recipient.id,
      recipientName: s.recipient.name || s.recipient.email,
      recipientEmail: s.recipient.email,
      permission: s.permission as SharePermission,
      status: s.status as any,
      expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    // 5. Recent Activity Logs for user's files/links
    const userFileIds = (
      await prisma.fileItem.findMany({
        where: { userId, deletedAt: null },
        select: { id: true },
      })
    ).map((f) => f.id);

    const userLinkIds = links.map((l) => l.id);

    const activity = await prisma.shareAccessLog.findMany({
      where: {
        OR: [
          { shareLinkId: { in: userLinkIds } },
          { fileId: { in: userFileIds } },
          { userId },
        ],
      },
      include: {
        shareLink: { include: { file: true, folder: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const activityDetails: ShareAccessLogDetail[] = activity.map((a) => ({
      id: a.id,
      shareLinkId: a.shareLinkId,
      userShareId: a.userShareId,
      fileId: a.fileId,
      folderId: a.folderId,
      itemName: a.shareLink?.file?.name || a.shareLink?.folder?.name || undefined,
      userId: a.userId,
      userName: a.userId ? 'Authenticated User' : 'Anonymous Guest',
      action: a.action as any,
      ipAddress: a.ipAddress ? (a.ipAddress.length > 7 ? '***' + a.ipAddress.slice(-6) : a.ipAddress) : null,
      userAgent: a.userAgent ? (a.userAgent.includes('Chrome') ? 'Chrome' : a.userAgent.slice(0, 20)) : null,
      createdAt: a.createdAt.toISOString(),
    }));

    return {
      sharedByMe: {
        links: linkDetails,
        userShares: createdShareDetails,
      },
      sharedWithMe: receivedShareDetails,
      pendingInvitations: pendingDetails,
      recentActivity: activityDetails,
    };
  }
}
