/**
 * NexaVault Secure Sharing and Collaboration Types
 */

export type SharePermission = 'VIEW' | 'DOWNLOAD' | 'EDIT' | 'MANAGE';

export type UserShareStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED';

export type ShareLinkStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'LIMIT_REACHED';

export interface CreateShareLinkDTO {
  fileId?: string;
  folderId?: string;
  password?: string;
  expiresInDays?: number;
  allowDownload?: boolean;
  permission?: SharePermission;
  maxUses?: number;
}

export interface UpdateShareLinkDTO {
  password?: string | null;
  expiresInDays?: number | null;
  allowDownload?: boolean;
  permission?: SharePermission;
  maxUses?: number | null;
  isRevoked?: boolean;
}

export interface CreateUserShareDTO {
  fileId?: string;
  folderId?: string;
  recipientEmail: string;
  permission: SharePermission;
  expiresInDays?: number;
}

export interface ShareLinkDetail {
  id: string;
  token: string;
  url: string;
  fileId: string | null;
  folderId: string | null;
  fileName?: string;
  folderName?: string;
  fileSize?: number;
  mimeType?: string;
  createdById: string;
  createdByName?: string;
  isPasswordProtected: boolean;
  expiresAt: string | null;
  allowDownload: boolean;
  permission: SharePermission;
  accessCount: number;
  maxUses: number | null;
  isRevoked: boolean;
  revokedAt: string | null;
  status: ShareLinkStatus;
  createdAt: string;
}

export interface UserShareDetail {
  id: string;
  fileId: string | null;
  folderId: string | null;
  itemName: string;
  itemType: 'file' | 'folder';
  fileSize?: number;
  mimeType?: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  permission: SharePermission;
  status: UserShareStatus;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShareAccessLogDetail {
  id: string;
  shareLinkId: string | null;
  userShareId: string | null;
  fileId: string | null;
  folderId: string | null;
  itemName?: string;
  userId: string | null;
  userName?: string;
  action: 'VIEW' | 'DOWNLOAD' | 'EDIT' | 'COMMENT' | 'FAILED_PASSWORD';
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface FileCommentDetail {
  id: string;
  fileId: string;
  userId: string;
  userName: string;
  userEmail: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  isOwner: boolean;
}

export interface SharingDashboardData {
  sharedByMe: {
    links: ShareLinkDetail[];
    userShares: UserShareDetail[];
  };
  sharedWithMe: UserShareDetail[];
  pendingInvitations: UserShareDetail[];
  recentActivity: ShareAccessLogDetail[];
}
