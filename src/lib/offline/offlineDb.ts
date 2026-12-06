/**
 * NexaVault Client-Side IndexedDB Storage Manager
 *
 * Implements persistent storage for offline cached files, pending upload queues,
 * conflict records, and synchronization metadata using standard browser IndexedDB.
 */

import { CachedFileItem, OfflineAction, ConflictItem } from './types';
import { OfflineSecurity } from './offlineSecurity';

const DB_NAME = 'NexaVaultOfflineDB';
const DB_VERSION = 2;

export class OfflineDB {
  private static dbPromise: Promise<IDBDatabase> | null = null;

  private static getDB(): Promise<IDBDatabase> {
    if (typeof window === 'undefined') {
      return Promise.reject(new Error('IndexedDB is only available in browser environments'));
    }

    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = (e: any) => {
          const db = e.target.result as IDBDatabase;

          if (!db.objectStoreNames.contains('cachedFiles')) {
            const fileStore = db.createObjectStore('cachedFiles', { keyPath: 'id' });
            fileStore.createIndex('isPinnedOffline', 'isPinnedOffline', { unique: false });
            fileStore.createIndex('folderId', 'folderId', { unique: false });
          }

          if (!db.objectStoreNames.contains('offlineQueue')) {
            const queueStore = db.createObjectStore('offlineQueue', { keyPath: 'id' });
            queueStore.createIndex('status', 'status', { unique: false });
            queueStore.createIndex('createdAt', 'createdAt', { unique: false });
          }

          if (!db.objectStoreNames.contains('conflicts')) {
            const conflictStore = db.createObjectStore('conflicts', { keyPath: 'id' });
            conflictStore.createIndex('status', 'status', { unique: false });
          }

          if (!db.objectStoreNames.contains('syncMeta')) {
            db.createObjectStore('syncMeta', { keyPath: 'key' });
          }

          if (!db.objectStoreNames.contains('cachedNotes')) {
            const noteStore = db.createObjectStore('cachedNotes', { keyPath: 'id' });
            noteStore.createIndex('version', 'version', { unique: false });
          }
        };

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    return this.dbPromise;
  }

  // ===========================================================================
  // 1. CACHED FILES STORE
  // ===========================================================================

  static async saveCachedFile(file: CachedFileItem): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedFiles', 'readwrite');
      const store = tx.objectStore('cachedFiles');
      store.put(file);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async getCachedFile(id: string): Promise<CachedFileItem | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedFiles', 'readonly');
      const store = tx.objectStore('cachedFiles');
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  static async getAllCachedFiles(): Promise<CachedFileItem[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedFiles', 'readonly');
      const store = tx.objectStore('cachedFiles');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  static async removeCachedFile(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedFiles', 'readwrite');
      const store = tx.objectStore('cachedFiles');
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ===========================================================================
  // 2. OFFLINE ACTION QUEUE
  // ===========================================================================

  static async enqueueAction(action: OfflineAction): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('offlineQueue', 'readwrite');
      const store = tx.objectStore('offlineQueue');
      store.put(action);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async getAllQueuedActions(): Promise<OfflineAction[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('offlineQueue', 'readonly');
      const store = tx.objectStore('offlineQueue');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  static async updateActionStatus(
    id: string,
    status: OfflineAction['status'],
    error?: string
  ): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('offlineQueue', 'readwrite');
      const store = tx.objectStore('offlineQueue');
      const getReq = store.get(id);

      getReq.onsuccess = () => {
        if (!getReq.result) return resolve();
        const action: OfflineAction = getReq.result;
        action.status = status;
        if (error !== undefined) action.error = error;
        action.lastAttemptAt = Date.now();
        if (status === 'SYNCING') action.retryCount++;
        store.put(action);
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async removeAction(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('offlineQueue', 'readwrite');
      const store = tx.objectStore('offlineQueue');
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ===========================================================================
  // 3. CONFLICTS STORE
  // ===========================================================================

  static async saveConflict(conflict: ConflictItem): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('conflicts', 'readwrite');
      const store = tx.objectStore('conflicts');
      store.put(conflict);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async getAllConflicts(): Promise<ConflictItem[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('conflicts', 'readonly');
      const store = tx.objectStore('conflicts');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  static async removeConflict(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('conflicts', 'readwrite');
      const store = tx.objectStore('conflicts');
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ===========================================================================
  // 4. SYNC METADATA STORE
  // ===========================================================================

  static async setMeta(key: string, value: any): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('syncMeta', 'readwrite');
      const store = tx.objectStore('syncMeta');
      store.put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async getMeta(key: string): Promise<any | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('syncMeta', 'readonly');
      const store = tx.objectStore('syncMeta');
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  }

  // ===========================================================================
  // 5. CACHED NOTES STORE (OFFLINE NOTES EDITING)
  // ===========================================================================

  static async saveCachedNote(noteItem: any): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedNotes', 'readwrite');
      const store = tx.objectStore('cachedNotes');
      store.put({
        id: noteItem.id,
        note: noteItem,
        version: noteItem.version || 1,
        cachedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  static async getCachedNote(id: string): Promise<any | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedNotes', 'readonly');
      const store = tx.objectStore('cachedNotes');
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result ? req.result.note : null);
      req.onerror = () => reject(req.error);
    });
  }

  static async getAllCachedNotes(): Promise<any[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedNotes', 'readonly');
      const store = tx.objectStore('cachedNotes');
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result || []).map((r: any) => r.note));
      req.onerror = () => reject(req.error);
    });
  }

  static async removeCachedNote(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cachedNotes', 'readwrite');
      const store = tx.objectStore('cachedNotes');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Calculate total offline cache storage usage
   */
  static async getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number }> {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage || 0,
        quotaBytes: est.quota || 0,
      };
    }
    return { usedBytes: 0, quotaBytes: 0 };
  }
}
