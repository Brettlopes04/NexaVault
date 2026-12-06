'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  History,
  Upload,
  Download,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  FileText,
  Clock,
  HardDrive,
  Copy,
  Check,
  RefreshCw,
  Info,
} from 'lucide-react';
import { clsx } from 'clsx';
import { FileVersionItem } from '@/lib/recovery/types';

interface VersionHistoryModalProps {
  file: any | null;
  isOpen: boolean;
  onClose: () => void;
  onVersionRestored?: () => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  file,
  isOpen,
  onClose,
  onVersionRestored,
}) => {
  const [versions, setVersions] = useState<FileVersionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const loadVersions = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/recovery/versions?fileId=${file.id}`);
      if (res.ok) {
        const data = await res.json();
        setVersions(data.versions || []);
      }
    } catch (err) {
      console.error('Failed to load file versions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && file) {
      loadVersions();
      setChangeSummary('');
    }
  }, [isOpen, file]);

  const handleUploadReplacement = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile || !file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('fileId', file.id);
      formData.append('file', selectedFile);
      if (changeSummary.trim()) {
        formData.append('changeSummary', changeSummary.trim());
      }

      const res = await fetch('/api/recovery/versions', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        setChangeSummary('');
        await loadVersions();
        if (onVersionRestored) onVersionRestored();
      }
    } catch (err) {
      console.error('Failed to upload revision:', err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!file || restoringId) return;
    setRestoringId(versionId);
    try {
      const res = await fetch(`/api/recovery/versions/${versionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: file.id }),
      });

      if (res.ok) {
        await loadVersions();
        if (onVersionRestored) onVersionRestored();
      }
    } catch (err) {
      console.error('Failed to restore version:', err);
    } finally {
      setRestoringId(null);
    }
  };

  const handleDeleteVersion = async (versionId: string) => {
    if (!file) return;
    try {
      const res = await fetch(`/api/recovery/versions/${versionId}?fileId=${file.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await loadVersions();
      }
    } catch (err) {
      console.error('Failed to delete version:', err);
    }
  };

  const copyHash = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  if (!isOpen || !file) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Version History</span>
                <span className="text-xs text-slate-400 font-normal truncate max-w-xs">
                  ({file.name})
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                All versions are preserved with immutable content hashes and rollback capability.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload New Revision Section */}
        <div className="p-4 bg-slate-950/60 border-b border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-indigo-400" />
              <span>Upload New Revision</span>
            </span>
            <span className="text-[11px] text-slate-500">Atomic replacement with verification</span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Optional revision notes (e.g., Updated section 3, fixed typo)..."
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleUploadReplacement}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="px-4 py-1.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl text-xs font-semibold shadow transition flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Upload className={clsx('w-3.5 h-3.5', uploading && 'animate-spin')} />
              <span>{uploading ? 'Storing...' : 'Choose File'}</span>
            </button>
          </div>
        </div>

        {/* Timeline Version List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
              <span>Loading version history...</span>
            </div>
          ) : versions.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No previous revisions recorded.
            </div>
          ) : (
            versions.map((v) => (
              <div
                key={v.id}
                className={clsx(
                  'p-3.5 rounded-2xl border transition text-xs space-y-2',
                  v.isCurrent
                    ? 'bg-indigo-950/20 border-indigo-500/40 shadow-sm'
                    : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border',
                        v.isCurrent
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      )}
                    >
                      v{v.versionNumber} {v.isCurrent && '• CURRENT'}
                    </span>

                    <span className="font-semibold text-slate-200">
                      {formatSize(v.size)}
                    </span>

                    <span className="text-[10px] text-slate-500 uppercase font-mono px-1.5 py-0.2 rounded bg-slate-800">
                      {v.changeSource}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`/api/recovery/versions/${v.id}?fileId=${file.id}`}
                      download
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                      title="Download this version"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>

                    {!v.isCurrent && (
                      <button
                        onClick={() => handleRestoreVersion(v.id)}
                        disabled={restoringId === v.id}
                        className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-medium transition flex items-center gap-1"
                        title="Restore this version as active"
                      >
                        <RotateCcw className={clsx('w-3 h-3', restoringId === v.id && 'animate-spin')} />
                        <span>Restore</span>
                      </button>
                    )}

                    {!v.isCurrent && (
                      <button
                        onClick={() => handleDeleteVersion(v.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-400 hover:text-rose-400 transition"
                        title="Delete this historical version"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {v.changeSummary && (
                  <p className="text-[11px] text-slate-300 pl-1">{v.changeSummary}</p>
                )}

                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-800/60 font-mono">
                  <span>{new Date(v.createdAt).toLocaleString()}</span>
                  {v.contentHash && (
                    <button
                      onClick={() => copyHash(v.contentHash)}
                      className="flex items-center gap-1 hover:text-slate-300 transition"
                      title="Click to copy SHA-256 hash"
                    >
                      <span>SHA: {v.contentHash.slice(0, 8)}...{v.contentHash.slice(-6)}</span>
                      {copiedHash === v.contentHash ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-900 border-t border-slate-800 text-center text-[11px] text-slate-500">
          Restoring an older version creates a new auditable revision state without destroying history.
        </div>
      </div>
    </div>
  );
};
