'use client';

import React, { useState, useEffect } from 'react';
import {
  FolderKanban,
  Copy,
  Trash2,
  FolderTree,
  HardDrive,
  Sparkles,
  History,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Check,
  Search,
  RefreshCw,
  Plus,
  Sliders,
  ExternalLink,
  Tag,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  PieChart,
  Layers,
  FileText,
  Filter,
  Eye,
  Info,
  Calendar,
  Lock,
} from 'lucide-react';
import { clsx } from 'clsx';
import {
  DuplicateGroup,
  OrgSuggestionItem,
  SmartFolderDefinition,
  StorageInsights,
  CleanupAuditItem,
  SmartFolderRule,
} from '@/lib/organizer/types';

interface SmartOrganizerProps {
  onOpenFilePreview?: (file: any) => void;
}

export const SmartOrganizerDashboard: React.FC<SmartOrganizerProps> = ({ onOpenFilePreview }) => {
  const [activeTab, setActiveTab] = useState<'duplicates' | 'suggestions' | 'smart-folders' | 'storage' | 'audit'>('duplicates');

  // Loading states
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Duplicates State
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [totalReclaimable, setTotalReclaimable] = useState(0);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [showTrashConfirmModal, setShowTrashConfirmModal] = useState(false);

  // Suggestions State
  const [suggestions, setSuggestions] = useState<OrgSuggestionItem[]>([]);
  const [suggestionFilter, setSuggestionFilter] = useState<string>('ALL');
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);

  // Smart Folders State
  const [smartFolders, setSmartFolders] = useState<SmartFolderDefinition[]>([]);
  const [selectedSmartFolderId, setSelectedSmartFolderId] = useState<string | null>(null);
  const [smartFolderFiles, setSmartFolderFiles] = useState<any[]>([]);
  const [loadingSmartFolderFiles, setLoadingSmartFolderFiles] = useState(false);
  const [showCreateSmartFolderModal, setShowCreateSmartFolderModal] = useState(false);

  // Storage Insights State
  const [storageInsights, setStorageInsights] = useState<StorageInsights | null>(null);

  // Audit State
  const [auditLogs, setAuditLogs] = useState<CleanupAuditItem[]>([]);

  // Feedback Notification Toast
  const [toastMessage, setToastMessage] = useState<{ text: string; auditId?: string } | null>(null);

  // New Smart Folder Form State
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('indigo');
  const [newRuleField, setNewRuleField] = useState<'category' | 'extension' | 'size' | 'name' | 'isFavorite'>('category');
  const [newRuleOperator, setNewRuleOperator] = useState<'equals' | 'contains' | 'gt' | 'lt'>('equals');
  const [newRuleValue, setNewRuleValue] = useState('FINANCIAL');

  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // 1. Fetch Duplicates
  const loadDuplicates = async () => {
    try {
      const res = await fetch('/api/organizer/duplicates');
      if (res.ok) {
        const data = await res.json();
        setDuplicates(data.groups || []);
        setTotalReclaimable(data.totalReclaimableBytes || 0);

        // Pre-select redundant files (all non-preferred copies)
        const redundantIds: string[] = [];
        (data.groups || []).forEach((g: DuplicateGroup) => {
          g.files.forEach((f) => {
            if (!f.isPreferredCopy) {
              redundantIds.push(f.id);
            }
          });
        });
        setSelectedFileIds(redundantIds);
      }
    } catch (err) {
      console.error('Failed to load duplicates:', err);
    }
  };

  // 2. Fetch Suggestions
  const loadSuggestions = async () => {
    try {
      const res = await fetch('/api/organizer/suggestions?status=PENDING');
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || []);
      }
    } catch (err) {
      console.error('Failed to load suggestions:', err);
    }
  };

  // 3. Fetch Smart Folders
  const loadSmartFolders = async () => {
    try {
      const res = await fetch('/api/organizer/smart-folders');
      if (res.ok) {
        const data = await res.json();
        setSmartFolders(data.smartFolders || []);
        if (data.smartFolders && data.smartFolders.length > 0 && !selectedSmartFolderId) {
          setSelectedSmartFolderId(data.smartFolders[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load smart folders:', err);
    }
  };

  // 4. Fetch Storage Insights
  const loadStorageInsights = async () => {
    try {
      const res = await fetch('/api/organizer/storage');
      if (res.ok) {
        const data = await res.json();
        setStorageInsights(data);
      }
    } catch (err) {
      console.error('Failed to load storage insights:', err);
    }
  };

  // 5. Fetch Audit History
  const loadAuditLogs = async () => {
    try {
      const res = await fetch('/api/organizer/audit');
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    }
  };

  // Initial Data Load
  useEffect(() => {
    setLoading(true);
    Promise.all([
      loadDuplicates(),
      loadSuggestions(),
      loadSmartFolders(),
      loadStorageInsights(),
      loadAuditLogs(),
    ]).finally(() => setLoading(false));
  }, []);

  // Fetch Smart Folder files when selection changes
  useEffect(() => {
    if (!selectedSmartFolderId) return;
    setLoadingSmartFolderFiles(true);
    fetch(`/api/organizer/smart-folders/${selectedSmartFolderId}`)
      .then((res) => (res.ok ? res.json() : { files: [] }))
      .then((data) => {
        setSmartFolderFiles(data.files || []);
        setLoadingSmartFolderFiles(false);
      })
      .catch(() => setLoadingSmartFolderFiles(false));
  }, [selectedSmartFolderId]);

  // Handle Trash Duplicates
  const handleTrashSelected = async () => {
    if (selectedFileIds.length === 0 || actionLoading) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/organizer/duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileIds: selectedFileIds }),
      });

      if (res.ok) {
        const data = await res.json();
        setShowTrashConfirmModal(false);
        setToastMessage({
          text: `Safely moved ${data.filesTrashed} duplicate files to Trash (${formatSize(data.bytesReclaimed)} reclaimed).`,
          auditId: data.auditId,
        });

        await loadDuplicates();
        await loadStorageInsights();
        await loadAuditLogs();
      }
    } catch (err) {
      console.error('Failed to trash duplicates:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Revert / Undo
  const handleUndo = async (auditId: string) => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/organizer/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'undo', auditId }),
      });

      if (res.ok) {
        const data = await res.json();
        setToastMessage({ text: data.message });
        setTimeout(() => setToastMessage(null), 4000);

        await loadDuplicates();
        await loadSuggestions();
        await loadStorageInsights();
        await loadAuditLogs();
        await loadSmartFolders();
      }
    } catch (err) {
      console.error('Undo error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Generate Suggestions
  const handleGenerateSuggestions = async () => {
    setIsGeneratingSuggestions(true);
    try {
      const res = await fetch('/api/organizer/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate' }),
      });
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || []);
      }
    } catch (err) {
      console.error('Generate suggestions error:', err);
    } finally {
      setIsGeneratingSuggestions(false);
    }
  };

  // Handle Apply Suggestion
  const handleApplySuggestion = async (id: string) => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/organizer/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply', suggestionId: id }),
      });
      if (res.ok) {
        setToastMessage({ text: 'Organization suggestion applied successfully!' });
        setTimeout(() => setToastMessage(null), 3000);
        await loadSuggestions();
        await loadAuditLogs();
        await loadSmartFolders();
      }
    } catch (err) {
      console.error('Apply suggestion error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Dismiss Suggestion
  const handleDismissSuggestion = async (id: string) => {
    try {
      await fetch('/api/organizer/suggestions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suggestionId: id }),
      });
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      console.error('Dismiss suggestion error:', err);
    }
  };

  // Handle Create Smart Folder
  const handleCreateSmartFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      const ruleVal = newRuleField === 'isFavorite' ? true : newRuleValue;
      const rules: SmartFolderRule[] = [
        {
          field: newRuleField,
          operator: newRuleOperator,
          value: ruleVal,
        },
      ];

      const res = await fetch('/api/organizer/smart-folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newFolderName.trim(),
          color: newFolderColor,
          rules,
        }),
      });

      if (res.ok) {
        setShowCreateSmartFolderModal(false);
        setNewFolderName('');
        await loadSmartFolders();
      }
    } catch (err) {
      console.error('Create smart folder error:', err);
    }
  };

  // Selection toggle helper
  const toggleFileSelection = (id: string) => {
    setSelectedFileIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* 1. TOP HEADER & METRIC SUMMARY CARDS */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-indigo-600 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <FolderKanban className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white font-mono">
                SMART VAULT ORGANIZER
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                PRO ENGINE
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Duplicate Detection, Reversible Cleanups, Rule-Based Smart Folders & Automatic Organization
            </p>
          </div>
        </div>

        {/* Tab Navigation Pills */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1.5 rounded-xl border border-slate-800">
          {[
            { id: 'duplicates', label: 'Duplicates', count: duplicates.length, icon: Copy },
            { id: 'suggestions', label: 'Suggestions', count: suggestions.length, icon: Sparkles },
            { id: 'smart-folders', label: 'Smart Folders', count: smartFolders.length, icon: FolderTree },
            { id: 'storage', label: 'Storage Insights', icon: HardDrive },
            { id: 'audit', label: 'Audit History', count: auditLogs.length, icon: History },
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
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={clsx(
                      'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                      isActive ? 'bg-indigo-800 text-white' : 'bg-slate-800 text-slate-400'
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

      {/* 2. STATS BANNER */}
      {storageInsights && (
        <div className="px-6 py-2.5 bg-slate-900/40 border-b border-slate-800/60 grid grid-cols-4 gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-indigo-400 shrink-0" />
            <div>
              <span className="text-slate-400">Measured Storage:</span>{' '}
              <span className="font-semibold text-slate-100 font-mono">
                {formatSize(storageInsights.measuredUsedBytes)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Copy className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="text-slate-400">Duplicate Waste:</span>{' '}
              <span className="font-semibold text-amber-300 font-mono">
                {formatSize(totalReclaimable)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <div>
              <span className="text-slate-400">Pending Suggestions:</span>{' '}
              <span className="font-semibold text-cyan-300 font-mono">
                {suggestions.length}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="text-slate-400">Safe Deletion:</span>{' '}
              <span className="font-semibold text-emerald-300">
                100% Reversible via Trash
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN WORKSPACE VIEW */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* ===================== TAB 1: DUPLICATES & CLEANUP ===================== */}
        {activeTab === 'duplicates' && (
          <div className="space-y-5 max-w-6xl mx-auto">
            {/* Action Bar */}
            <div className="flex items-center justify-between bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Duplicate Review & Safe Cleanup</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 font-mono">
                    {duplicates.length} {duplicates.length === 1 ? 'Group' : 'Groups'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  NexaVault verifies exact files using cryptographic SHA-256 hashes. Safe cleanup moves copies to Trash, preserving your originals.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={loadDuplicates}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
                  title="Refresh Duplicates"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>

                {selectedFileIds.length > 0 && (
                  <button
                    onClick={() => setShowTrashConfirmModal(true)}
                    className="px-4 py-2 bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-rose-600/20 transition flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Move {selectedFileIds.length} Duplicates to Trash</span>
                  </button>
                )}
              </div>
            </div>

            {/* Duplicates Groups List */}
            {duplicates.length === 0 ? (
              <div className="py-16 text-center space-y-3 bg-slate-900/30 rounded-2xl border border-slate-800/80">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-200">Zero Duplicates Detected!</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Your vault is clean. All uploaded files possess unique cryptographic contents.
                </p>
              </div>
            ) : (
              duplicates.map((group) => (
                <div
                  key={group.groupId}
                  className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-lg space-y-3 p-4"
                >
                  {/* Group Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={clsx(
                          'px-2.5 py-0.5 rounded-full text-[10px] font-semibold border',
                          group.matchLevel === 'EXACT_HASH'
                            ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        )}
                      >
                        {group.matchLevel === 'EXACT_HASH' ? 'EXACT SHA-256 MATCH' : 'METADATA CANDIDATE'}
                      </span>
                      <span className="text-xs font-mono text-slate-300">
                        {group.matchCriteria}
                      </span>
                    </div>

                    <div className="text-xs text-slate-400 flex items-center gap-4">
                      <span>
                        Size per copy: <strong className="text-slate-200 font-mono">{formatSize(group.individualSize)}</strong>
                      </span>
                      <span>
                        Potential Saving:{' '}
                        <strong className="text-emerald-400 font-mono">
                          {formatSize(group.reclaimableBytes)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Group Files */}
                  <div className="space-y-2">
                    {group.files.map((file) => {
                      const isSelected = selectedFileIds.includes(file.id);
                      return (
                        <div
                          key={file.id}
                          className={clsx(
                            'p-3 rounded-xl border flex items-center justify-between transition text-xs',
                            file.isPreferredCopy
                              ? 'bg-slate-950/80 border-slate-800'
                              : isSelected
                              ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                              : 'bg-slate-950/40 border-slate-800/60 text-slate-300'
                          )}
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            {file.isPreferredCopy ? (
                              <div
                                className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0"
                                title="Recommended Original Copy"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </div>
                            ) : (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleFileSelection(file.id)}
                                className="w-4 h-4 rounded text-rose-600 focus:ring-0 bg-slate-900 border-slate-700 cursor-pointer"
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-200 truncate">{file.name}</span>
                                {file.isPreferredCopy && (
                                  <span className="px-2 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold shrink-0">
                                    Original (Keep)
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-3 mt-0.5">
                                <span>Folder: <strong className="text-slate-300">{file.folderPath}</strong></span>
                                <span>Uploaded: {new Date(file.createdAt).toLocaleDateString()}</span>
                                <span className="italic text-slate-500">{file.recommendationReason}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-4">
                            {onOpenFilePreview && (
                              <button
                                onClick={() =>
                                  onOpenFilePreview({
                                    id: file.id,
                                    name: file.name,
                                    extension: file.extension,
                                    mimeType: file.mimeType,
                                    size: file.size,
                                  })
                                }
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                                title="Preview File"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ===================== TAB 2: SMART SUGGESTIONS ===================== */}
        {activeTab === 'suggestions' && (
          <div className="space-y-5 max-w-5xl mx-auto">
            {/* Header / Trigger */}
            <div className="flex items-center justify-between bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Smart Organization Suggestions</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 font-mono">
                    {suggestions.length} Pending
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Review intelligent recommendations for folder placement, filename cleanup, categories, and tags. Suggestions are never applied without your explicit approval.
                </p>
              </div>

              <button
                onClick={handleGenerateSuggestions}
                disabled={isGeneratingSuggestions}
                className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl shadow-lg transition flex items-center gap-2 disabled:opacity-50"
              >
                <Sparkles className={clsx('w-4 h-4', isGeneratingSuggestions && 'animate-spin')} />
                <span>{isGeneratingSuggestions ? 'Scanning Vault...' : 'Scan & Generate Suggestions'}</span>
              </button>
            </div>

            {/* Suggestions Cards */}
            {suggestions.length === 0 ? (
              <div className="py-16 text-center space-y-3 bg-slate-900/30 rounded-2xl border border-slate-800/80">
                <CheckCircle2 className="w-12 h-12 text-cyan-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-200">All Files Well Organized!</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Click &quot;Scan &amp; Generate Suggestions&quot; above at any time to scan newly uploaded documents for optimal folder routing.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {suggestions.map((sug) => (
                  <div
                    key={sug.id}
                    className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-4 hover:border-slate-700 transition"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-full text-[10px] font-semibold border uppercase',
                            sug.type === 'MOVE_FOLDER'
                              ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                              : sug.type === 'RENAME'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : sug.type === 'TAG'
                              ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          )}
                        >
                          {sug.type.replace('_', ' ')}
                        </span>
                        <span className="text-xs font-semibold text-slate-200 truncate">
                          {sug.fileName}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-mono">
                          {Math.round(sug.confidence * 100)}% Match
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span className="text-slate-400 line-through truncate max-w-xs">
                          {sug.currentValue || 'None'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="font-semibold text-indigo-300 truncate max-w-xs">
                          {sug.suggestedValue}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500">{sug.reason}</p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleDismissSuggestion(sug.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs font-medium transition"
                      >
                        Dismiss
                      </button>
                      <button
                        onClick={() => handleApplySuggestion(sug.id)}
                        disabled={actionLoading}
                        className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Apply</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 3: SMART FOLDERS ===================== */}
        {activeTab === 'smart-folders' && (
          <div className="h-full flex gap-5 max-w-6xl mx-auto">
            {/* Left: Smart Folders List */}
            <div className="w-72 bg-slate-900/60 rounded-2xl border border-slate-800 p-3 space-y-3 shrink-0 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Smart Virtual Folders
                </span>
                <button
                  onClick={() => setShowCreateSmartFolderModal(true)}
                  className="p-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition"
                  title="Create Smart Folder"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5 flex-1 overflow-y-auto">
                {smartFolders.map((folder) => {
                  const isSelected = folder.id === selectedSmartFolderId;
                  return (
                    <button
                      key={folder.id}
                      onClick={() => setSelectedSmartFolderId(folder.id)}
                      className={clsx(
                        'w-full text-left p-3 rounded-xl transition border text-xs flex items-center justify-between',
                        isSelected
                          ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 font-semibold shadow-md'
                          : 'bg-slate-950/60 hover:bg-slate-800/60 border-slate-800/80 text-slate-300'
                      )}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <FolderTree className="w-4 h-4 text-indigo-400 shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </div>
                      <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-[10px] font-mono text-slate-400">
                        {folder.matchCount || 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Files matching selected Smart Folder */}
            <div className="flex-1 bg-slate-900/60 rounded-2xl border border-slate-800 p-5 flex flex-col min-w-0">
              <div className="pb-3 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {smartFolders.find((f) => f.id === selectedSmartFolderId)?.name || 'Smart Folder Content'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Dynamic live matches based on active filter rules.
                  </p>
                </div>
                <span className="text-xs text-slate-400 font-mono">
                  {smartFolderFiles.length} {smartFolderFiles.length === 1 ? 'file' : 'files'}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto pt-3 space-y-2">
                {loadingSmartFolderFiles ? (
                  <div className="py-16 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                    <span>Evaluating rules...</span>
                  </div>
                ) : smartFolderFiles.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-500 space-y-2">
                    <FileText className="w-8 h-8 text-slate-600 mx-auto" />
                    <p>No files currently match this smart folder&apos;s rules.</p>
                  </div>
                ) : (
                  smartFolderFiles.map((file) => (
                    <div
                      key={file.id}
                      className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between text-xs hover:border-slate-700 transition"
                    >
                      <div className="flex items-center gap-3 truncate flex-1">
                        <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                        <div className="truncate">
                          <p className="font-semibold text-slate-200 truncate">{file.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatSize(file.size)} • {file.folderName ? `In ${file.folderName}` : 'Root'} • {new Date(file.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenFilePreview && (
                          <button
                            onClick={() => onOpenFilePreview(file)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                            title="Preview File"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 4: STORAGE INSIGHTS ===================== */}
        {activeTab === 'storage' && storageInsights && (
          <div className="space-y-6 max-w-5xl mx-auto">
            {/* Real Storage Breakdown Bar */}
            <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Measured Storage Distribution</h3>
                  <p className="text-xs text-slate-400">
                    Physical bytes measured across all formats and deduped objects.
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-indigo-400">
                  {formatSize(storageInsights.measuredUsedBytes)} / {formatSize(storageInsights.storageQuotaBytes)}
                </span>
              </div>

              {/* Multi-segment Progress Bar */}
              <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden flex">
                {storageInsights.breakdown.map((b) => (
                  <div
                    key={b.category}
                    style={{ width: `${b.percentage}%`, backgroundColor: b.color }}
                    title={`${b.label}: ${formatSize(b.bytes)} (${b.percentage.toFixed(1)}%)`}
                    className="h-full transition-all duration-300"
                  />
                ))}
              </div>

              {/* Legend */}
              <div className="grid grid-cols-4 gap-3 pt-2">
                {storageInsights.breakdown.map((b) => (
                  <div key={b.category} className="flex items-center gap-2 text-xs">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                    <span className="text-slate-300">{b.label}:</span>
                    <span className="font-semibold text-slate-100 font-mono">{formatSize(b.bytes)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Largest Files Table */}
            <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-white">Largest Files</h3>
              <div className="space-y-2">
                {storageInsights.largestFiles.map((f, i) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3 truncate">
                      <span className="font-mono text-slate-500 w-4">{i + 1}.</span>
                      <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="font-semibold text-slate-200 truncate">{f.name}</span>
                    </div>

                    <div className="flex items-center gap-4 text-slate-400 font-mono shrink-0">
                      <span>{f.folderName ? `/${f.folderName}` : '/'}</span>
                      <span className="text-slate-200 font-semibold">{formatSize(f.size)}</span>
                      {onOpenFilePreview && (
                        <button
                          onClick={() => onOpenFilePreview(f)}
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 5: AUDIT HISTORY & UNDO ===================== */}
        {activeTab === 'audit' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
              <h3 className="text-sm font-bold text-white">Cleanup &amp; Organization Audit Log</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Every deletion and smart suggestion operation is logged here. You can revert any operation with 1-click.
              </p>
            </div>

            <div className="space-y-2">
              {auditLogs.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-500">
                  No cleanup actions recorded yet.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                            log.reverted
                              ? 'bg-slate-800 text-slate-400 border-slate-700'
                              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          )}
                        >
                          {log.reverted ? 'REVERTED' : 'APPLIED'}
                        </span>
                        <span className="font-semibold text-slate-200">{log.action}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {new Date(log.createdAt).toLocaleString()} • {log.action === 'TRASH_DUPLICATES' ? `${log.details?.files?.length || 0} files moved to Trash` : 'Suggestion applied'}
                      </p>
                    </div>

                    {!log.reverted && log.revertable && (
                      <button
                        onClick={() => handleUndo(log.id)}
                        disabled={actionLoading}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold text-xs flex items-center gap-1.5 transition disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo / Restore</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. MODAL: CONFIRM MOVE DUPLICATES TO TRASH */}
      {showTrashConfirmModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-rose-600/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Confirm Duplicate Cleanup</h3>
                <p className="text-xs text-slate-400">
                  Move {selectedFileIds.length} redundant duplicate files to Trash
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Files to Trash:</span>
                <span className="font-semibold text-slate-100">{selectedFileIds.length} copies</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Reclaimable Space:</span>
                <span className="font-semibold text-emerald-400 font-mono">
                  {formatSize(totalReclaimable)}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-[11px] leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>100% Safe:</strong> Files are soft-deleted into Trash (retained for 30 days) and can be restored anytime with a single click.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowTrashConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Cancel
              </button>
              <button
                onClick={handleTrashSelected}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg shadow-rose-600/30 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{actionLoading ? 'Moving to Trash...' : 'Confirm Move to Trash'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: CREATE SMART FOLDER */}
      {showCreateSmartFolderModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-indigo-400" />
                <h3 className="font-semibold text-sm text-white">Create Smart Virtual Folder</h3>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Folder Name</label>
                <input
                  type="text"
                  placeholder="e.g. Invoices 2025, Large PDFs..."
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Field</label>
                  <select
                    value={newRuleField}
                    onChange={(e) => setNewRuleField(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="category">Category</option>
                    <option value="extension">Extension</option>
                    <option value="size">Size</option>
                    <option value="name">Name</option>
                    <option value="isFavorite">Favorite</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Operator</label>
                  <select
                    value={newRuleOperator}
                    onChange={(e) => setNewRuleOperator(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="equals">Equals</option>
                    <option value="contains">Contains</option>
                    <option value="gt">Greater than</option>
                    <option value="lt">Less than</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Value</label>
                  {newRuleField === 'category' ? (
                    <select
                      value={newRuleValue}
                      onChange={(e) => setNewRuleValue(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="FINANCIAL">FINANCIAL</option>
                      <option value="ACADEMIC">ACADEMIC</option>
                      <option value="LEGAL">LEGAL</option>
                      <option value="IDENTITY">IDENTITY</option>
                      <option value="MEDIA">MEDIA</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. pdf, 1048576"
                      value={newRuleValue}
                      onChange={(e) => setNewRuleValue(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowCreateSmartFolderModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateSmartFolder}
                disabled={!newFolderName.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
              >
                Create Smart Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. TOAST NOTIFICATION WITH UNDO ACTION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-indigo-500/50 shadow-2xl rounded-2xl p-4 flex items-center gap-4 text-xs animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-slate-200">{toastMessage.text}</span>
          {toastMessage.auditId && (
            <button
              onClick={() => handleUndo(toastMessage.auditId!)}
              className="px-3 py-1 bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 font-semibold rounded-lg transition"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};
