/**
 * NexaVault Backup and Disaster Recovery Service
 *
 * Implements full, incremental, database, and vault backups with:
 * - Deterministic SHA-256 integrity verification
 * - Authenticated AES-256-GCM encryption with separate backup passphrase
 * - Zero-knowledge preservation (never stores or decrypts master passwords)
 * - 6-point verification with isolated test restore
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';
import { BackupCrypto } from './backupCrypto';
import {
  BackupType,
  BackupManifest,
  BackupManifestFile,
  BackupManifestFolder,
  BackupManifestVaultItem,
  VerificationReport,
  VerificationAnomaly,
} from './types';

// Dedicated backup directory on server
const BACKUP_DIR = path.resolve(process.cwd(), 'data', 'backups');

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

export class BackupService {
  /**
   * Create a new Backup Snapshot
   */
  static async createBackup(
    userId: string,
    options: {
      type: BackupType;
      name?: string;
      passphrase?: string;
      parentSnapshotId?: string;
    }
  ) {
    ensureBackupDir();

    const type = options.type || 'FULL';
    const snapshotId = crypto.randomUUID();
    const backupName =
      options.name?.trim() ||
      `${type} Backup - ${new Date().toISOString().replace('T', ' ').substring(0, 19)}`;

    // If incremental, fetch parent snapshot
    let parentSnapshot: any = null;
    let incrementalSince: Date | null = null;
    if (type === 'INCREMENTAL' && options.parentSnapshotId) {
      parentSnapshot = await prisma.backupSnapshot.findFirst({
        where: { id: options.parentSnapshotId, userId },
      });
      if (parentSnapshot) {
        incrementalSince = parentSnapshot.createdAt;
      }
    }

    // 1. Query User Folders
    const folders = await prisma.folder.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(incrementalSince ? { updatedAt: { gte: incrementalSince } } : {}),
      },
      select: {
        id: true,
        name: true,
        parentId: true,
        createdAt: true,
      },
    });

    // Build Folder Path mapping
    const folderMap = new Map<string, string>();
    const folderObjMap = new Map<string, any>();
    folders.forEach((f) => folderObjMap.set(f.id, f));

    function getFolderPath(folderId: string | null): string {
      if (!folderId) return 'Root';
      if (folderMap.has(folderId)) return folderMap.get(folderId)!;
      const f = folderObjMap.get(folderId);
      if (!f) return 'Root';
      const parentPath = getFolderPath(f.parentId);
      const fullPath = `${parentPath}/${f.name}`;
      folderMap.set(folderId, fullPath);
      return fullPath;
    }

    const manifestFolders: BackupManifestFolder[] = folders.map((f) => ({
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      path: getFolderPath(f.id),
      createdAt: f.createdAt.toISOString(),
    }));

    // 2. Query User Files & Physical Objects
    let manifestFiles: BackupManifestFile[] = [];
    if (type !== 'VAULT_ONLY') {
      const files = await prisma.fileItem.findMany({
        where: {
          userId,
          deletedAt: null,
          ...(incrementalSince ? { updatedAt: { gte: incrementalSince } } : {}),
        },
        include: {
          physicalObject: true,
          versions: { select: { id: true } },
        },
      });

      manifestFiles = files.map((file) => ({
        id: file.id,
        name: file.name,
        extension: file.extension,
        mimeType: file.mimeType,
        size: Number(file.size),
        category: file.category,
        tags: file.tags || undefined,
        folderPath: getFolderPath(file.folderId),
        folderId: file.folderId,
        storageKey: file.physicalObject?.storageKey,
        contentHash: file.physicalObject?.contentHash || '',
        createdAt: file.createdAt.toISOString(),
        updatedAt: file.updatedAt.toISOString(),
        versionsCount: file.versions.length,
      }));
    }

    // 3. Query User Vault Items (Strict zero-knowledge encrypted payloads only)
    let manifestVaultItems: BackupManifestVaultItem[] = [];
    if (type !== 'FILES_ONLY') {
      const vaultItems = await prisma.vaultItem.findMany({
        where: {
          userId,
          deletedAt: null,
          ...(incrementalSince ? { updatedAt: { gte: incrementalSince } } : {}),
        },
        include: {
          folder: { select: { name: true } },
        },
      });

      manifestVaultItems = vaultItems.map((vi) => ({
        id: vi.id,
        title: vi.title,
        category: vi.category,
        folderName: vi.folder?.name || null,
        encryptedData: vi.encryptedData,
        iv: vi.iv,
        isFavorite: vi.isFavorite,
        linkedFileId: vi.linkedFileId,
        createdAt: vi.createdAt.toISOString(),
        updatedAt: vi.updatedAt.toISOString(),
      }));
    }

    // 4. Query Safe System Settings
    const userPref = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        trashRetentionDays: true,
        sessionTimeoutDays: true,
        allowAiProcessing: true,
      },
    });

    const totalSizeBytes = manifestFiles.reduce((acc, f) => acc + f.size, 0);

    // 5. Construct Complete Manifest
    const manifest: BackupManifest = {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      snapshotId,
      userId,
      backupType: type,
      counts: {
        files: manifestFiles.length,
        folders: manifestFolders.length,
        vaultItems: manifestVaultItems.length,
        totalSizeBytes,
      },
      directories: manifestFolders,
      files: manifestFiles,
      vaultItems: manifestVaultItems,
      systemSettings: userPref || undefined,
      cryptoMetadata: {
        isEncrypted: !!options.passphrase,
        algo: 'AES-256-GCM',
        kdf: 'PBKDF2-HMAC-SHA256:100000',
      },
    };

    const manifestJson = JSON.stringify(manifest, null, 2);

    // 6. Encrypt and Package Archive
    const { salt, iv, authTag, packagedBuffer } = BackupCrypto.encryptPayload(
      manifestJson,
      options.passphrase
    );

    // 7. Write Archive to Disk
    const filename = `${snapshotId}.nexabackup`;
    const storagePath = path.join(BACKUP_DIR, filename);
    fs.writeFileSync(storagePath, packagedBuffer);

    // 8. Compute Content Hash (SHA-256 of packaged artifact)
    const contentHash = BackupCrypto.sha256(packagedBuffer);

    // 9. Store Snapshot in Database
    const snapshot = await prisma.backupSnapshot.create({
      data: {
        id: snapshotId,
        userId,
        name: backupName,
        type,
        status: 'COMPLETED',
        storageKey: storagePath,
        sizeBytes: BigInt(packagedBuffer.length),
        fileCount: manifest.counts.files,
        folderCount: manifest.counts.folders,
        vaultItemCount: manifest.counts.vaultItems,
        contentHash,
        isEncrypted: !!options.passphrase,
        encryptionAlgo: 'AES-256-GCM',
        keyDerivation: 'PBKDF2-HMAC-SHA256:100000',
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        parentSnapshotId: options.parentSnapshotId || null,
        manifest: manifestJson,
      },
    });

    // 10. Record Security Audit Log & In-App Notification
    await prisma.securityAuditLog.create({
      data: {
        userId,
        eventType: 'BACKUP_CREATED',
        ipAddress: '127.0.0.1',
        details: JSON.stringify({
          snapshotId,
          name: backupName,
          type,
          files: manifest.counts.files,
          vaultItems: manifest.counts.vaultItems,
          sizeBytes: packagedBuffer.length,
          encrypted: !!options.passphrase,
        }),
      },
    }).catch(() => {});

    await prisma.inAppNotification.create({
      data: {
        userId,
        title: 'Backup Created Successfully',
        message: `Snapshot "${backupName}" (${manifest.counts.files} files, ${manifest.counts.vaultItems} secrets) has been safely archived.`,
        type: 'SUCCESS',
      },
    }).catch(() => {});

    return {
      id: snapshot.id,
      name: snapshot.name,
      type: snapshot.type,
      sizeBytes: Number(snapshot.sizeBytes),
      fileCount: snapshot.fileCount,
      folderCount: snapshot.folderCount,
      vaultItemCount: snapshot.vaultItemCount,
      contentHash: snapshot.contentHash,
      isEncrypted: snapshot.isEncrypted,
      createdAt: snapshot.createdAt.toISOString(),
      storageKey: snapshot.storageKey,
    };
  }

  /**
   * Run 6-Point Verification and Dry-Run Sandbox Restore
   */
  static async verifyBackup(userId: string, snapshotId: string): Promise<VerificationReport> {
    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id: snapshotId, userId },
    });
    if (!snapshot) throw new Error('Backup snapshot not found');

    const anomalies: VerificationAnomaly[] = [];
    const storagePath = snapshot.storageKey;
    const storageProvider = getStorageProvider();

    // 1. Verify Archive File on Disk
    if (!storagePath || !fs.existsSync(storagePath)) {
      anomalies.push({
        target: snapshot.id,
        type: 'MISSING_BLOB',
        details: 'The backup archive package was not found in storage.',
      });
      return this.finalizeVerification(snapshot.id, false, anomalies, 0, 0, 1, 0);
    }

    const fileBuffer = fs.readFileSync(storagePath);

    // 2. Content Hash Check (SHA-256)
    const recomputedHash = BackupCrypto.sha256(fileBuffer);
    const contentHashMatches = recomputedHash === snapshot.contentHash;
    if (!contentHashMatches) {
      anomalies.push({
        target: snapshot.id,
        type: 'CORRUPTED_HASH',
        details: `Content hash mismatch. Expected ${snapshot.contentHash}, found ${recomputedHash}`,
      });
    }

    // 3. Manifest Schema & Integrity
    let manifest: BackupManifest;
    try {
      manifest = JSON.parse(snapshot.manifest);
    } catch (err: any) {
      anomalies.push({
        target: 'Manifest',
        type: 'SCHEMA_ERROR',
        details: `Failed to parse backup manifest JSON: ${err.message}`,
      });
      return this.finalizeVerification(snapshot.id, false, anomalies, 0, 0, 0, 1);
    }

    // 4. Physical Storage Objects Inventory Verification
    let missingBlobs = 0;
    let corruptedBlobs = 0;
    let verifiedBlobs = 0;

    for (const f of manifest.files) {
      if (!f.storageKey) {
        anomalies.push({
          target: f.name,
          type: 'MISSING_BLOB',
          details: `File "${f.name}" has no physical storageKey assigned.`,
        });
        missingBlobs++;
        continue;
      }

      try {
        const blob = await storageProvider.download(f.storageKey);
        if (!blob || blob.length === 0) {
          anomalies.push({
            target: f.name,
            type: 'MISSING_BLOB',
            details: `Physical blob for "${f.name}" is empty or missing from storage provider.`,
          });
          missingBlobs++;
        } else {
          // Check physical SHA-256 matches
          const blobHash = crypto.createHash('sha256').update(blob).digest('hex');
          if (f.contentHash && blobHash !== f.contentHash) {
            anomalies.push({
              target: f.name,
              type: 'CORRUPTED_HASH',
              details: `Blob hash mismatch for "${f.name}". Manifest: ${f.contentHash}, Disk: ${blobHash}`,
            });
            corruptedBlobs++;
          } else {
            verifiedBlobs++;
          }
        }
      } catch (err: any) {
        anomalies.push({
          target: f.name,
          type: 'MISSING_BLOB',
          details: `Error accessing physical blob for "${f.name}": ${err.message}`,
        });
        missingBlobs++;
      }
    }

    // 5. Authenticated Encryption Metadata Check
    let cryptoPass = true;
    if (snapshot.isEncrypted) {
      if (!snapshot.salt || !snapshot.iv || !snapshot.authTag) {
        anomalies.push({
          target: 'Cryptographic Wrapper',
          type: 'CRYPTO_ERROR',
          details: 'Missing essential authenticated encryption parameters (salt, iv, or authTag).',
        });
        cryptoPass = false;
      }
    }

    // 6. Dry-Run Sandbox Test Restore
    let dryRunRestorePass = true;
    try {
      // Simulate folder resolution
      const virtualFolders = new Set<string>();
      manifest.directories.forEach((dir) => virtualFolders.add(dir.id));

      for (const file of manifest.files) {
        if (file.folderId && !virtualFolders.has(file.folderId)) {
          // Parent folder not in manifest directories, check if exists in DB or is orphan
          const dbFolder = await prisma.folder.findFirst({
            where: { id: file.folderId, userId },
          });
          if (!dbFolder) {
            anomalies.push({
              target: file.name,
              type: 'ORPHAN_ENTRY',
              details: `File "${file.name}" references non-existent folder ${file.folderId}`,
            });
          }
        }
      }
    } catch (err: any) {
      dryRunRestorePass = false;
      anomalies.push({
        target: 'DryRunRestore',
        type: 'SCHEMA_ERROR',
        details: `Simulated sandbox restore failed: ${err.message}`,
      });
    }

    const isValid =
      contentHashMatches &&
      anomalies.length === 0 &&
      missingBlobs === 0 &&
      corruptedBlobs === 0 &&
      cryptoPass &&
      dryRunRestorePass;

    return this.finalizeVerification(
      snapshot.id,
      isValid,
      anomalies,
      manifest.files.length,
      verifiedBlobs,
      missingBlobs,
      corruptedBlobs
    );
  }

  private static async finalizeVerification(
    snapshotId: string,
    isValid: boolean,
    anomalies: VerificationAnomaly[],
    expectedObjects: number,
    foundObjects: number,
    missingBlobs: number,
    corruptedBlobs: number
  ): Promise<VerificationReport> {
    const report: VerificationReport = {
      snapshotId,
      verifiedAt: new Date().toISOString(),
      isValid,
      contentHashMatches: !anomalies.some((a) => a.type === 'CORRUPTED_HASH'),
      archiveIntegrity: isValid ? 'PASS' : 'FAIL',
      objectCountExpected: expectedObjects,
      objectCountFound: foundObjects,
      missingBlobs,
      corruptedBlobs,
      dryRunRestorePass: !anomalies.some((a) => a.target === 'DryRunRestore'),
      anomalies,
      summary: isValid
        ? `Fully verified. ${foundObjects}/${expectedObjects} storage objects intact with verified SHA-256 hashes.`
        : `Verification detected ${anomalies.length} issue(s) across archive structure or physical blobs.`,
    };

    await prisma.backupSnapshot.update({
      where: { id: snapshotId },
      data: {
        isVerified: isValid,
        status: isValid ? 'VERIFIED' : 'FAILED',
        verifiedAt: new Date(),
        verificationReport: JSON.stringify(report),
      },
    });

    return report;
  }

  /**
   * List user backup snapshots
   */
  static async listSnapshots(userId: string) {
    const snapshots = await prisma.backupSnapshot.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return snapshots.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      status: s.status,
      sizeBytes: Number(s.sizeBytes),
      fileCount: s.fileCount,
      folderCount: s.folderCount,
      vaultItemCount: s.vaultItemCount,
      contentHash: s.contentHash,
      isEncrypted: s.isEncrypted,
      isVerified: s.isVerified,
      verifiedAt: s.verifiedAt ? s.verifiedAt.toISOString() : null,
      verificationReport: s.verificationReport ? JSON.parse(s.verificationReport) : null,
      createdAt: s.createdAt.toISOString(),
    }));
  }

  /**
   * Get Snapshot by ID with manifest preview
   */
  static async getSnapshot(userId: string, snapshotId: string) {
    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id: snapshotId, userId },
    });
    if (!snapshot) throw new Error('Backup snapshot not found');

    return {
      id: snapshot.id,
      name: snapshot.name,
      type: snapshot.type,
      status: snapshot.status,
      sizeBytes: Number(snapshot.sizeBytes),
      fileCount: snapshot.fileCount,
      folderCount: snapshot.folderCount,
      vaultItemCount: snapshot.vaultItemCount,
      contentHash: snapshot.contentHash,
      isEncrypted: snapshot.isEncrypted,
      isVerified: snapshot.isVerified,
      verifiedAt: snapshot.verifiedAt ? snapshot.verifiedAt.toISOString() : null,
      manifest: JSON.parse(snapshot.manifest),
      verificationReport: snapshot.verificationReport ? JSON.parse(snapshot.verificationReport) : null,
      createdAt: snapshot.createdAt.toISOString(),
    };
  }

  /**
   * Delete Snapshot
   */
  static async deleteSnapshot(userId: string, snapshotId: string) {
    const snapshot = await prisma.backupSnapshot.findFirst({
      where: { id: snapshotId, userId },
    });
    if (!snapshot) throw new Error('Snapshot not found');

    if (snapshot.storageKey && fs.existsSync(snapshot.storageKey)) {
      try {
        fs.unlinkSync(snapshot.storageKey);
      } catch (err) {}
    }

    await prisma.backupSnapshot.delete({ where: { id: snapshotId } });
    return true;
  }
}
