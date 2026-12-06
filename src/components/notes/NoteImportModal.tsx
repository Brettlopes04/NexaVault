'use client';

import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  AlertTriangle,
  CheckCircle2,
  X,
  FileCode,
  FileCheck,
  Layers,
  Info,
  ArrowRight,
  Folder,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';
import { NoteFolderData } from '@/types/notes';

interface NoteImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  folders: NoteFolderData[];
  onImportSuccess: (importedNote: any) => void;
}

export const NoteImportModal: React.FC<NoteImportModalProps> = ({
  isOpen,
  onClose,
  folders,
  onImportSuccess,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [passphrase, setPassphrase] = useState<string>('');
  const [previewReport, setPreviewReport] = useState<any | null>(null);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setErrorMsg(null);
    setIsPreviewing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/notes/import/preview', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        setPreviewReport(data.report);
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || 'Failed to inspect file');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error uploading file preview');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!selectedFile) return;
    setIsImporting(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (targetFolderId) formData.append('folderId', targetFolderId);
      if (passphrase) formData.append('passphrase', passphrase);

      const res = await fetch('/api/notes/import', {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        onImportSuccess(data.note);
        onClose();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || 'Import failed');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error importing note');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Import Document into Notes</h3>
              <p className="text-xs text-slate-400">
                Supports Markdown, Word (.docx), PDF, HTML, Plain Text, and NexaVault backups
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

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">
          {/* File Upload Drop Zone */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            accept=".txt,.md,.markdown,.html,.htm,.docx,.pdf,.png,.jpg,.jpeg,.webp,.json,.nexanote,.enc,.sdoc,.spd"
            className="hidden"
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            className={clsx(
              'border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition',
              selectedFile
                ? 'border-indigo-500/50 bg-indigo-950/20'
                : 'border-slate-800 hover:border-slate-700 bg-slate-950/40 hover:bg-slate-900/60'
            )}
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto mb-3 text-indigo-400">
              <Upload className="w-6 h-6" />
            </div>
            {selectedFile ? (
              <div>
                <p className="text-sm font-bold text-white truncate max-w-sm mx-auto">{selectedFile.name}</p>
                <p className="text-xs text-indigo-400 mt-1">
                  {(selectedFile.size / 1024).toFixed(1)} KB &bull; Click to change file
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-slate-200">
                  Click to browse or drop document here
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  .docx, .pdf, .md, .html, .txt, .json, .nexanote
                </p>
              </div>
            )}
          </div>

          {/* Samsung Notes Native Callout */}
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-300 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-200">Importing from Samsung Notes?</p>
              <p className="text-[11px] text-amber-300/80 leading-relaxed">
                Samsung Notes proprietary binary files (.sdoc, .spd) use an undocumented encrypted container without a public specification. To import: In Samsung Notes, select <strong>Share/Save As &rarr; PDF, DOCX, or Text</strong>, then import that file here for 100% full content preservation.
              </p>
            </div>
          </div>

          {/* Validation Report & Preview */}
          {isPreviewing && (
            <p className="text-xs text-slate-400 text-center py-2 animate-pulse">
              Analyzing file structure & compatibility...
            </p>
          )}

          {previewReport && !isPreviewing && (
            <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Format: <span className="font-mono text-indigo-400">{previewReport.detectedFormat}</span>
                </span>
                <span className="text-[11px] text-slate-400">
                  {previewReport.wordCount} words detected
                </span>
              </div>

              <div>
                <p className="text-[11px] text-slate-400">Parsed Note Title:</p>
                <p className="text-sm font-semibold text-slate-200 truncate">{previewReport.parsedTitle}</p>
              </div>

              {previewReport.supportedFeatures?.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wider mb-1">
                    Preserved Features:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {previewReport.supportedFeatures.map((feat: string, i: number) => (
                      <span
                        key={i}
                        className="text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-md"
                      >
                        ✓ {feat}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {previewReport.unsupportedFeatures?.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider mb-1">
                    Limitations & Sanitization:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {previewReport.unsupportedFeatures.map((feat: string, i: number) => (
                      <span
                        key={i}
                        className="text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded-md"
                      >
                        ⚠ {feat}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Folder Destination */}
          <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 shrink-0">
              <Folder className="w-4 h-4 text-indigo-400" />
              <span>Target Folder:</span>
            </div>
            <select
              value={targetFolderId}
              onChange={(e) => setTargetFolderId(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">Root / Unfiled</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {/* Encrypted Passphrase if needed */}
          {previewReport?.detectedFormat === 'NEXANOTE_ENCRYPTED' && (
            <div className="p-4 bg-slate-950/60 border border-pink-500/20 rounded-2xl space-y-2">
              <label className="text-xs font-semibold text-pink-300">Backup Passphrase:</label>
              <input
                type="password"
                placeholder="Enter passphrase used when exporting this backup"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              />
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-end gap-3 shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!selectedFile || (previewReport && !previewReport.canImport)}
            isLoading={isImporting}
            onClick={handleExecuteImport}
            leftIcon={<Upload className="w-3.5 h-3.5" />}
          >
            Import Note
          </Button>
        </div>
      </div>
    </div>
  );
};
