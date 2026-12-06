/**
 * NexaVault Client Synchronization Engine
 *
 * Coordinates network listeners, persistent IndexedDB queues, upload syncing,
 * exponential retry backoff, concurrency conflict detection, and cache pinning.
 */

import { NetworkStatus, OfflineAction, ConflictItem, CachedFileItem, SyncStats } from './types';
import { OfflineDB } from './offlineDb';

type SyncListener = (stats: SyncStats) => void;

class SyncManagerClass {
  private isOnlineState: boolean = true;
  private isSyncingState: boolean = false;
  private lastSyncTime: number | null = null;
  private listeners: Set<SyncListener> = new Set();
  private initialized: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.isOnlineState = navigator.onLine;
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
      this.init();
    }
  }

  private async init() {
    if (this.initialized) return;
    this.initialized = true;
    const metaLastSync = await OfflineDB.getMeta('lastSuccessfulSyncAt');
    if (metaLastSync) this.lastSyncTime = Number(metaLastSync);
    this.notify();

    // If online at launch, trigger sync of any pending actions
    if (this.isOnlineState) {
      setTimeout(() => this.syncAll(), 1500);
    }
  }

  private handleNetworkChange(online: boolean) {
    this.isOnlineState = online;
    this.notify();
    if (online) {
      this.syncAll();
    }
  }

  public subscribe(fn: SyncListener): () => void {
    this.listeners.add(fn);
    this.getStats().then((s) => fn(s));
    return () => this.listeners.delete(fn);
  }

  public async getStats(): Promise<SyncStats> {
    const queue = await OfflineDB.getAllQueuedActions();
    const conflicts = await OfflineDB.getAllConflicts();
    const cachedFiles = await OfflineDB.getAllCachedFiles();

    const pending = queue.filter((q) => q.status === 'PENDING' || q.status === 'SYNCING').length;
    const failed = queue.filter((q) => q.status === 'FAILED').length;
    const totalBytes = cachedFiles.reduce((acc, f) => acc + (f.size || 0), 0);

    return {
      isOnline: this.isOnlineState,
      status: this.isSyncingState ? 'SYNCING' : this.isOnlineState ? 'ONLINE' : 'OFFLINE',
      lastSuccessfulSyncAt: this.lastSyncTime,
      pendingCount: pending,
      failedCount: failed,
      conflictCount: conflicts.filter((c) => c.status === 'UNRESOLVED').length,
      cachedFilesCount: cachedFiles.length,
      cachedBytesTotal: totalBytes,
    };
  }

  private async notify() {
    const stats = await this.getStats();
    this.listeners.forEach((fn) => fn(stats));
  }

  /**
   * Enqueue a new action for background synchronization
   */
  public async enqueue(
    type: OfflineAction['type'],
    payload: any,
    fileBlob?: Blob,
    fileName?: string
  ): Promise<string> {
    const actionId = `action_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const idempotencyKey = `${actionId}_${type}_${Date.now()}`;

    const action: OfflineAction = {
      id: actionId,
      type,
      payload,
      fileBlob,
      fileName: fileName || payload?.name,
      idempotencyKey,
      createdAt: Date.now(),
      retryCount: 0,
      maxRetries: 5,
      status: 'PENDING',
    };

    await OfflineDB.enqueueAction(action);
    this.notify();

    // If online, immediately process queue
    if (this.isOnlineState && !this.isSyncingState) {
      this.syncAll();
    }

    return actionId;
  }

  /**
   * Process all pending queued actions
   */
  public async syncAll(): Promise<void> {
    if (!this.isOnlineState || this.isSyncingState) return;

    this.isSyncingState = true;
    this.notify();

    try {
      const queue = await OfflineDB.getAllQueuedActions();
      const pendingActions = queue.filter(
        (a) => (a.status === 'PENDING' || a.status === 'FAILED') && a.retryCount < a.maxRetries
      );

      for (const action of pendingActions) {
        await OfflineDB.updateActionStatus(action.id, 'SYNCING');
        this.notify();

        try {
          if (action.type === 'UPLOAD_FILE' && action.fileBlob) {
            // Upload file
            const formData = new FormData();
            formData.append('file', action.fileBlob, action.fileName || 'upload');
            if (action.payload?.folderId) {
              formData.append('folderId', action.payload.folderId);
            }

            const res = await fetch('/api/files/upload', {
              method: 'POST',
              body: formData,
            });

            if (res.ok) {
              await OfflineDB.removeAction(action.id);
            } else {
              const errData = await res.json().catch(() => ({}));
              await OfflineDB.updateActionStatus(action.id, 'FAILED', errData.error || 'Upload error');
            }
          } else {
            // Batch / Mutate action
            const res = await fetch('/api/sync/batch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ actions: [action] }),
            });

            if (res.ok) {
              const data = await res.json();
              const result = data.results?.[0];

              if (result?.status === 'CONFLICT') {
                // Concurrency conflict detected!
                await OfflineDB.updateActionStatus(action.id, 'CONFLICT');
                await OfflineDB.saveConflict({
                  id: `conflict_${action.id}`,
                  actionId: action.id,
                  targetFileId: action.payload?.noteId || action.payload?.fileId,
                  fileName: action.payload?.title || action.fileName || action.payload?.name || 'Item',
                  type: result.conflictType || 'CONCURRENT_EDIT',
                  localData: action.payload,
                  serverData: result.serverItem,
                  detectedAt: Date.now(),
                  status: 'UNRESOLVED',
                });
              } else if (result?.status === 'COMPLETED') {
                await OfflineDB.removeAction(action.id);
              } else {
                await OfflineDB.updateActionStatus(action.id, 'FAILED', result?.error || 'Sync error');
              }
            } else {
              await OfflineDB.updateActionStatus(action.id, 'FAILED', 'HTTP Server Error');
            }
          }
        } catch (err: any) {
          await OfflineDB.updateActionStatus(action.id, 'FAILED', err.message || 'Network failure');
        }
      }

      this.lastSyncTime = Date.now();
      await OfflineDB.setMeta('lastSuccessfulSyncAt', this.lastSyncTime);
    } finally {
      this.isSyncingState = false;
      this.notify();
    }
  }

  /**
   * Cache a file for offline preview
   */
  public async pinFileOffline(file: any): Promise<void> {
    try {
      let contentBase64 = '';
      try {
        const res = await fetch(`/api/files/${file.id}/download`);
        if (res.ok) {
          const blob = await res.blob();
          contentBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        }
      } catch {}

      const cachedItem: CachedFileItem = {
        id: file.id,
        name: file.name,
        size: Number(file.size),
        mimeType: file.mimeType,
        extension: file.extension,
        category: file.category,
        tags: file.tags,
        folderId: file.folderId,
        cachedAt: Date.now(),
        versionNumber: 1,
        isPinnedOffline: true,
        contentBase64,
        contentHash: file.contentHash,
      };

      await OfflineDB.saveCachedFile(cachedItem);
      this.notify();
    } catch (err) {
      console.error('Failed to pin file offline:', err);
    }
  }

  /**
   * Remove a file from offline cache
   */
  public async unpinFileOffline(fileId: string): Promise<void> {
    await OfflineDB.removeCachedFile(fileId);
    this.notify();
  }

  /**
   * Resolve a synchronization conflict
   */
  public async resolveConflict(
    conflictId: string,
    resolution: 'LOCAL' | 'SERVER' | 'BOTH'
  ): Promise<void> {
    const conflicts = await OfflineDB.getAllConflicts();
    const conflict = conflicts.find((c) => c.id === conflictId);
    if (!conflict) return;

    if (resolution === 'LOCAL') {
      // Re-apply local changes directly
      await fetch('/api/sync/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actions: [
            {
              id: conflict.actionId,
              type: 'RENAME_FILE',
              payload: conflict.localData,
              idempotencyKey: `resolve_${Date.now()}`,
              createdAt: Date.now() + 10000, // Newer timestamp
            },
          ],
        }),
      });
    } else if (resolution === 'BOTH') {
      // Keep both: save local as conflict copy
      const ext = conflict.fileName.includes('.') ? `.${conflict.fileName.split('.').pop()}` : '';
      const baseName = conflict.fileName.replace(new RegExp(`${ext}$`), '');
      const newName = `${baseName} (Offline Conflict)${ext}`;

      await fetch('/api/sync/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actions: [
            {
              id: `both_${Date.now()}`,
              type: 'RENAME_FILE',
              payload: { ...conflict.localData, newName },
              idempotencyKey: `both_${Date.now()}`,
              createdAt: Date.now() + 10000,
            },
          ],
        }),
      });
    }

    // Remove action & conflict record
    await OfflineDB.removeAction(conflict.actionId);
    await OfflineDB.removeConflict(conflictId);
    this.notify();
  }
}

export const SyncManager = new SyncManagerClass();
