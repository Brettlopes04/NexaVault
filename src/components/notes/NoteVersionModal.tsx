'use client';

import React, { useState, useEffect } from 'react';
import { NoteVersionData } from '@/types/notes';
import { History, RotateCcw, X, Clock, FileText, CheckCircle2, ShieldCheck, Tag, Mic, Paperclip, CheckSquare } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';
import { sanitizeRichHtml } from '@/lib/security/htmlSanitizer';

interface NoteVersionModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  currentVersion: number;
  onRestoreSuccess: (restoredNote: any) => void;
}

export const NoteVersionModal: React.FC<NoteVersionModalProps> = ({
  isOpen,
  onClose,
  noteId,
  currentVersion,
  onRestoreSuccess,
}) => {
  const [versions, setVersions] = useState<NoteVersionData[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<NoteVersionData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!isOpen || !noteId) return;

    setIsLoading(true);
    fetch(`/api/notes/${noteId}/versions`)
      .then((res) => (res.ok ? res.json() : Promise.reject('Failed to load versions')))
      .then((data) => {
        setVersions(data.versions || []);
        if (data.versions && data.versions.length > 0) {
          setSelectedVersion(data.versions[0]);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));
  }, [isOpen, noteId]);

  if (!isOpen) return null;

  const handleRestore = async () => {
    if (!selectedVersion) return;
    setIsRestoring(true);
    try {
      const res = await fetch(`/api/notes/${noteId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId: selectedVersion.id }),
      });
      if (res.ok) {
        const data = await res.json();
        onRestoreSuccess(data.note);
        onClose();
      } else {
        alert('Failed to restore version');
      }
    } catch (err) {
      console.error(err);
      alert('Network error while restoring version');
    } finally {
      setIsRestoring(false);
    }
  };

  const getSourceBadge = (source?: string | null) => {
    switch (source) {
      case 'OFFLINE_SYNC':
        return <span className="text-[9px] font-semibold bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30">Offline Sync</span>;
      case 'VERSION_RESTORE':
        return <span className="text-[9px] font-semibold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">Rollback</span>;
      case 'CONFLICT_MERGE':
        return <span className="text-[9px] font-semibold bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded border border-purple-500/30">Merged</span>;
      case 'CONFLICT_OVERWRITE':
        return <span className="text-[9px] font-semibold bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded border border-rose-500/30">Force Overwrite</span>;
      case 'AI_ASSIST':
        return <span className="text-[9px] font-semibold bg-pink-500/20 text-pink-300 px-1.5 py-0.5 rounded border border-pink-500/30">AI Assist</span>;
      case 'MANUAL_SAVE':
        return <span className="text-[9px] font-semibold bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded border border-blue-500/30">Manual Save</span>;
      default:
        return <span className="text-[9px] font-semibold bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700">Auto Save</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Version History & Audit Log</h3>
              <p className="text-xs text-slate-400">
                Current Live Version: <span className="text-indigo-400 font-mono font-semibold">v{currentVersion}</span> &bull; Restoring creates a new revision without destroying intermediate versions
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex min-h-0 divide-x divide-slate-800">
          {/* Versions List Column */}
          <div className="w-80 overflow-y-auto p-4 space-y-2 shrink-0 bg-slate-950/40">
            {isLoading ? (
              <p className="text-xs text-slate-500 py-4 text-center">Loading version history...</p>
            ) : versions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No snapshots recorded yet.</p>
            ) : (
              versions.map((ver) => {
                const isSelected = selectedVersion?.id === ver.id;
                const isCurrent = ver.version === currentVersion;

                return (
                  <div
                    key={ver.id}
                    onClick={() => setSelectedVersion(ver)}
                    className={clsx(
                      'p-3 rounded-2xl cursor-pointer transition border text-left space-y-1.5',
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500/50 shadow-sm'
                        : 'bg-slate-900/60 hover:bg-slate-800/60 border-slate-800/80'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold font-mono text-slate-200">
                        Revision v{ver.version}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {getSourceBadge(ver.changeSource)}
                        {isCurrent && (
                          <span className="text-[9px] font-semibold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/20">
                            Current
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 font-medium truncate">{ver.title}</p>
                    <p className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      <span>{new Date(ver.createdAt).toLocaleString()}</span>
                    </p>
                    {ver.summary && (
                      <p className="text-[10px] text-indigo-300/80 italic pt-0.5">{ver.summary}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Version Preview Column */}
          <div className="flex-1 flex flex-col min-w-0 bg-slate-900/50">
            {selectedVersion ? (
              <div className="flex-1 flex flex-col p-6 overflow-hidden">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-lg font-bold text-white">{selectedVersion.title}</h4>
                      {getSourceBadge(selectedVersion.changeSource)}
                    </div>
                    <p className="text-xs text-slate-400">
                      Revision v{selectedVersion.version} &bull; Recorded {new Date(selectedVersion.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    onClick={handleRestore}
                    disabled={isRestoring || selectedVersion.version === currentVersion}
                    isLoading={isRestoring}
                    leftIcon={<RotateCcw className="w-4 h-4" />}
                    size="sm"
                    variant="primary"
                  >
                    {selectedVersion.version === currentVersion ? 'Active Version' : 'Restore This Version'}
                  </Button>
                </div>

                {/* Body Preview */}
                <div className="flex-1 overflow-y-auto pt-4 space-y-4 text-sm text-slate-200">
                  {/* Summary Callout */}
                  {selectedVersion.summary && (
                    <div className="p-3 bg-indigo-950/30 border border-indigo-500/20 rounded-xl text-xs text-indigo-300 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span><strong>Audit Note:</strong> {selectedVersion.summary}</span>
                    </div>
                  )}

                  {/* HTML / Text Content */}
                  <div
                    className="prose prose-invert max-w-none text-slate-300 bg-slate-950/40 p-4 rounded-xl border border-slate-800"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeRichHtml(
                        selectedVersion.content?.bodyHtml || `<p class="italic text-slate-500">${selectedVersion.content?.plainText || 'Empty body content'}</p>`
                      )
                    }}
                  />

                  {/* Multi-modal Components Overview */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Drawings summary */}
                    <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-700/60 text-xs text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-400 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Drawings</span>
                      </div>
                      <p className="text-slate-200 font-mono">
                        {selectedVersion.content?.drawings?.length || 0} stroke(s)
                      </p>
                    </div>

                    {/* Audio summary */}
                    <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-700/60 text-xs text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-400 flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-pink-400" />
                        <span>Voice Memos</span>
                      </div>
                      <p className="text-slate-200 font-mono">
                        {selectedVersion.content?.audioRecordings?.length || 0} recording(s)
                      </p>
                    </div>

                    {/* Attachments / Checklists */}
                    <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-700/60 text-xs text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-400 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Attachments</span>
                      </div>
                      <p className="text-slate-200 font-mono">
                        {selectedVersion.content?.attachments?.length || 0} file(s)
                      </p>
                    </div>
                  </div>

                  {/* Attachments list if any */}
                  {selectedVersion.content?.attachments && selectedVersion.content.attachments.length > 0 && (
                    <div className="p-3 bg-slate-800/30 rounded-xl border border-slate-800 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-400">Attached Files:</p>
                      <div className="space-y-1">
                        {selectedVersion.content.attachments.map((att) => (
                          <div key={att.id} className="text-xs text-slate-300 flex items-center justify-between">
                            <span className="truncate">{att.name}</span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {(att.size / 1024).toFixed(1)} KB
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
                Select a revision from the left to inspect its contents and audit history
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
