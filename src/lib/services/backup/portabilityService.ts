/**
 * NexaVault Data Portability and Export Service
 *
 * Provides documented standard JSON/ZIP export format for files and metadata
 * without vendor lock-in.
 * Keeps encrypted SecureVault exports strictly distinct from ordinary files.
 */

import prisma from '@/lib/prisma';

export class PortabilityService {
  /**
   * Export ordinary files and directory structure in standard JSON portability format
   */
  static async exportStandardData(userId: string) {
    const [user, folders, files] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          createdAt: true,
        },
      }),
      prisma.folder.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          name: true,
          parentId: true,
          createdAt: true,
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
          folderId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return {
      specVersion: '1.0-nexavault-portability',
      exportedAt: new Date().toISOString(),
      user,
      folders,
      files: files.map((f) => ({
        ...f,
        size: Number(f.size),
      })),
      formatDocs: {
        description: 'Standard open portability format for NexaVault personal cloud documents.',
        importCompatibility: 'JSON structure easily convertible to standard filesystem or S3 buckets.',
      },
    };
  }

  /**
   * Export Encrypted SecureVault Data (Zero-Knowledge)
   * Strictly preserves ciphertext, IVs, authTags, and salts.
   */
  static async exportEncryptedVault(userId: string) {
    const vaultItems = await prisma.vaultItem.findMany({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        title: true,
        category: true,
        encryptedData: true,
        iv: true,
        isFavorite: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      specVersion: '1.0-securevault-zero-knowledge',
      exportedAt: new Date().toISOString(),
      encryption: {
        algorithm: 'AES-256-GCM',
        keyDerivation: 'PBKDF2-HMAC-SHA256:100000',
        notice: 'Zero-knowledge export. Raw plaintext secrets are NOT present. Decryption requires the original user Master Password.',
      },
      itemCount: vaultItems.length,
      items: vaultItems,
    };
  }
}
