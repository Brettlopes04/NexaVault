'use client';

import React from 'react';
import { X, Download, Share2, Star, Trash2, FileText, Calendar, HardDrive, Cpu, Tag, ScanText, History, Highlighter } from 'lucide-react';
import { clsx } from 'clsx';
import { VersionHistoryModal } from '@/components/recovery/VersionHistoryModal';

interface FilePreviewModalProps {
  file: any | null;
  onClose: () => void;
  onDownload: (file: any) => void;
  onShare: (file: any) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (item: any) => void;
  onOpenInDocStudio?: (file: any) => void;
  onAnnotateInNotes?: (file: any) => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  file,
  onClose,
  onDownload,
  onShare,
  onToggleFavorite,
  onDelete,
  onOpenInDocStudio,
  onAnnotateInNotes,
}) => {
  const [textContent, setTextContent] = React.useState<string | null>(null);
  const [docxHtml, setDocxHtml] = React.useState<string | null>(null);
  const [loadingText, setLoadingText] = React.useState(false);
  const [showVersionModal, setShowVersionModal] = React.useState(false);

  React.useEffect(() => {
    if (!file) return;
    const ext = (file.extension || '').toLowerCase();
    const isTextOrCode =
      file.mimeType.startsWith('text/') ||
      ['json', 'js', 'ts', 'jsx', 'tsx', 'py', 'html', 'css', 'scss', 'md', 'txt', 'csv', 'tsv', 'xml', 'yaml', 'yml', 'sql', 'log', 'sh', 'bat', 'ps1', 'java', 'c', 'cpp', 'go', 'rs', 'ini', 'env'].includes(ext);
    const isDocx =
      ext === 'docx' ||
      file.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    setDocxHtml(null);

    if (file.contentBase64 && isTextOrCode) {
      try {
        const raw = atob(file.contentBase64.split(',')[1] || file.contentBase64);
        setTextContent(raw.slice(0, 50000));
      } catch {
        setTextContent(file.contentBase64.slice(0, 50000));
      }
      setLoadingText(false);
      return;
    }

    if (isTextOrCode) {
      setLoadingText(true);
      fetch(`/api/files/${file.id}/preview?type=full`)
        .then((res) => res.text())
        .then((text) => {
          setTextContent(text.slice(0, 50000)); // limit preview
          setLoadingText(false);
        })
        .catch(() => setLoadingText(false));
    } else if (isDocx) {
      setTextContent(null);
      setLoadingText(true);
      fetch(`/api/files/${file.id}/preview?format=docx-html`)
        .then((res) => res.json())
        .then((data) => {
          const styled = `<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:24px;line-height:1.65;max-width:820px;margin:0 auto;}h1,h2,h3{color:#fff;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #334155;padding:6px 10px;}</style></head><body>${data.html || ''}</body></html>`;
          setDocxHtml(styled);
          setLoadingText(false);
        })
        .catch(() => setLoadingText(false));
    } else {
      setTextContent(null);
    }
  }, [file]);

  if (!file) return null;

  const extLower = (file.extension || '').toLowerCase();
  const isImage = file.mimeType.startsWith('image/');
  const isVideo = file.mimeType.startsWith('video/');
  const isAudio = file.mimeType.startsWith('audio/');
  const isPdf = extLower === 'pdf' || file.mimeType === 'application/pdf';

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3 overflow-hidden">
            <FileText className="w-5 h-5 text-indigo-400 shrink-0" />
            <h2 className="text-base font-semibold text-white truncate">{file.name}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowVersionModal(true)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition mr-1"
              title="View Version History & Upload Revisions"
            >
              <History className="w-3.5 h-3.5 text-indigo-400" />
              <span>Versions</span>
            </button>
            {onOpenInDocStudio && (
              <button
                onClick={() => {
                  onOpenInDocStudio(file);
                  onClose();
                }}
                className="px-3 py-1.5 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow mr-1"
                title="Open in Document Intelligence Studio"
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>Analyze in Studio</span>
              </button>
            )}
            {isPdf && onAnnotateInNotes && (
              <button
                onClick={() => {
                  onAnnotateInNotes(file);
                  onClose();
                }}
                className="px-3 py-1.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow mr-1"
                title="Open and Annotate in NexaVault Notes"
              >
                <Highlighter className="w-3.5 h-3.5" />
                <span>Annotate in Notes</span>
              </button>
            )}
            <button
              onClick={() => onToggleFavorite(file.id)}
              className="p-2 text-slate-400 hover:text-amber-400 rounded-xl hover:bg-slate-800"
            >
              <Star className={clsx('w-5 h-5', file.isFavorite && 'text-amber-400 fill-amber-400')} />
            </button>
            <button
              onClick={() => onShare(file)}
              className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800"
            >
              <Share2 className="w-5 h-5" />
            </button>
            <button
              onClick={() => onDownload(file)}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                onDelete(file);
                onClose();
              }}
              title="Delete file"
              className="p-2 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-slate-800"
            >
              <Trash2 className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Viewer Body */}
        <div className="flex-1 bg-slate-950 p-6 overflow-auto flex items-center justify-center relative">
          {isImage && (
            <img
              src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
              alt={file.name}
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
            />
          )}

          {isVideo && (
            <video
              controls
              autoPlay
              src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
              poster={`/api/files/${file.id}/preview?type=thumb`}
              className="max-w-full max-h-full rounded-2xl shadow-2xl"
            />
          )}

          {isAudio && (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl flex flex-col items-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-indigo-600/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                <FileText className="w-8 h-8" />
              </div>
              <audio controls src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`} className="w-80" />
            </div>
          )}

          {isPdf && (
            <iframe
              src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
              title={file.name}
              className="w-full h-full rounded-xl border border-slate-800 bg-white"
            />
          )}

          {docxHtml !== null && (
            <iframe
              sandbox=""
              srcDoc={docxHtml}
              title={file.name}
              className="w-full h-full rounded-xl border border-slate-800 bg-slate-900"
            />
          )}

          {textContent !== null && (
            <div className="w-full h-full bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-auto font-mono text-xs text-slate-300">
              {loadingText ? <p>Loading code preview...</p> : <pre className="whitespace-pre-wrap">{textContent}</pre>}
            </div>
          )}

          {!isImage && !isVideo && !isAudio && !isPdf && docxHtml === null && textContent === null && (
            <div className="text-center space-y-4 max-w-sm p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 text-indigo-400 mx-auto flex items-center justify-center border border-indigo-500/30">
                <FileText className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-white">No inline preview available</h3>
              <p className="text-xs text-slate-400">
                This file format ({file.extension.toUpperCase()}) can be downloaded safely to your local computer.
              </p>
              <button
                onClick={() => onDownload(file)}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl flex items-center justify-center gap-2 transition"
              >
                <Download className="w-4 h-4" />
                <span>Download File ({formatSize(file.size)})</span>
              </button>
            </div>
          )}
        </div>

        {/* Metadata Footer Panel */}
        <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-indigo-400" />
              <span>{formatSize(file.size)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-violet-400" />
              <span>{file.mimeType}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-400" />
              <span>{new Date(file.createdAt).toLocaleDateString()}</span>
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-500">ID: {file.id}</span>
        </div>
      </div>

      {showVersionModal && (
        <VersionHistoryModal
          file={file}
          isOpen={showVersionModal}
          onClose={() => setShowVersionModal(false)}
        />
      )}
    </div>
  );
};
