/**
 * NexaVault Security and Privacy Center Types
 */

export type SecurityStatusLevel = 'SECURE' | 'OPTIMAL' | 'WARNING' | 'ATTENTION_NEEDED';

export interface SecurityCheckItem {
  id: string;
  category: 'AUTHENTICATION' | 'SESSIONS' | 'VAULT' | 'SHARING' | 'STORAGE' | 'BACKUP' | 'DEPENDENCIES';
  title: string;
  status: SecurityStatusLevel;
  details: string;
  lastVerifiedAt: string;
  actionLabel?: string;
  actionTab?: string;
}

export interface SessionDetail {
  id: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  browser: string;
  os: string;
  ipAddress: string;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
  isRevoked: boolean;
}

export interface SecurityAuditLogItem {
  id: string;
  eventType: string;
  details: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface SecurityRecommendation {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  title: string;
  rationale: string;
  evidence: string;
  suggestedAction: string;
  actionTab: string;
}

export interface PasswordHealthSummary {
  totalLogins: number;
  weakCount: number;
  reusedCount: number;
  missing2FACount: number;
  lastAnalyzedAt: string;
}

export interface BackupIntegrityStatus {
  lastIntegrityAuditAt: string | null;
  healthyFilesCount: number;
  corruptedBlobsCount: number;
  missingBlobsCount: number;
  backupVerificationStatus: 'VERIFIED' | 'NEEDS_AUDIT' | 'CORRUPTION_DETECTED';
  backupProvider: string;
}

export interface AccountRecoveryStatus {
  isConfigured: boolean;
  recoveryMethod: 'RECOVERY_KEY' | 'MASTER_PASSWORD_ONLY';
  lastVerifiedAt: string;
}

export interface DependencyAdvisoryStatus {
  scannedDependenciesCount: number;
  vulnerabilityCount: number;
  frameworkVersion: string;
  status: 'CURRENT' | 'ADVISORY_DETECTED';
  lastCheckedAt: string;
}

export interface PrivacySettingsDTO {
  sessionTimeoutDays: number;
  clipboardClearSeconds: number;
  autoLockMinutes: number;
  allowAiProcessing: boolean;
  allowDocumentIndexing: boolean;
  allowTelemetry: boolean;
}

export interface SecurityOverviewData {
  checks: SecurityCheckItem[];
  activeSessions: SessionDetail[];
  failedAuthCount24h: number;
  passwordHealth: PasswordHealthSummary;
  backupIntegrity: BackupIntegrityStatus;
  recoveryStatus: AccountRecoveryStatus;
  dependencyStatus: DependencyAdvisoryStatus;
  recommendations: SecurityRecommendation[];
  privacySettings: PrivacySettingsDTO;
  sharingRisks: {
    totalActiveLinks: number;
    unpasswordedLinks: number;
    indefiniteLinks: number;
  };
}
