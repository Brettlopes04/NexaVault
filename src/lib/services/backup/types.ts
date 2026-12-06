/**
 * NexaVault Backup and Disaster Recovery Center - Types & Contracts
 */

export type BackupType = 'FULL' | 'INCREMENTAL' | 'DATABASE' | 'VAULT_ONLY' | 'FILES_ONLY';
export type BackupStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'VERIFIED';
export type RestoreScope = 'FULL' | 'FILES_ONLY' | 'VAULT_ONLY' | 'METADATA_ONLY';
export type ConflictStrategy = 'RESTORE_AS_COPY' | 'SKIP' | 'OVERWRITE';
export type ScheduleFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface BackupManifestFile {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  size: number;
  category?: string | null;
  tags?: string | null;
  folderPath: string; // e.g. "Documents/Finance"
  folderId?: string | null;
  storageKey?: string;
  contentHash: string; // SHA-256 of physical content
  createdAt: string;
  updatedAt: string;
  versionsCount: number;
}

export interface BackupManifestVaultItem {
  id: string;
  title: string;
  category: string;
  folderName?: string | null;
  encryptedData: string;
  iv: string;
  isFavorite: boolean;
  linkedFileId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupManifestFolder {
  id: string;
  name: string;
  parentId?: string | null;
  path: string;
  createdAt: string;
}

export interface BackupManifest {
  version: string;
  generatedAt: string;
  snapshotId: string;
  userId: string;
  backupType: BackupType;
  counts: {
    files: number;
    folders: number;
    vaultItems: number;
    totalSizeBytes: number;
  };
  directories: BackupManifestFolder[];
  files: BackupManifestFile[];
  vaultItems: BackupManifestVaultItem[];
  systemSettings?: {
    trashRetentionDays: number;
    sessionTimeoutDays: number;
    allowAiProcessing: boolean;
  };
  cryptoMetadata?: {
    isEncrypted: boolean;
    algo: string;
    kdf: string;
    salt?: string;
    iv?: string;
    authTag?: string;
  };
}

export interface VerificationAnomaly {
  target: string;
  type: 'CORRUPTED_HASH' | 'MISSING_BLOB' | 'SCHEMA_ERROR' | 'CRYPTO_ERROR' | 'ORPHAN_ENTRY';
  details: string;
}

export interface VerificationReport {
  snapshotId: string;
  verifiedAt: string;
  isValid: boolean;
  contentHashMatches: boolean;
  archiveIntegrity: 'PASS' | 'FAIL';
  objectCountExpected: number;
  objectCountFound: number;
  missingBlobs: number;
  corruptedBlobs: number;
  dryRunRestorePass: boolean;
  anomalies: VerificationAnomaly[];
  summary: string;
}

export interface RestorePreviewItem {
  name: string;
  path: string;
  size: number;
  type: 'FILE' | 'FOLDER' | 'VAULT_ITEM';
  conflict: boolean;
  existingId?: string;
}

export interface RestorePreviewReport {
  snapshotId: string;
  backupName: string;
  backupType: string;
  generatedAt: string;
  totalFiles: number;
  totalFolders: number;
  totalVaultItems: number;
  totalSizeBytes: number;
  conflictingFilesCount: number;
  items: RestorePreviewItem[];
}

export interface RestoreExecutionResult {
  restoreLogId: string;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
  scope: RestoreScope;
  conflictStrategy: ConflictStrategy;
  destinationFolder?: string;
  restoredFilesCount: number;
  skippedFilesCount: number;
  failedFilesCount: number;
  restoredVaultCount: number;
  errors: string[];
  durationMs: number;
}
