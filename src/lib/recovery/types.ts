/**
 * NexaVault File Recovery Center - Types and Interfaces
 */

export interface FileVersionItem {
  id: string;
  fileId: string;
  versionNumber: number;
  size: number;
  contentHash: string;
  changeSource: string; // REPLACEMENT | RESTORE | INITIAL | MANUAL
  changeSummary: string | null;
  isCurrent: boolean;
  retentionStatus: string;
  createdAt: string;
  createdByName?: string | null;
}

export interface TrashItemDetail {
  id: string; // TrashRecord id
  fileId: string | null;
  folderId: string | null;
  type: 'file' | 'folder';
  name: string;
  extension?: string;
  mimeType?: string;
  size: number;
  deletedAt: string;
  scheduledPurgeAt: string;
  daysRemaining: number;
  originalParentId: string | null;
  originalParentName: string;
  activeReferences: {
    inAlbums: number;
    inVault: number;
    inShareLinks: number;
  };
}

export interface IntegrityAnomaly {
  fileId: string;
  fileName: string;
  issue: 'MISSING_BLOB' | 'HASH_MISMATCH' | 'ORPHANED_OBJECT' | 'ZERO_BYTE_CORRUPTION';
  expectedHash?: string;
  actualHash?: string;
  storageKey?: string;
  details: string;
}

export interface StorageIntegrityReport {
  id: string;
  scannedFiles: number;
  healthyFiles: number;
  missingBlobs: number;
  hashMismatch: number;
  orphanedObjects: number;
  status: 'COMPLETED' | 'WARNING' | 'FAILED';
  anomalies: IntegrityAnomaly[];
  createdAt: string;
}

export interface RetentionPolicyConfig {
  trashRetentionDays: number;
  autoPurgeEnabled: boolean;
  maxVersionsPerFile: number;
}
