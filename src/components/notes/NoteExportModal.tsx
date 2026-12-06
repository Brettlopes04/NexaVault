'use client';

import React, { useState } from 'react';
import {
  Download,
  FileText,
  FileCode,
  Globe,
  Image as ImageIcon,
  Lock,
  HardDrive,
  CheckCircle2,
  X,
  FileCheck,
  ShieldCheck,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';

interface NoteExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  note: any;
}

export const NoteExportModal: React.FC<NoteExportModalProps> = ({ isOpen, onClose, note }) => {
  const [selectedFormat, setSelectedFormat] = useState<string>('pdf');
  const [saveToDrive, setSaveToDrive] = useState<boolean>(false);
  const [pdfMode, setPdfMode] = useState<'rendered' | 'original' | 'annotated'>('rendered');
  const [passphrase, setPassphrase] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen || !note) return null;

  const formats = [
    {
      id: 'pdf',
      name: 'PDF Document (.pdf)',
      desc: 'Paginated document with headers, footers & vector drawings',
      icon: FileText,
      color: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
    },
    {
      id: 'docx',
      name: 'Word Document (.docx)',
      desc: 'Standard Microsoft Word document with headings & lists',
      icon: FileCheck,
      color: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
    },
    {
      id: 'md',
      name: 'Markdown (.md)',
      desc: 'Clean markdown with task lists, code blocks & tags',
      icon: FileCode,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    },
    {
      id: 'html',
      name: 'Standalone HTML (.html)',
      desc: 'Fully styled web document with embedded CSS styling',
      icon: Globe,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    },
    {
      id: 'png',
      name: 'PNG Image Card (.png)',
      desc: 'Crisp high-resolution visual note preview graphic',
      icon: ImageIcon,
      color: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
    },
    {
      id: 'txt',
      name: 'Plain Text (.txt)',
      desc: 'Raw text transcript and checklist tasks',
      icon: FileText,
      color: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
    },
    {
      id: 'json',
      name: 'Universal JSON (.json)',
      desc: 'Full structured interchange format with all media schemas',
      icon: Layers,
      color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
    },
    {
      id: 'encrypted',
      name: 'Encrypted Backup (.nexanote)',
      desc: 'Authenticated AES-256-GCM zero-knowledge portable backup',
      icon: Lock,
      color: 'text-pink-400 bg-pink-500/10 border-pink-500/30',
    },
  ];

  const hasPdfAttached = Boolean(note.content?.pdfDocument?.fileId);

  const handleExecuteExport = async () => {
    setIsExporting(true);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/notes/${note.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: selectedFormat,
          saveToDrive,
          pdfMode: hasPdfAttached ? pdfMode : 'rendered',
          passphrase: selectedFormat === 'encrypted' ? passphrase : undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Export failed');
      }

      if (saveToDrive) {
        const data = await res.json();
        setSuccessMessage(`Saved to NexaVault Drive as "${data.filename}"`);
      } else {
        const blob = await res.blob();
        const disposition = res.headers.get('Content-Disposition') || '';
        let filename = `${(note.title || 'note').toLowerCase()}.${selectedFormat}`;
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];

        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMessage(`Downloaded "${filename}"`);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to export note');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Export & Download Note</h3>
              <p className="text-xs text-slate-400 truncate max-w-md">
                "{note.title}" &bull; Select format and destination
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
          {/* Format Selection Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {formats.map((fmt) => {
              const Icon = fmt.icon;
              const isSelected = selectedFormat === fmt.id;
              return (
                <div
                  key={fmt.id}
                  onClick={() => setSelectedFormat(fmt.id)}
                  className={clsx(
                    'p-3 rounded-2xl border cursor-pointer transition text-left flex items-start gap-3',
                    isSelected
                      ? 'bg-indigo-600/15 border-indigo-500 shadow-sm'
                      : 'bg-slate-950/40 border-slate-800 hover:bg-slate-800/40'
                  )}
                >
                  <div className={clsx('w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5', fmt.color)}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{fmt.name}</span>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-snug line-clamp-2 mt-0.5">
                      {fmt.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Conditional Options */}
          {selectedFormat === 'pdf' && hasPdfAttached && (
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-2">
              <label className="text-xs font-semibold text-slate-300">PDF Export Mode:</label>
              <div className="grid grid-cols-3 gap-2">
                {(['rendered', 'original', 'annotated'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPdfMode(m)}
                    className={clsx(
                      'px-3 py-2 rounded-xl text-xs font-medium border capitalize transition',
                      pdfMode === m
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    )}
                  >
                    {m === 'rendered' ? 'Rendered Page' : m === 'original' ? 'Original PDF' : 'Burned Annotations'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedFormat === 'encrypted' && (
            <div className="p-4 bg-slate-950/60 border border-pink-500/20 rounded-2xl space-y-2">
              <label className="text-xs font-semibold text-pink-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-pink-400" />
                <span>Custom Passphrase (Optional):</span>
              </label>
              <input
                type="password"
                placeholder="Leave blank for sovereign account key, or enter a backup password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-pink-500"
              />
              <p className="text-[10px] text-slate-500">
                Uses authenticated AES-256-GCM encryption with 100,000 PBKDF2 iterations.
              </p>
            </div>
          )}

          {/* Drive Integration Toggle */}
          <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Save copy to NexaVault Drive</p>
                <p className="text-[11px] text-slate-400">Stores the generated file into your cloud files with deduplication</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={saveToDrive}
              onChange={(e) => setSaveToDrive(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-700 bg-slate-900 cursor-pointer"
            />
          </div>

          {/* Success Banner */}
          {successMessage && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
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
            isLoading={isExporting}
            onClick={handleExecuteExport}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            {saveToDrive ? 'Save to Drive' : 'Download File'}
          </Button>
        </div>
      </div>
    </div>
  );
};
