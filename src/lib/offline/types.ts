/**
 * NexaVault Offline-First & Resilient Synchronization Types
 */

export type NetworkStatus = 'ONLINE' | 'OFFLINE' | 'SYNCING';

export type OfflineActionType =
  | 'UPLOAD_FILE'
  | 'RENAME_FILE'
  | 'MOVE_FILE'
  | 'DELETE_FILE'
  | 'APPLY_TAG'
  | 'CREATE_FOLDER'
  | 'CREATE_VAULT_ITEM'
  | 'SAVE_NOTE'
  | 'DELETE_NOTE';

export type OfflineActionStatus = 'PENDING' | 'SYNCING' | 'COMPLETED' | 'FAILED' | 'CONFLICT';

export interface CachedNoteItem {
  id: string;
  note: any; // NoteItemData
  version: number;
  cachedAt: number;
  isDirty?: boolean;
}

export interface CachedFileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  extension: string;
  category: string;
  tags?: string | null;
  folderId?: string | null;
  folderPath?: string;
  cachedAt: number;
  versionNumber: number;
  isPinnedOffline: boolean;
  contentBase64?: string; // Encrypted or raw data URL
  contentHash?: string;
}

export interface OfflineAction {
  id: string;
  type: OfflineActionType;
  payload: any;
  fileBlob?: Blob;
  fileName?: string;
  idempotencyKey: string;
  createdAt: number;
  retryCount: number;
  maxRetries: number;
  status: OfflineActionStatus;
  error?: string;
  lastAttemptAt?: number;
}

export interface ConflictItem {
  id: string;
  actionId: string;
  targetFileId?: string;
  fileName: string;
  type: 'FILE_MODIFIED' | 'FILE_DELETED_ON_SERVER' | 'CONCURRENT_EDIT';
  localData: any;
  serverData: any;
  detectedAt: number;
  status: 'UNRESOLVED' | 'RESOLVED';
  resolution?: 'LOCAL' | 'SERVER' | 'BOTH';
}

export interface SyncStats {
  isOnline: boolean;
  status: NetworkStatus;
  lastSuccessfulSyncAt: number | null;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  cachedFilesCount: number;
  cachedBytesTotal: number;
}
