'use client';

import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Folder,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Trash2,
  X,
  Eye,
  Check,
  Layers,
  ArrowRight,
  HardDrive,
  DownloadCloud,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useOfflineSync } from '@/lib/offline/useOfflineSync';
import { OfflineDB } from '@/lib/offline/offlineDb';
import { OfflineSecurity } from '@/lib/offline/offlineSecurity';
import { CachedFileItem, OfflineAction, ConflictItem } from '@/lib/offline/types';

interface OfflineSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFilePreview?: (file: any) => void;
}

export const OfflineSyncModal: React.FC<OfflineSyncModalProps> = ({
  isOpen,
  onClose,
  onOpenFilePreview,
}) => {
  const {
    isOnline,
    status,
    lastSuccessfulSyncAt,
    pendingCount,
    failedCount,
    conflictCount,
    cachedFilesCount,
    cachedBytesTotal,
    syncNow,
    unpinFileOffline,
    resolveConflict,
  } = useOfflineSync();

  const [activeTab, setActiveTab] = useState<'status' | 'files' | 'queue' | 'conflicts'>('status');
  const [cachedFiles, setCachedFiles] = useState<CachedFileItem[]>([]);
  const [queuedActions, setQueuedActions] = useState<OfflineAction[]>([]);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [storageEstimate, setStorageEstimate] = useState<{ usedBytes: number; quotaBytes: number }>({
    usedBytes: 0,
    quotaBytes: 0,
  });
  const [isClearing, setIsClearing] = useState(false);

  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const loadData = async () => {
    const [files, queue, confs, est] = await Promise.all([
      OfflineDB.getAllCachedFiles(),
      OfflineDB.getAllQueuedActions(),
      OfflineDB.getAllConflicts(),
      OfflineDB.getStorageEstimate(),
    ]);
    setCachedFiles(files);
    setQueuedActions(queue);
    setConflicts(confs);
    setStorageEstimate(est);
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, status]);

  if (!isOpen) return null;

  const handleClearCache = async () => {
    if (!confirm('Are you sure you want to purge all local offline caches?')) return;
    setIsClearing(true);
    try {
      await OfflineSecurity.purgeAllOfflineData();
      await loadData();
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={clsx(
                'w-9 h-9 rounded-xl flex items-center justify-center shadow-lg',
                isOnline ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
              )}
            >
              {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white font-mono">OFFLINE &amp; SYNC CENTER</h3>
                <span
                  className={clsx(
                    'px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase',
                    isOnline
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  )}
                >
                  {status}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Resilient Synchronization, Offline Caching &amp; Concurrency Resolution
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800 shrink-0">
          {[
            { id: 'status', label: 'Sync Status', icon: Layers },
            { id: 'files', label: 'Offline Files', count: cachedFiles.length, icon: FileText },
            { id: 'queue', label: 'Queued Actions', count: queuedActions.length, icon: Clock },
            { id: 'conflicts', label: 'Conflicts', count: conflicts.filter(c => c.status === 'UNRESOLVED').length, icon: AlertCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={clsx(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 flex-1 justify-center',
                  isActive
                    ? 'bg-slate-800 text-white shadow border border-slate-700/60'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={clsx(
                      'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                      tab.id === 'conflicts'
                        ? 'bg-rose-500/20 text-rose-300'
                        : isActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-700 text-slate-300'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* TAB 1: SYNC STATUS */}
          {activeTab === 'status' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl text-center">
                  <p className="text-[10px] text-slate-500 uppercase font-mono">Network</p>
                  <p className={clsx('text-xs font-bold mt-1', isOnline ? 'text-emerald-400' : 'text-amber-400')}>
                    {isOnline ? 'Online' : 'Offline'}
                  </p>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl text-center">
                  <p className="text-[10px] text-slate-500 uppercase font-mono">Queued</p>
                  <p className="text-xs font-bold text-white mt-1">{pendingCount}</p>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl text-center">
                  <p className="text-[10px] text-slate-500 uppercase font-mono">Conflicts</p>
                  <p className={clsx('text-xs font-bold mt-1', conflictCount > 0 ? 'text-rose-400' : 'text-slate-400')}>
                    {conflictCount}
                  </p>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl text-center">
                  <p className="text-[10px] text-slate-500 uppercase font-mono">Cached Size</p>
                  <p className="text-xs font-bold text-slate-200 mt-1 font-mono">{formatSize(cachedBytesTotal)}</p>
                </div>
              </div>

              {/* Sync Actions Card */}
              <div className="bg-slate-950/50 border border-slate-800/80 p-4 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-white">Manual Synchronization</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Last successful sync: {lastSuccessfulSyncAt ? new Date(lastSuccessfulSyncAt).toLocaleTimeString() : 'Never'}
                  </p>
                </div>

                <button
                  onClick={() => {
                    syncNow();
                    loadData();
                  }}
                  disabled={!isOnline || status === 'SYNCING'}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/20 disabled:opacity-50"
                >
                  <RefreshCw className={clsx('w-3.5 h-3.5', status === 'SYNCING' && 'animate-spin')} />
                  <span>{status === 'SYNCING' ? 'Syncing Now...' : 'Sync Now'}</span>
                </button>
              </div>

              {/* Offline Storage Quota */}
              <div className="bg-slate-950/50 border border-slate-800/80 p-4 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Browser Offline Storage</span>
                  </span>
                  <span className="text-slate-400 font-mono text-[11px]">
                    {formatSize(storageEstimate.usedBytes)} used / {formatSize(storageEstimate.quotaBytes)} quota
                  </span>
                </div>

                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-indigo-500 h-full rounded-full"
                    style={{
                      width: `${storageEstimate.quotaBytes ? Math.min(100, Math.round((storageEstimate.usedBytes / storageEstimate.quotaBytes) * 100)) : 2}%`,
                    }}
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleClearCache}
                    disabled={isClearing}
                    className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Purge Offline Cache</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: OFFLINE FILES */}
          {activeTab === 'files' && (
            <div className="space-y-3">
              {cachedFiles.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No files have been saved for offline access yet. Pin files from the File Explorer to make them available offline.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/60 bg-slate-950/40 border border-slate-800 rounded-xl overflow-hidden">
                  {cachedFiles.map((file) => (
                    <div key={file.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-850/40 transition">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                        <div className="truncate">
                          <p className="text-xs font-semibold text-white truncate">{file.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {formatSize(file.size)} • Cached {new Date(file.cachedAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {file.contentBase64 && onOpenFilePreview && (
                          <button
                            onClick={() => {
                              onOpenFilePreview(file);
                              onClose();
                            }}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                            title="Open Preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          onClick={async () => {
                            await unpinFileOffline(file.id);
                            loadData();
                          }}
                          className="p-1.5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg"
                          title="Remove from Offline Cache"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: QUEUED ACTIONS */}
          {activeTab === 'queue' && (
            <div className="space-y-3">
              {queuedActions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Offline action queue is empty. All operations are synchronized with the server.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/60 bg-slate-950/40 border border-slate-800 rounded-xl overflow-hidden">
                  {queuedActions.map((act) => (
                    <div key={act.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={clsx(
                              'px-2 py-0.5 rounded text-[10px] font-mono font-bold',
                              act.status === 'COMPLETED'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : act.status === 'SYNCING'
                                ? 'bg-indigo-500/10 text-indigo-400'
                                : act.status === 'FAILED'
                                ? 'bg-rose-500/10 text-rose-400'
                                : 'bg-amber-500/10 text-amber-400'
                            )}
                          >
                            {act.status}
                          </span>
                          <span className="text-xs font-semibold text-white">
                            {act.type.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Target: {act.fileName || act.payload?.name || act.id} (Retry: {act.retryCount}/{act.maxRetries})
                        </p>
                        {act.error && <p className="text-[10px] text-rose-400">{act.error}</p>}
                      </div>

                      <button
                        onClick={async () => {
                          await OfflineDB.removeAction(act.id);
                          loadData();
                        }}
                        className="p-1.5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg"
                        title="Cancel Queued Action"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CONFLICT RESOLUTION */}
          {activeTab === 'conflicts' && (
            <div className="space-y-3">
              {conflicts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No synchronization conflicts detected.
                </div>
              ) : (
                conflicts.map((conf) => (
                  <div key={conf.id} className="bg-slate-950/60 border border-rose-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Conflict: "{conf.fileName}" was modified concurrently on the server</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div>
                        <p className="text-slate-400 font-semibold mb-1">Local Offline Version</p>
                        <p className="text-white truncate">Name: {conf.localData?.newName || conf.fileName}</p>
                      </div>
                      <div>
                        <p className="text-slate-400 font-semibold mb-1">Server Active Version</p>
                        <p className="text-white truncate">Name: {conf.serverData?.name || conf.fileName}</p>
                        <p className="text-slate-500 text-[10px]">{conf.serverData?.updatedAt ? new Date(conf.serverData.updatedAt).toLocaleString() : ''}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        onClick={async () => {
                          await resolveConflict(conf.id, 'SERVER');
                          loadData();
                        }}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium"
                      >
                        Keep Server
                      </button>
                      <button
                        onClick={async () => {
                          await resolveConflict(conf.id, 'BOTH');
                          loadData();
                        }}
                        className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-medium"
                      >
                        Keep Both (Copy)
                      </button>
                      <button
                        onClick={async () => {
                          await resolveConflict(conf.id, 'LOCAL');
                          loadData();
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold"
                      >
                        Keep Local
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
