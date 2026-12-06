'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  GitMerge,
  Copy,
  Check,
  RotateCcw,
  X,
  FileText,
  Clock,
  ArrowRight,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';
import { UniversalNoteSchema } from '@/types/notes';

interface NoteConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  serverNote: {
    id: string;
    version: number;
    title: string;
    content: UniversalNoteSchema;
    tags?: string[];
    lastEditedAt?: string;
    updatedAt?: string;
  } | null;
  localPayload: {
    id?: string;
    version?: number;
    title: string;
    content: UniversalNoteSchema;
    plainText?: string;
    tags?: string[];
    lastEditedAt?: string;
  } | null;
  onResolved: (note: any) => void;
  onOpenVersionHistory?: () => void;
}

export const NoteConflictModal: React.FC<NoteConflictModalProps> = ({
  isOpen,
  onClose,
  noteId,
  serverNote,
  localPayload,
  onResolved,
  onOpenVersionHistory,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showManualMerge, setShowManualMerge] = useState(false);
  const [mergedTitle, setMergedTitle] = useState(localPayload?.title || serverNote?.title || '');
  const [mergedText, setMergedText] = useState(() => {
    const serverTxt = serverNote?.content?.plainText || '';
    const localTxt = localPayload?.content?.plainText || localPayload?.plainText || '';
    if (serverTxt === localTxt) return serverTxt;
    return `${serverTxt}\n\n--- [Local Changes] ---\n${localTxt}`;
  });

  if (!isOpen || !serverNote || !localPayload) return null;

  const handleResolve = async (
    resolution: 'KEEP_SERVER' | 'OVERWRITE_FORCE' | 'SAVE_COPY' | 'MANUAL_MERGE'
  ) => {
    setIsSubmitting(true);
    try {
      let bodyData: any = {
        noteId,
        resolution,
        localPayload,
      };

      if (resolution === 'MANUAL_MERGE') {
        const mergedContent: UniversalNoteSchema = {
          ...(serverNote.content || localPayload.content),
          bodyHtml: `<p>${mergedText.replace(/\n/g, '<br/>')}</p>`,
          plainText: mergedText,
        };
        bodyData.mergedTitle = mergedTitle.trim() || serverNote.title;
        bodyData.mergedContent = mergedContent;
      }

      const res = await fetch('/api/notes/conflicts/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
      });

      if (res.ok) {
        const data = await res.json();
        onResolved(data.note);
        onClose();
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Failed to resolve conflict');
      }
    } catch (err: any) {
      console.error('Error resolving conflict:', err);
      alert('Network error while resolving conflict');
    } finally {
      setIsSubmitting(false);
    }
  };

  const serverDrawingCount = serverNote.content?.drawings?.length || 0;
  const localDrawingCount = localPayload.content?.drawings?.length || 0;
  const serverAudioCount = serverNote.content?.audioRecordings?.length || 0;
  const localAudioCount = localPayload.content?.audioRecordings?.length || 0;
  const serverAttachmentsCount = serverNote.content?.attachments?.length || 0;
  const localAttachmentsCount = localPayload.content?.attachments?.length || 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-rose-500/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                Simultaneous Edit Conflict Detected
                <span className="text-[10px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded-full border border-rose-500/40">
                  Version Mismatch
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                This note was modified elsewhere on the server while you were editing. Choose how to reconcile the versions.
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

        {/* Comparison Columns */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Server Version Card */}
            <div className="bg-slate-950/60 border border-indigo-500/30 rounded-2xl p-4 flex flex-col space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  Server Active Version (v{serverNote.version})
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {serverNote.lastEditedAt ? new Date(serverNote.lastEditedAt).toLocaleTimeString() : 'Recent'}
                </span>
              </div>
              <h4 className="text-sm font-semibold text-white">{serverNote.title}</h4>
              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 max-h-40 overflow-y-auto font-mono whitespace-pre-wrap">
                {serverNote.content?.plainText || '(No plain text available)'}
              </div>
              <div className="text-[11px] text-slate-400 flex flex-wrap gap-2 pt-1 border-t border-slate-800/60">
                <span>Drawings: <strong className="text-slate-200">{serverDrawingCount}</strong></span>
                <span>Voice Notes: <strong className="text-slate-200">{serverAudioCount}</strong></span>
                <span>Attachments: <strong className="text-slate-200">{serverAttachmentsCount}</strong></span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => handleResolve('KEEP_SERVER')}
                className="w-full mt-2"
              >
                Keep Server Version
              </Button>
            </div>

            {/* Local Version Card */}
            <div className="bg-slate-950/60 border border-amber-500/30 rounded-2xl p-4 flex flex-col space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Your Local Offline Edits (v{localPayload.version || 1})
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  Unsaved / Local
                </span>
              </div>
              <h4 className="text-sm font-semibold text-white">{localPayload.title}</h4>
              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 max-h-40 overflow-y-auto font-mono whitespace-pre-wrap">
                {localPayload.content?.plainText || localPayload.plainText || '(No plain text available)'}
              </div>
              <div className="text-[11px] text-slate-400 flex flex-wrap gap-2 pt-1 border-t border-slate-800/60">
                <span>Drawings: <strong className="text-slate-200">{localDrawingCount}</strong></span>
                <span>Voice Notes: <strong className="text-slate-200">{localAudioCount}</strong></span>
                <span>Attachments: <strong className="text-slate-200">{localAttachmentsCount}</strong></span>
              </div>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => handleResolve('OVERWRITE_FORCE')}
                className="w-full mt-2 bg-amber-600 hover:bg-amber-500 text-white"
              >
                Overwrite Server (Keep Local)
              </Button>
            </div>
          </div>

          {/* Manual Merge Section */}
          {showManualMerge ? (
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-purple-400" />
                  Manual Text Merge Editor
                </h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMergedText(serverNote.content?.plainText || '')}
                    className="text-[10px] text-indigo-400 hover:underline"
                  >
                    Use Server Text
                  </button>
                  <span className="text-slate-600">&bull;</span>
                  <button
                    type="button"
                    onClick={() => setMergedText(localPayload.content?.plainText || localPayload.plainText || '')}
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Use Local Text
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-400">
                Inspect and edit the text below. Complex drawing strokes and media remain safely preserved from the chosen baseline.
              </p>
              <input
                type="text"
                value={mergedTitle}
                onChange={(e) => setMergedTitle(e.target.value)}
                placeholder="Merged Note Title"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
              <textarea
                value={mergedText}
                onChange={(e) => setMergedText(e.target.value)}
                rows={6}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 font-mono focus:outline-none focus:border-purple-500 resize-none"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowManualMerge(false)}
                >
                  Cancel Merge
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={isSubmitting}
                  onClick={() => handleResolve('MANUAL_MERGE')}
                  className="bg-purple-600 hover:bg-purple-500 text-white"
                >
                  Save Merged Note
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2">
            {onOpenVersionHistory && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenVersionHistory();
                }}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Browse Version History
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!showManualMerge && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowManualMerge(true)}
                leftIcon={<GitMerge className="w-3.5 h-3.5 text-purple-400" />}
              >
                Manual Text Merge
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              isLoading={isSubmitting}
              onClick={() => handleResolve('SAVE_COPY')}
              leftIcon={<Copy className="w-3.5 h-3.5 text-indigo-400" />}
            >
              Save as Copy
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
