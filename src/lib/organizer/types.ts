/**
 * NexaVault Smart Vault Organizer - Types and Interfaces
 */

export type DuplicateMatchLevel = 'EXACT_HASH' | 'METADATA_CANDIDATE' | 'NEAR_DUPLICATE';

export interface DuplicateFileItem {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  size: number;
  folderId: string | null;
  folderName: string | null;
  folderPath: string;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
  isPreferredCopy: boolean;
  recommendationReason: string;
  tags?: string[];
  category?: string | null;
}

export interface DuplicateGroup {
  groupId: string;
  matchLevel: DuplicateMatchLevel;
  contentHash?: string;
  matchCriteria: string; // e.g. "Identical SHA-256 (e3b0c44...)" or "Same Size (12.4 MB) & Similar Name"
  totalFiles: number;
  individualSize: number;
  reclaimableBytes: number;
  preferredFileId: string;
  files: DuplicateFileItem[];
}

export type SmartFolderField =
  | 'name'
  | 'extension'
  | 'mimeType'
  | 'size'
  | 'category'
  | 'tags'
  | 'isFavorite'
  | 'createdAt'
  | 'updatedAt';

export type SmartFolderOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'
  | 'in';

export interface SmartFolderRule {
  field: SmartFolderField;
  operator: SmartFolderOperator;
  value: any;
}

export interface SmartFolderDefinition {
  id: string;
  userId: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  rules: SmartFolderRule[];
  sortField?: string;
  sortOrder?: 'asc' | 'desc';
  createdAt: string;
  updatedAt: string;
  matchCount?: number;
}

export type OrgSuggestionType = 'MOVE_FOLDER' | 'RENAME' | 'TAG' | 'CATEGORY';

export interface OrgSuggestionItem {
  id: string;
  userId: string;
  fileId: string;
  fileName: string;
  fileExtension: string;
  fileSize: number;
  type: OrgSuggestionType;
  currentValue: string | null;
  suggestedValue: string;
  suggestedTargetFolderId?: string;
  reason: string;
  confidence: number; // 0.0 - 1.0
  status: 'PENDING' | 'APPLIED' | 'DISMISSED' | 'REVERTED';
  appliedAt?: string | null;
  createdAt: string;
}

export interface StorageCategoryBreakdown {
  category: string;
  label: string;
  bytes: number;
  percentage: number;
  fileCount: number;
  color: string;
}

export interface StorageInsights {
  measuredUsedBytes: number;
  storageQuotaBytes: number;
  usagePercentage: number;
  totalFileCount: number;
  totalFolderCount: number;
  duplicateWastedBytes: number;
  duplicateGroupCount: number;
  breakdown: StorageCategoryBreakdown[];
  largestFiles: {
    id: string;
    name: string;
    extension: string;
    size: number;
    folderName: string | null;
    createdAt: string;
  }[];
  recentGrowth: {
    period: string; // e.g. "2026-10"
    bytesAdded: number;
    filesAdded: number;
  }[];
}

export interface CleanupAuditItem {
  id: string;
  userId: string;
  action: 'TRASH_DUPLICATES' | 'APPLY_SUGGESTION' | 'UNDO_SUGGESTION' | 'RESTORE_TRASH';
  details: any;
  revertable: boolean;
  reverted: boolean;
  createdAt: string;
}
