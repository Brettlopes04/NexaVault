'use client';

import { useState, useEffect } from 'react';
import { SyncStats } from './types';
import { SyncManager } from './syncManager';

export function useOfflineSync() {
  const [stats, setStats] = useState<SyncStats>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    status: 'ONLINE',
    lastSuccessfulSyncAt: null,
    pendingCount: 0,
    failedCount: 0,
    conflictCount: 0,
    cachedFilesCount: 0,
    cachedBytesTotal: 0,
  });

  useEffect(() => {
    const unsubscribe = SyncManager.subscribe((newStats) => {
      setStats(newStats);
    });
    return () => unsubscribe();
  }, []);

  return {
    ...stats,
    syncNow: () => SyncManager.syncAll(),
    enqueueAction: (type: any, payload: any, fileBlob?: Blob, fileName?: string) =>
      SyncManager.enqueue(type, payload, fileBlob, fileName),
    pinFileOffline: (file: any) => SyncManager.pinFileOffline(file),
    unpinFileOffline: (fileId: string) => SyncManager.unpinFileOffline(fileId),
    resolveConflict: (conflictId: string, resolution: 'LOCAL' | 'SERVER' | 'BOTH') =>
      SyncManager.resolveConflict(conflictId, resolution),
  };
}
