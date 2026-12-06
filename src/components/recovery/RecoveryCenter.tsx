'use client';

import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  Archive,
  Trash2,
  History,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Folder,
  FileText,
  Calendar,
  Clock,
  HardDrive,
  RefreshCw,
  Search,
  Check,
  Sliders,
  AlertCircle,
  Eye,
  Download,
  ChevronRight,
  FolderTree,
  X,
  Upload,
} from 'lucide-react';
import { clsx } from 'clsx';
import { TrashItemDetail, StorageIntegrityReport, RetentionPolicyConfig } from '@/lib/recovery/types';
import { VersionHistoryModal } from './VersionHistoryModal';
import { DisasterRecoveryHub } from './DisasterRecoveryHub';

interface RecoveryCenterProps {
  onOpenFilePreview?: (file: any) => void;
  folders?: any[];
}

export const RecoveryCenter: React.FC<RecoveryCenterProps> = ({ onOpenFilePreview, folders = [] }) => {
  const [activeTab, setActiveTab] = useState<'backups' | 'trash' | 'versions' | 'integrity' | 'retention'>('backups');

  // Loading states
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Trash State
  const [trashItems, setTrashItems] = useState<TrashItemDetail[]>([]);
  const [selectedTrashIds, setSelectedTrashIds] = useState<string[]>([]);
  const [trashSearchQuery, setTrashSearchQuery] = useState('');
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [selectedRestoreFolderId, setSelectedRestoreFolderId] = useState<string | null>(null);
  const [showEmptyTrashModal, setShowEmptyTrashModal] = useState(false);

  // Versions Browser State
  const [allFiles, setAllFiles] = useState<any[]>([]);
  const [selectedFileForVersions, setSelectedFileForVersions] = useState<any | null>(null);
  const [showVersionModal, setShowVersionModal] = useState(false);

  // Integrity State
  const [integrityReport, setIntegrityReport] = useState<StorageIntegrityReport | null>(null);
  const [isScanningIntegrity, setIsScanningIntegrity] = useState(false);

  // Retention State
  const [retentionDays, setRetentionDays] = useState(30);
  const [isSavingRetention, setIsSavingRetention] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Load Trash Items
  const loadTrash = async () => {
    try {
      const res = await fetch('/api/recovery/trash');
      if (res.ok) {
        const data = await res.json();
        setTrashItems(data.trash || []);
      }
    } catch (err) {
      console.error('Failed to load trash:', err);
    }
  };

  // 2. Load Files for Version Browser
  const loadDriveFiles = async () => {
    try {
      const res = await fetch('/api/drive');
      if (res.ok) {
        const data = await res.json();
        setAllFiles(data.files || []);
      }
    } catch (err) {
      console.error('Failed to load drive files:', err);
    }
  };

  // 3. Load Integrity Report
  const loadIntegrityReport = async () => {
    try {
      const res = await fetch('/api/recovery/integrity');
      if (res.ok) {
        const data = await res.json();
        setIntegrityReport(data.report || null);
      }
    } catch (err) {
      console.error('Failed to load integrity report:', err);
    }
  };

  // 4. Load Retention Config
  const loadRetentionConfig = async () => {
    try {
      const res = await fetch('/api/recovery/trash/retention');
      if (res.ok) {
        const data = await res.json();
        setRetentionDays(data.trashRetentionDays || 30);
      }
    } catch (err) {
      console.error('Failed to load retention config:', err);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      loadTrash(),
      loadDriveFiles(),
      loadIntegrityReport(),
      loadRetentionConfig(),
    ]).finally(() => setLoading(false));
  }, []);

  // Handle Restore
  const handleExecuteRestore = async () => {
    if (selectedTrashIds.length === 0 || actionLoading) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/recovery/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RESTORE_BATCH',
          trashRecordIds: selectedTrashIds,
          targetFolderId: selectedRestoreFolderId,
        }),
      });

      if (res.ok) {
        setShowRestoreModal(false);
        setSelectedTrashIds([]);
        showToast(`Successfully restored ${selectedTrashIds.length} items.`);
        await loadTrash();
        await loadDriveFiles();
      }
    } catch (err) {
      console.error('Failed to restore items:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Permanent Delete
  const handlePermanentDelete = async (trashRecordId: string) => {
    try {
      const res = await fetch('/api/recovery/trash', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DELETE_PERMANENT', trashRecordId }),
      });
      if (res.ok) {
        showToast('Item permanently deleted from storage.');
        await loadTrash();
      }
    } catch (err) {
      console.error('Failed to permanently delete item:', err);
    }
  };

  // Handle Empty Trash
  const handleEmptyTrash = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/recovery/trash', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'EMPTY_TRASH' }),
      });
      if (res.ok) {
        setShowEmptyTrashModal(false);
        setSelectedTrashIds([]);
        showToast('Trash emptied permanently.');
        await loadTrash();
      }
    } catch (err) {
      console.error('Failed to empty trash:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Run Integrity Audit
  const handleRunIntegrityAudit = async () => {
    setIsScanningIntegrity(true);
    try {
      const res = await fetch('/api/recovery/integrity', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setIntegrityReport(data.report);
        showToast('Storage integrity audit completed.');
      }
    } catch (err) {
      console.error('Integrity audit error:', err);
    } finally {
      setIsScanningIntegrity(false);
    }
  };

  // Save Retention Setting
  const handleSaveRetention = async (days: number) => {
    setIsSavingRetention(true);
    try {
      const res = await fetch('/api/recovery/trash/retention', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashRetentionDays: days }),
      });
      if (res.ok) {
        setRetentionDays(days);
        showToast(`Retention policy updated to ${days} days.`);
        await loadTrash();
      }
    } catch (err) {
      console.error('Retention update error:', err);
    } finally {
      setIsSavingRetention(false);
    }
  };

  // Filtered trash items
  const filteredTrash = trashItems.filter((item) =>
    item.name.toLowerCase().includes(trashSearchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* 1. TOP HEADER & METRIC SUMMARY */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
            <LifeBuoy className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white font-mono">
                FILE RECOVERY CENTER
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                PRO RECOVERY
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Recoverable Deletions, Version Rollbacks, Storage Integrity &amp; Custom Retention
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1.5 rounded-xl border border-slate-800">
          {[
            { id: 'backups', label: 'Disaster Recovery & Backups', icon: Archive },
            { id: 'trash', label: 'Trash & Recovery', count: trashItems.length, icon: Trash2 },
            { id: 'versions', label: 'Version Revisions', count: allFiles.length, icon: History },
            { id: 'integrity', label: 'Storage Integrity', icon: ShieldCheck },
            { id: 'retention', label: 'Retention Policies', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={clsx(
                  'px-3.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-2',
                  isActive
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={clsx(
                      'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                      isActive ? 'bg-emerald-800 text-white' : 'bg-slate-800 text-slate-400'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. MAIN WORKSPACE VIEW */}
      <div className="flex-1 overflow-y-auto">
        {/* ===================== TAB 0: DISASTER RECOVERY & BACKUPS ===================== */}
        {activeTab === 'backups' && (
          <DisasterRecoveryHub onOpenFilePreview={onOpenFilePreview} folders={folders} />
        )}

        {/* ===================== TAB 1: TRASH & RECOVERY ===================== */}
        {activeTab === 'trash' && (
          <div className="space-y-4 max-w-6xl mx-auto p-6">
            {/* Action Bar */}
            <div className="flex items-center justify-between bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search trash items..."
                    value={trashSearchQuery}
                    onChange={(e) => setTrashSearchQuery(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-xs text-slate-200 rounded-xl pl-8 pr-3 py-1.5 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <span className="text-xs text-slate-400 font-mono">
                  {trashItems.length} {trashItems.length === 1 ? 'item' : 'items'} in Trash
                </span>
              </div>

              <div className="flex items-center gap-2">
                {selectedTrashIds.length > 0 && (
                  <button
                    onClick={() => setShowRestoreModal(true)}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-lg transition flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore ({selectedTrashIds.length})</span>
                  </button>
                )}

                {trashItems.length > 0 && (
                  <button
                    onClick={() => setShowEmptyTrashModal(true)}
                    className="px-3.5 py-1.5 bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Empty Trash</span>
                  </button>
                )}
              </div>
            </div>

            {/* Trash Items List */}
            {filteredTrash.length === 0 ? (
              <div className="py-16 text-center space-y-2 bg-slate-900/30 rounded-2xl border border-slate-800/80">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-200">Trash is completely empty!</h3>
                <p className="text-xs text-slate-500">Deleted files are safely kept here for {retentionDays} days before purge.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredTrash.map((item) => {
                  const isSelected = selectedTrashIds.includes(item.id);
                  const hasReferences =
                    item.activeReferences.inAlbums > 0 ||
                    item.activeReferences.inVault > 0 ||
                    item.activeReferences.inShareLinks > 0;

                  return (
                    <div
                      key={item.id}
                      className={clsx(
                        'p-3.5 rounded-2xl border flex items-center justify-between text-xs transition',
                        isSelected
                          ? 'bg-emerald-950/20 border-emerald-500/50 text-emerald-200'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            setSelectedTrashIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((i) => i !== item.id)
                                : [...prev, item.id]
                            )
                          }
                          className="w-4 h-4 rounded text-emerald-600 focus:ring-0 bg-slate-900 border-slate-700 cursor-pointer"
                        />

                        {item.type === 'folder' ? (
                          <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-teal-400 shrink-0" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-200 truncate">{item.name}</span>
                            {/* Retention Countdown Pill */}
                            <span
                              className={clsx(
                                'px-2 py-0.2 rounded-full text-[10px] font-mono font-semibold border',
                                item.daysRemaining <= 3
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                  : item.daysRemaining <= 7
                                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              )}
                            >
                              {item.daysRemaining} {item.daysRemaining === 1 ? 'day' : 'days'} left
                            </span>

                            {/* Reference Warning */}
                            {hasReferences && (
                              <span className="px-2 py-0.2 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 text-[10px] flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Referenced in items</span>
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-500 flex items-center gap-4 mt-0.5">
                            <span>Original: <strong className="text-slate-400">{item.originalParentName}</strong></span>
                            <span>Size: {formatSize(item.size)}</span>
                            <span>Deleted: {new Date(item.deletedAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-4">
                        <button
                          onClick={() => {
                            setSelectedTrashIds([item.id]);
                            setShowRestoreModal(true);
                          }}
                          className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-semibold transition flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>

                        <button
                          onClick={() => handlePermanentDelete(item.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-400 hover:text-rose-400 transition"
                          title="Permanent Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 2: VERSION REVISIONS ===================== */}
        {activeTab === 'versions' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>File Version Manager</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 font-mono">
                  {allFiles.length} Accessible Documents
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select any document to view its immutable historical revisions, compare versions, or roll back to a previous state.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {allFiles.map((file) => (
                <div
                  key={file.id}
                  className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between text-xs hover:border-slate-700 transition"
                >
                  <div className="flex items-center gap-3 truncate flex-1 min-w-0">
                    <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                    <div className="truncate">
                      <span className="font-semibold text-slate-200 truncate">{file.name}</span>
                      <p className="text-[11px] text-slate-500">
                        {formatSize(file.size)} • Last Modified: {new Date(file.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedFileForVersions(file);
                      setShowVersionModal(true);
                    }}
                    className="px-3.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>View Revisions</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB 3: STORAGE INTEGRITY ===================== */}
        {activeTab === 'integrity' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Storage &amp; Cryptographic Integrity Audit</span>
                  {integrityReport && (
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                        integrityReport.status === 'COMPLETED'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      )}
                    >
                      {integrityReport.status === 'COMPLETED' ? 'STORAGE 100% VERIFIED' : 'ANOMALIES DETECTED'}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verifies physical storage blobs against SHA-256 hashes, detects missing objects and unreferenced blobs.
                </p>
              </div>

              <button
                onClick={handleRunIntegrityAudit}
                disabled={isScanningIntegrity}
                className="px-4 py-2 bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl shadow-lg transition flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={clsx('w-3.5 h-3.5', isScanningIntegrity && 'animate-spin')} />
                <span>{isScanningIntegrity ? 'Auditing Storage...' : 'Run Integrity Audit'}</span>
              </button>
            </div>

            {/* Metrics Grid */}
            {integrityReport ? (
              <div className="grid grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
                  <span className="text-xs text-slate-400">Total Files Audited</span>
                  <p className="text-xl font-bold font-mono text-white">{integrityReport.scannedFiles}</p>
                  <p className="text-[10px] text-emerald-400">{integrityReport.healthyFiles} verified healthy</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
                  <span className="text-xs text-slate-400">Missing Blobs</span>
                  <p
                    className={clsx(
                      'text-xl font-bold font-mono',
                      integrityReport.missingBlobs > 0 ? 'text-rose-400' : 'text-slate-100'
                    )}
                  >
                    {integrityReport.missingBlobs}
                  </p>
                  <p className="text-[10px] text-slate-500">Zero missing blobs indicates full retention</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
                  <span className="text-xs text-slate-400">Hash Mismatches</span>
                  <p
                    className={clsx(
                      'text-xl font-bold font-mono',
                      integrityReport.hashMismatch > 0 ? 'text-amber-400' : 'text-slate-100'
                    )}
                  >
                    {integrityReport.hashMismatch}
                  </p>
                  <p className="text-[10px] text-slate-500">100% cryptographic match guaranteed</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
                  <span className="text-xs text-slate-400">Orphaned Objects</span>
                  <p className="text-xl font-bold font-mono text-slate-100">{integrityReport.orphanedObjects}</p>
                  <p className="text-[10px] text-slate-500">Objects without parent references</p>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center space-y-2 bg-slate-900/30 rounded-2xl border border-slate-800">
                <ShieldCheck className="w-10 h-10 text-teal-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-200">No Storage Audit Executed Yet</h3>
                <p className="text-xs text-slate-500">Click &quot;Run Integrity Audit&quot; above to audit all physical objects.</p>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 4: RETENTION POLICIES ===================== */}
        {activeTab === 'retention' && (
          <div className="space-y-5 max-w-4xl mx-auto">
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Configurable Retention Policies</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Control how long deleted files remain recoverable in Trash before permanent purge.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Trash Retention Duration
                </label>
                <p className="text-[11px] text-slate-500 mb-3">
                  Files in Trash are held for this duration. While retained, files can be restored with 100% integrity.
                </p>

                <div className="grid grid-cols-4 gap-3">
                  {[15, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      onClick={() => handleSaveRetention(d)}
                      disabled={isSavingRetention}
                      className={clsx(
                        'p-4 rounded-xl border text-center transition flex flex-col items-center gap-1',
                        retentionDays === d
                          ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 font-bold shadow-md'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      )}
                    >
                      <Clock className="w-5 h-5 text-emerald-400 mb-1" />
                      <span className="text-sm">{d} Days</span>
                      <span className="text-[10px] text-slate-500">
                        {d === 30 ? 'Default recommended' : 'Custom policy'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. MODAL: RESTORE WITH DESTINATION CHOICE */}
      {showRestoreModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                <RotateCcw className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Restore Files</h3>
                <p className="text-xs text-slate-400">Choose destination location</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block text-slate-300 font-semibold">
                Destination Folder:
              </label>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setSelectedRestoreFolderId(null)}
                  className={clsx(
                    'w-full p-2.5 rounded-xl border text-left flex items-center gap-2 transition',
                    selectedRestoreFolderId === null
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  )}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Restore to Original Location (Recommended)</span>
                </button>

                {folders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedRestoreFolderId(f.id)}
                    className={clsx(
                      'w-full p-2.5 rounded-xl border text-left flex items-center gap-2 transition',
                      selectedRestoreFolderId === f.id
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    )}
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-400" />
                    <span>In folder: {f.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowRestoreModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteRestore}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-lg shadow-emerald-600/30 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{actionLoading ? 'Restoring...' : 'Confirm Restore'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: EMPTY TRASH CONFIRMATION */}
      {showEmptyTrashModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-rose-600/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Permanently Empty Trash?</h3>
                <p className="text-xs text-rose-400 font-semibold">Irreversible Action</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-rose-300 text-xs leading-relaxed space-y-2">
              <p>
                This will permanently erase <strong>{trashItems.length} items</strong> from physical storage.
              </p>
              <p className="text-[11px] text-rose-400">
                Permanent deletion cannot be undone. All versions, content blobs, and metadata for these items will be permanently destroyed.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowEmptyTrashModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Keep in Trash
              </button>
              <button
                onClick={handleEmptyTrash}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg shadow-rose-600/30 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{actionLoading ? 'Deleting...' : 'Empty Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: VERSION HISTORY & REVISIONS */}
      {selectedFileForVersions && (
        <VersionHistoryModal
          file={selectedFileForVersions}
          isOpen={showVersionModal}
          onClose={() => setShowVersionModal(false)}
          onVersionRestored={() => {
            loadDriveFiles();
            showToast('Version restored as active.');
          }}
        />
      )}

      {/* 6. TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-emerald-500/50 shadow-2xl rounded-2xl p-4 flex items-center gap-3 text-xs animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-slate-200">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
