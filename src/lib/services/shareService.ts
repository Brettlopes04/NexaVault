import crypto from 'crypto';
import prisma from '../prisma';
import { comparePassword, hashPassword } from '../auth';

export class ShareService {
  /** Generate secure ShareLink token */
  static generateToken(): string {
    return crypto.randomBytes(16).toString('hex');
  }

  /** Create a share link for file or folder */
  static async createShareLink(params: {
    userId: string;
    fileId?: string;
    folderId?: string;
    password?: string;
    expiresInDays?: number;
    allowDownload?: boolean;
  }) {
    const { userId, fileId, folderId, password, expiresInDays, allowDownload = true } = params;

    const token = this.generateToken();
    let passwordHash: string | null = null;
    let expiresAt: Date | null = null;

    if (password && password.trim().length > 0) {
      passwordHash = await hashPassword(password);
    }

    if (expiresInDays && expiresInDays > 0) {
      expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    }

    const shareLink = await prisma.shareLink.create({
      data: {
        token,
        fileId: fileId || null,
        folderId: folderId || null,
        createdById: userId,
        isPasswordProtected: !!passwordHash,
        passwordHash,
        expiresAt,
        allowDownload,
      },
      include: {
        file: true,
        folder: true,
      },
    });

    return shareLink;
  }

  /** Access share link by token */
  static async getShareLinkData(token: string, password?: string) {
    const link = await prisma.shareLink.findUnique({
      where: { token },
      include: {
        file: {
          include: {
            physicalObject: true,
            photoMetadata: true,
          },
        },
        folder: {
          include: {
            files: true,
            children: true,
          },
        },
      },
    });

    if (!link) {
      throw new Error('Share link not found or invalid');
    }

    if (link.expiresAt && link.expiresAt < new Date()) {
      throw new Error('Share link has expired');
    }

    if (link.isPasswordProtected) {
      if (!password) {
        return { isPasswordRequired: true, token: link.token };
      }
      const isMatch = await comparePassword(password, link.passwordHash || '');
      if (!isMatch) {
        throw new Error('Invalid password for share link');
      }
    }

    // Increment access count
    await prisma.shareLink.update({
      where: { id: link.id },
      data: { accessCount: { increment: 1 } },
    });

    return {
      isPasswordRequired: false,
      link: {
        id: link.id,
        token: link.token,
        allowDownload: link.allowDownload,
        file: link.file
          ? {
              ...link.file,
              size: Number(link.file.size),
            }
          : null,
        folder: link.folder,
        createdAt: link.createdAt,
      },
    };
  }
}
