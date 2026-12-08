'use client';

import React from 'react';
import {
  X,
  Download,
  Share2,
  Star,
  Trash2,
  FileText,
  Calendar,
  HardDrive,
  Tag,
  ScanText,
  History,
  Highlighter,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Copy,
  Check,
  Search,
  WrapText,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { clsx } from 'clsx';
import { VersionHistoryModal } from '@/components/recovery/VersionHistoryModal';
import { ZipArchiveExplorer } from '@/components/drive/ZipArchiveExplorer';

interface FilePreviewModalProps {
  file: any | null;
  onClose: () => void;
  onDownload: (file: any) => void;
  onShare: (file: any) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (item: any) => void;
  onOpenInDocStudio?: (file: any) => void;
  onAnnotateInNotes?: (file: any) => void;
  onRefreshDrive?: () => void;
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
  onRefreshDrive,
}) => {
  const [textContent, setTextContent] = React.useState<string | null>(null);
  const [docxHtml, setDocxHtml] = React.useState<string | null>(null);
  const [spreadsheet, setSpreadsheet] = React.useState<any | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = React.useState(0);
  const [sheetSearch, setSheetSearch] = React.useState('');
  const [pptxData, setPptxData] = React.useState<any | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = React.useState(0);
  const [binaryMeta, setBinaryMeta] = React.useState<any | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [showVersionModal, setShowVersionModal] = React.useState(false);

  // Image / PDF / Code / Media interactive controls
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [imgDims, setImgDims] = React.useState<{ w: number; h: number } | null>(null);
  const [wordWrap, setWordWrap] = React.useState(true);
  const [codeSearch, setCodeSearch] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [mediaError, setMediaError] = React.useState<string | null>(null);

  const modalBodyRef = React.useRef<HTMLDivElement | null>(null);
  const mediaRef = React.useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  React.useEffect(() => {
    if (!file) return;
    const ext = (file.extension || '').toLowerCase();
    const mime = (file.mimeType || '').toLowerCase();
    const nameLower = (file.name || '').toLowerCase();

    const isArchive =
      ['zip', 'tar', 'tgz', 'gz'].includes(ext) ||
      mime.includes('zip') ||
      mime.includes('tar') ||
      mime.includes('gzip') ||
      nameLower.endsWith('.tar.gz');

    const isTextOrCode =
      mime.startsWith('text/') ||
      [
        'json', 'js', 'ts', 'jsx', 'tsx', 'py', 'html', 'css', 'scss', 'md', 'txt',
        'tsv', 'xml', 'yaml', 'yml', 'sql', 'log', 'sh', 'bat', 'ps1', 'java',
        'c', 'cpp', 'go', 'rs', 'ini', 'env',
      ].includes(ext);

    const isWordDoc =
      ['docx', 'rtf', 'odt'].includes(ext) ||
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    const isSpreadsheet =
      ['xlsx', 'xls', 'csv', 'ods'].includes(ext) ||
      mime.includes('spreadsheetml') ||
      mime === 'text/csv';

    const isPptx =
      ext === 'pptx' ||
      mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

    const isImage = mime.startsWith('image/');
    const isVideo = mime.startsWith('video/');
    const isAudio = mime.startsWith('audio/');
    const isPdf = ext === 'pdf' || mime === 'application/pdf';

    setTextContent(null);
    setDocxHtml(null);
    setSpreadsheet(null);
    setActiveSheetIdx(0);
    setSheetSearch('');
    setPptxData(null);
    setActiveSlideIdx(0);
    setBinaryMeta(null);
    setZoom(1);
    setRotation(0);
    setImgDims(null);
    setCodeSearch('');
    setMediaError(null);
    setPlaybackRate(1);

    if (isArchive || isImage || isVideo || isAudio || isPdf) {
      setLoading(false);
      return;
    }

    if (file.contentBase64 && isTextOrCode) {
      try {
        const raw = atob(file.contentBase64.split(',')[1] || file.contentBase64);
        setTextContent(raw.slice(0, 100000));
      } catch {
        setTextContent(file.contentBase64.slice(0, 100000));
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    if (isSpreadsheet) {
      fetch(`/api/files/${file.id}/preview?format=spreadsheet`)
        .then((r) => r.json())
        .then((d) => {
          setSpreadsheet(d);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else if (isPptx) {
      fetch(`/api/files/${file.id}/preview?format=pptx`)
        .then((r) => r.json())
        .then((d) => {
          setPptxData(d);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else if (isWordDoc) {
      fetch(`/api/files/${file.id}/preview?format=docx-html`)
        .then((r) => r.json())
        .then((data) => {
          const styled = `<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:24px;line-height:1.65;max-width:820px;margin:0 auto;}h1,h2,h3{color:#fff;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #334155;padding:6px 10px;}</style></head><body>${data.html || ''}</body></html>`;
          setDocxHtml(styled);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else if (isTextOrCode) {
      fetch(`/api/files/${file.id}/preview?type=full`)
        .then((res) => res.text())
        .then((text) => {
          setTextContent(text.slice(0, 100000));
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else {
      fetch(`/api/files/${file.id}/preview?format=metadata`)
        .then((r) => r.json())
        .then((d) => {
          setBinaryMeta(d);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [file]);

  if (!file) return null;

  const extLower = (file.extension || '').toLowerCase();
  const mimeLower = (file.mimeType || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();

  const isArchive =
    ['zip', 'tar', 'tgz', 'gz'].includes(extLower) ||
    mimeLower.includes('zip') ||
    mimeLower.includes('tar') ||
    mimeLower.includes('gzip') ||
    nameLower.endsWith('.tar.gz');
  const isImage = mimeLower.startsWith('image/');
  const isVideo = mimeLower.startsWith('video/');
  const isAudio = mimeLower.startsWith('audio/');
  const isPdf = extLower === 'pdf' || mimeLower === 'application/pdf';

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const toggleFullscreen = () => {
    if (modalBodyRef.current && document.fullscreenEnabled) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else modalBodyRef.current.requestFullscreen().catch(() => {});
    }
  };

  const activeSheet = spreadsheet?.sheets?.[activeSheetIdx];
  const filteredSheetRows: string[][] = React.useMemo(() => {
    if (!activeSheet?.rows) return [];
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return activeSheet.rows;
    return activeSheet.rows.filter((r: string[]) => r.some((c) => c.toLowerCase().includes(q)));
  }, [activeSheet, sheetSearch]);

  const textLines = React.useMemo(() => {
    if (textContent === null) return [];
    const lines = textContent.split('\n');
    const q = codeSearch.trim().toLowerCase();
    return lines.map((line, idx) => ({
      num: idx + 1,
      text: line,
      matches: q ? line.toLowerCase().includes(q) : false,
    }));
  }, [textContent, codeSearch]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3 overflow-hidden">
            <FileText className="w-5 h-5 text-indigo-400 shrink-0" />
            <h2 className="text-base font-semibold text-white truncate">{file.name}</h2>
          </div>

          <div className="flex items-center gap-2">
            {(isImage || isPdf) && (
              <button
                onClick={toggleFullscreen}
                title="Fullscreen"
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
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
        <div ref={modalBodyRef} className="flex-1 bg-slate-950 p-4 sm:p-6 overflow-auto flex items-center justify-center relative">
          {isArchive && (
            <ZipArchiveExplorer
              fileId={file.id}
              filename={file.name}
              fileSize={file.size}
              onDownloadArchive={() => onDownload(file)}
              onExtracted={onRefreshDrive}
            />
          )}

          {isImage && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900/90 border border-slate-800 rounded-xl text-xs text-slate-300">
                <button onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))} className="p-1 hover:text-white" title="Zoom out">
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="tabular-nums w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} className="p-1 hover:text-white" title="Zoom in">
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button onClick={() => setZoom(1)} className="px-2 py-0.5 rounded bg-slate-800 hover:text-white">Fit</button>
                <button onClick={() => setRotation((r) => (r + 90) % 360)} className="p-1 hover:text-white" title="Rotate 90°">
                  <RotateCw className="w-4 h-4" />
                </button>
                {imgDims && (
                  <span className="text-slate-400 pl-2 border-l border-slate-700">
                    {imgDims.w} × {imgDims.h}
                  </span>
                )}
              </div>
              <div className="flex-1 w-full overflow-auto flex items-center justify-center">
                <img
                  src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
                  alt={file.name}
                  onLoad={(e) => setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                  className="max-w-full max-h-full object-contain rounded-xl shadow-2xl transition-transform duration-150"
                />
              </div>
            </div>
          )}

          {isVideo && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              {mediaError ? (
                <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl text-center space-y-3 max-w-md">
                  <p className="text-sm font-semibold text-white">Playback Codec Unsupported in Browser</p>
                  <p className="text-xs text-slate-400">{mediaError}</p>
                  <button
                    onClick={() => onDownload(file)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-medium"
                  >
                    Download Video ({formatSize(file.size)})
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={mediaRef as React.RefObject<HTMLVideoElement>}
                    controls
                    autoPlay
                    src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
                    poster={`/api/files/${file.id}/preview?type=thumb`}
                    onError={() => setMediaError('This video container/codec cannot be decoded natively by your browser.')}
                    className="max-w-full max-h-[calc(100%-40px)] rounded-2xl shadow-2xl"
                  />
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>Speed:</span>
                    {[0.5, 1, 1.25, 1.5, 2].map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          setPlaybackRate(r);
                          if (mediaRef.current) mediaRef.current.playbackRate = r;
                        }}
                        className={`px-2 py-0.5 rounded ${playbackRate === r ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {isAudio && (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl flex flex-col items-center space-y-5">
              <div className="w-20 h-20 rounded-full bg-indigo-600/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                <FileText className="w-8 h-8" />
              </div>
              <audio
                ref={mediaRef as React.RefObject<HTMLAudioElement>}
                controls
                src={file.contentBase64 || `/api/files/${file.id}/preview?type=full`}
                className="w-80 sm:w-96"
              />
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Speed:</span>
                {[0.5, 1, 1.25, 1.5, 2].map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      setPlaybackRate(r);
                      if (mediaRef.current) mediaRef.current.playbackRate = r;
                    }}
                    className={`px-2 py-0.5 rounded ${playbackRate === r ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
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

          {spreadsheet?.sheets && (
            <div className="w-full h-full flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {spreadsheet.sheets.map((s: any, idx: number) => (
                    <button
                      key={s.name}
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium ${
                        activeSheetIdx === idx ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      value={sheetSearch}
                      onChange={(e) => setSheetSearch(e.target.value)}
                      placeholder="Filter rows..."
                      className="pl-8 pr-3 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white w-44"
                    />
                  </div>
                  {activeSheet?.truncated && (
                    <span className="text-[11px] text-amber-400">Showing first 500 of {activeSheet.totalRows} rows</span>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <tbody>
                    {filteredSheetRows.map((row: string[], ri: number) => (
                      <tr key={ri} className={ri === 0 ? 'bg-slate-950 font-semibold text-white sticky top-0' : 'border-b border-slate-800/70 hover:bg-slate-800/40'}>
                        <td className="px-2.5 py-1.5 border-r border-slate-800 text-slate-500 tabular-nums w-10">{ri + 1}</td>
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-1.5 border-r border-slate-800 text-slate-200 whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {pptxData?.slides && (
            <div className="w-full h-full flex bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="w-48 border-r border-slate-800 bg-slate-950/60 overflow-y-auto p-2 space-y-2 hidden sm:block">
                {pptxData.slides.map((s: any, idx: number) => (
                  <button
                    key={s.index}
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs transition ${
                      activeSlideIdx === idx
                        ? 'border-indigo-500 bg-indigo-600/20 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="text-[10px] text-indigo-400 font-semibold">Slide {s.index}</div>
                    <div className="truncate font-medium">{s.title}</div>
                  </button>
                ))}
              </div>
              <div className="flex-1 flex flex-col p-6 overflow-auto">
                {pptxData.slides[activeSlideIdx] ? (
                  <div className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl p-8 flex flex-col justify-center space-y-4">
                    <span className="text-xs text-indigo-400 font-semibold">
                      Slide {activeSlideIdx + 1} of {pptxData.slides.length}
                    </span>
                    <h3 className="text-2xl font-bold text-white">{pptxData.slides[activeSlideIdx].title}</h3>
                    <ul className="list-disc pl-6 space-y-2 text-sm text-slate-300">
                      {pptxData.slides[activeSlideIdx].bullets.map((b: string, i: number) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No slides found in presentation.</p>
                )}
                <div className="pt-4 flex items-center justify-center gap-3">
                  <button
                    disabled={activeSlideIdx === 0}
                    onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 disabled:opacity-40 text-xs text-white flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </button>
                  <button
                    disabled={activeSlideIdx >= (pptxData.slides.length || 1) - 1}
                    onClick={() => setActiveSlideIdx((i) => Math.min(pptxData.slides.length - 1, i + 1))}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 disabled:opacity-40 text-xs text-white flex items-center gap-1"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {textContent !== null && (
            <div className="w-full h-full flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-2 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    placeholder="Find in file..."
                    className="pl-8 pr-3 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white w-48"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setWordWrap((w) => !w)}
                    className={`px-2.5 py-1 rounded-lg text-xs flex items-center gap-1 ${wordWrap ? 'bg-indigo-600/20 text-indigo-300' : 'bg-slate-800 text-slate-300'}`}
                  >
                    <WrapText className="w-3.5 h-3.5" /> Wrap
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(textContent);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-3 font-mono text-xs text-slate-300">
                {textLines.map((ln) => (
                  <div
                    key={ln.num}
                    className={`flex gap-4 px-2 rounded ${ln.matches ? 'bg-amber-500/20 text-amber-200' : 'hover:bg-slate-800/40'}`}
                  >
                    <span className="select-none text-slate-500 w-10 text-right shrink-0">{ln.num}</span>
                    <span className={wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}>{ln.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading && !isArchive && !isImage && !isVideo && !isAudio && !isPdf && (
            <p className="text-xs text-slate-400">Loading preview...</p>
          )}

          {binaryMeta && (
            <div className="text-center space-y-4 max-w-md p-6 bg-slate-900 border border-slate-800 rounded-3xl">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 text-indigo-400 mx-auto flex items-center justify-center border border-indigo-500/30">
                {binaryMeta.executableWarning ? <ShieldAlert className="w-8 h-8 text-amber-400" /> : <FileText className="w-8 h-8" />}
              </div>
              <h3 className="text-base font-bold text-white">{binaryMeta.formatDescription}</h3>
              <div className="text-left text-xs bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 text-slate-300">
                <div><span className="text-slate-500">Magic Header:</span> <span className="font-mono">{binaryMeta.signature}</span></div>
                <div><span className="text-slate-500">MIME Type:</span> {file.mimeType}</div>
                <div><span className="text-slate-500">Size:</span> {formatSize(file.size)}</div>
                <div><span className="text-slate-500">Modified:</span> {new Date(file.updatedAt || file.createdAt).toLocaleString()}</div>
              </div>
              {binaryMeta.executableWarning && (
                <p className="text-[11px] text-amber-300">
                  Executable/installer files are never executed on the server or in the browser.
                </p>
              )}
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
