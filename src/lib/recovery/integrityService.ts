/**
 * NexaVault File Recovery Center - Storage & Integrity Verification Service
 * Audits storage blobs, verifies cryptographic content hashes, and detects orphaned/corrupted files.
 */

import crypto from 'crypto';
import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { StorageIntegrityReport, IntegrityAnomaly } from './types';

export class IntegrityService {
  /**
   * Run end-to-end storage and metadata integrity audit
   */
  static async runIntegrityScan(userId: string): Promise<StorageIntegrityReport> {
    const files = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      include: {
        physicalObject: true,
        folder: { select: { name: true } },
      },
    });

    const storage = getStorageProvider();
    const anomalies: IntegrityAnomaly[] = [];
    let healthyCount = 0;
    let missingBlobs = 0;
    let hashMismatch = 0;

    for (const file of files) {
      if (!file.physicalObject) {
        anomalies.push({
          fileId: file.id,
          fileName: file.name,
          issue: 'MISSING_BLOB',
          details: 'FileItem has no associated PhysicalObject record in database.',
        });
        missingBlobs++;
        continue;
      }

      const storageKey = file.physicalObject.storageKey;
      let buffer: Buffer | null = null;

      try {
        buffer = await storage.download(storageKey);
      } catch (err: any) {
        anomalies.push({
          fileId: file.id,
          fileName: file.name,
          issue: 'MISSING_BLOB',
          storageKey,
          details: `Physical blob could not be retrieved from storage provider: ${err.message || 'File not found'}`,
        });
        missingBlobs++;
        continue;
      }

      if (!buffer || buffer.length === 0) {
        anomalies.push({
          fileId: file.id,
          fileName: file.name,
          issue: 'ZERO_BYTE_CORRUPTION',
          storageKey,
          details: 'Physical object buffer returned 0 bytes (potential incomplete upload).',
        });
        missingBlobs++;
        continue;
      }

      // Cryptographic SHA-256 verification
      const computedHash = crypto.createHash('sha256').update(buffer).digest('hex');
      const expectedHash = file.physicalObject.contentHash;

      if (computedHash.toLowerCase() !== expectedHash.toLowerCase()) {
        anomalies.push({
          fileId: file.id,
          fileName: file.name,
          issue: 'HASH_MISMATCH',
          expectedHash,
          actualHash: computedHash,
          storageKey,
          details: `Cryptographic SHA-256 mismatch: Expected ${expectedHash.slice(0, 10)}... but computed ${computedHash.slice(0, 10)}...`,
        });
        hashMismatch++;
        continue;
      }

      healthyCount++;
    }

    // Check for orphaned objects
    const orphanedList = await prisma.physicalObject.findMany({
      where: {
        files: { none: {} },
        versions: { none: {} },
      },
      select: { id: true, storageKey: true },
    });

    const orphanedCount = orphanedList.length;

    const status = anomalies.length === 0 ? 'COMPLETED' : 'WARNING';

    // Persist audit report to database
    const savedLog = await prisma.storageIntegrityLog.create({
      data: {
        userId,
        scannedFiles: files.length,
        healthyFiles: healthyCount,
        missingBlobs,
        hashMismatch,
        orphanedObjects: orphanedCount,
        status,
        details: JSON.stringify(anomalies),
      },
    });

    return {
      id: savedLog.id,
      scannedFiles: files.length,
      healthyFiles: healthyCount,
      missingBlobs,
      hashMismatch,
      orphanedObjects: orphanedCount,
      status,
      anomalies,
      createdAt: savedLog.createdAt.toISOString(),
    };
  }

  /**
   * Get latest integrity scan report
   */
  static async getLatestReport(userId: string): Promise<StorageIntegrityReport | null> {
    const log = await prisma.storageIntegrityLog.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!log) return null;

    let anomalies: IntegrityAnomaly[] = [];
    try {
      if (log.details) anomalies = JSON.parse(log.details);
    } catch {}

    return {
      id: log.id,
      scannedFiles: log.scannedFiles,
      healthyFiles: log.healthyFiles,
      missingBlobs: log.missingBlobs,
      hashMismatch: log.hashMismatch,
      orphanedObjects: log.orphanedObjects,
      status: log.status as any,
      anomalies,
      createdAt: log.createdAt.toISOString(),
    };
  }
}
