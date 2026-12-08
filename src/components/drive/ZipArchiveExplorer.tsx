'use client';

import React from 'react';
import {
  Folder,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  FileSpreadsheet,
  Search,
  Download,
  FolderOutput,
  ArrowLeft,
  ChevronRight,
  Lock,
  Loader2,
  AlertTriangle,
  Archive,
  Eye,
} from 'lucide-react';

export interface ArchiveEntryItem {
  path: string;
  name: string;
  parentPath: string;
  extension: string;
  isDirectory: boolean;
  size: number;
  compressedSize: number;
  encrypted: boolean;
  modifiedAt: string | null;
}

interface ArchiveResponse {
  archiveName: string;
  format: string;
  totalSize: number;
  totalFiles: number;
  totalFolders: number;
  totalUncompressedSize: number;
  hasEncryptedEntries: boolean;
  entries: ArchiveEntryItem[];
}

interface ZipArchiveExplorerProps {
  fileId: string;
  filename: string;
  fileSize: number;
  onDownloadArchive: () => void;
  onExtracted?: () => void;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus']);
const TEXT_EXTS = new Set([
  'txt', 'md', 'json', 'xml', 'html', 'css', 'scss', 'js', 'ts', 'jsx', 'tsx',
  'py', 'java', 'c', 'cpp', 'sql', 'yaml', 'yml', 'log', 'sh', 'ini', 'csv',
]);

export const ZipArchiveExplorer: React.FC<ZipArchiveExplorerProps> = ({
  fileId,
  filename,
  fileSize,
  onDownloadArchive,
  onExtracted,
}) => {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [archive, setArchive] = React.useState<ArchiveResponse | null>(null);
  const [currentDir, setCurrentDir] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [sortBy, setSortBy] = React.useState<'name' | 'size' | 'type' | 'date'>('name');
  const [sortAsc, setSortAsc] = React.useState(true);

  const [previewEntry, setPreviewEntry] = React.useState<ArchiveEntryItem | null>(null);
  const [entryText, setEntryText] = React.useState<string | null>(null);
  const [entryDocxHtml, setEntryDocxHtml] = React.useState<string | null>(null);
  const [entrySheet, setEntrySheet] = React.useState<any | null>(null);
  const [entryPptx, setEntryPptx] = React.useState<any | null>(null);
  const [entryError, setEntryError] = React.useState<string | null>(null);
  const [entryLoading, setEntryLoading] = React.useState(false);

  const [extractingMsg, setExtractingMsg] = React.useState<string | null>(null);
  const [extractStatus, setExtractStatus] = React.useState<string | null>(null);
  const [conflictPrompt, setConflictPrompt] = React.useState<{
    payload: any;
    existingName: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setArchive(null);
    setCurrentDir('');
    setPreviewEntry(null);

    fetch(`/api/files/${fileId}/archive`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to inspect archive (${res.status})`);
        return data;
      })
      .then((data) => {
        if (active) {
          setArchive(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Could not inspect archive');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fileId]);

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const openEntryPreview = async (entry: ArchiveEntryItem) => {
    setPreviewEntry(entry);
    setEntryText(null);
    setEntryDocxHtml(null);
    setEntrySheet(null);
    setEntryPptx(null);
    setEntryError(null);

    const ext = entry.extension.toLowerCase();
    const urlBase = `/api/files/${fileId}/archive/entry?path=${encodeURIComponent(entry.path)}`;

    if (IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext) || AUDIO_EXTS.has(ext) || ext === 'pdf') {
      return;
    }

    setEntryLoading(true);
    try {
      if (ext === 'docx' || ext === 'odt' || ext === 'rtf') {
        const res = await fetch(`${urlBase}&mode=docx-html`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to render document');
        setEntryDocxHtml(
          `<!doctype html><html><head><style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:24px;line-height:1.65;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #334155;padding:6px;}</style></head><body>${data.html || ''}</body></html>`
        );
      } else if (ext === 'xlsx' || ext === 'xls' || ext === 'ods') {
        const res = await fetch(`${urlBase}&mode=spreadsheet`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to parse spreadsheet');
        setEntrySheet(data);
      } else if (ext === 'pptx') {
        const res = await fetch(`${urlBase}&mode=pptx`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to parse presentation');
        setEntryPptx(data);
      } else if (TEXT_EXTS.has(ext)) {
        const res = await fetch(`${urlBase}&mode=preview`);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to load text');
        }
        const txt = await res.text();
        setEntryText(txt.slice(0, 100000));
      } else {
        setEntryError(`No inline renderer for .${ext || 'bin'} — click Download to save this entry.`);
      }
    } catch (err: any) {
      setEntryError(err.message || 'Failed to preview entry');
    } finally {
      setEntryLoading(false);
    }
  };

  const runExtract = async (payload: any) => {
    setExtractingMsg('Extracting to My Files...');
    setExtractStatus(null);
    try {
      const res = await fetch(`/api/files/${fileId}/archive/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.conflict) {
        setConflictPrompt({ payload, existingName: data.existingName });
        setExtractingMsg(null);
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || `Extraction failed (${res.status})`);
      }
      setExtractStatus(`Extracted ${data.extractedCount} file(s) into My Files.`);
      onExtracted?.();
    } catch (err: any) {
      setExtractStatus(`Error: ${err.message}`);
    } finally {
      setExtractingMsg(null);
    }
  };

  const visibleEntries = React.useMemo(() => {
    if (!archive) return [];
    const q = search.trim().toLowerCase();
    const list = q
      ? archive.entries.filter((e) => e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q))
      : archive.entries.filter((e) => e.parentPath === currentDir);

    return [...list].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'size') cmp = a.size - b.size;
      else if (sortBy === 'type') cmp = a.extension.localeCompare(b.extension);
      else if (sortBy === 'date') cmp = (a.modifiedAt || '').localeCompare(b.modifiedAt || '');
      return sortAsc ? cmp : -cmp;
    });
  }, [archive, currentDir, search, sortBy, sortAsc]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        <p className="text-sm font-medium">Reading archive directory ({formatSize(fileSize)})...</p>
      </div>
    );
  }

  if (error || !archive) {
    return (
      <div className="text-center space-y-4 max-w-md p-6 bg-slate-900 border border-slate-800 rounded-3xl">
        <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Archive inspection unavailable</h3>
        <p className="text-xs text-slate-400">{error || 'Unable to read archive contents.'}</p>
        <button
          onClick={onDownloadArchive}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl flex items-center justify-center gap-2 transition"
        >
          <Download className="w-4 h-4" />
          <span>Download Archive ({formatSize(fileSize)})</span>
        </button>
      </div>
    );
  }

  if (previewEntry) {
    const ext = previewEntry.extension.toLowerCase();
    const entryUrl = `/api/files/${fileId}/archive/entry?path=${encodeURIComponent(previewEntry.path)}&mode=preview`;
    const downloadUrl = `/api/files/${fileId}/archive/entry?path=${encodeURIComponent(previewEntry.path)}&mode=download`;

    return (
      <div className="w-full h-full flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-3">
          <button
            onClick={() => setPreviewEntry(null)}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Archive</span>
          </button>
          <span className="text-xs font-semibold text-white truncate">
            {previewEntry.path} ({formatSize(previewEntry.size)})
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => runExtract({ entryPath: previewEntry.path, conflictStrategy: 'ask' })}
              className="px-2.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded-lg text-xs font-medium flex items-center gap-1"
            >
              <FolderOutput className="w-3.5 h-3.5" />
              <span>Extract</span>
            </button>
            <a
              href={downloadUrl}
              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950">
          {entryLoading && <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />}
          {entryError && <p className="text-xs text-slate-300">{entryError}</p>}
          {!entryLoading && !entryError && IMAGE_EXTS.has(ext) && (
            <img src={entryUrl} alt={previewEntry.name} className="max-w-full max-h-full object-contain rounded-lg" />
          )}
          {!entryLoading && !entryError && VIDEO_EXTS.has(ext) && (
            <video controls src={entryUrl} className="max-w-full max-h-full rounded-xl" />
          )}
          {!entryLoading && !entryError && AUDIO_EXTS.has(ext) && (
            <audio controls src={entryUrl} className="w-80" />
          )}
          {!entryLoading && !entryError && ext === 'pdf' && (
            <iframe src={entryUrl} title={previewEntry.name} className="w-full h-full rounded-lg bg-white" />
          )}
          {entryDocxHtml && (
            <iframe sandbox="" srcDoc={entryDocxHtml} title={previewEntry.name} className="w-full h-full rounded-lg" />
          )}
          {entryText !== null && (
            <pre className="w-full h-full overflow-auto text-xs font-mono text-slate-200 whitespace-pre-wrap p-3 bg-slate-900 rounded-xl">
              {entryText}
            </pre>
          )}
          {entrySheet?.sheets?.[0] && (
            <div className="w-full h-full overflow-auto bg-slate-900 rounded-xl p-3">
              <table className="w-full text-xs text-left border-collapse">
                <tbody>
                  {entrySheet.sheets[0].rows.slice(0, 200).map((row: string[], ri: number) => (
                    <tr key={ri} className="border-b border-slate-800">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-2.5 py-1.5 border-r border-slate-800 text-slate-200 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {entryPptx?.slides && (
            <div className="w-full h-full overflow-auto space-y-4 p-2">
              {entryPptx.slides.map((s: any) => (
                <div key={s.index} className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
                  <p className="text-xs text-indigo-400 font-semibold mb-1">Slide {s.index}</p>
                  <h4 className="text-sm font-bold text-white mb-2">{s.title}</h4>
                  <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                    {s.bullets.map((b: string, idx: number) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const breadcrumbs = currentDir ? currentDir.split('/') : [];

  return (
    <div className="w-full h-full flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      {/* Archive Summary Bar */}
      <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <Archive className="w-4 h-4 text-indigo-400" />
          <span className="font-semibold text-white">{archive.format.toUpperCase()} Archive</span>
          <span>• {archive.totalFiles} files</span>
          <span>• {archive.totalFolders} folders</span>
          <span>• Compressed: {formatSize(archive.totalSize)}</span>
          <span>• Uncompressed: {formatSize(archive.totalUncompressedSize)}</span>
          {archive.hasEncryptedEntries && (
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Encrypted entries
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!!extractingMsg}
            onClick={() => runExtract({ extractAll: true, conflictStrategy: 'ask' })}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
          >
            <FolderOutput className="w-3.5 h-3.5" />
            <span>{extractingMsg || 'Extract All to My Files'}</span>
          </button>
        </div>
      </div>

      {extractStatus && (
        <div className="px-4 py-2 bg-indigo-950/60 border-b border-indigo-800/60 text-xs text-indigo-200 flex items-center justify-between">
          <span>{extractStatus}</span>
          <button onClick={() => setExtractStatus(null)} className="text-slate-400 hover:text-white">Dismiss</button>
        </div>
      )}

      {/* Navigation, Search & Sort Bar */}
      <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900">
        <div className="flex items-center gap-1 text-xs text-slate-300 overflow-x-auto">
          <button
            onClick={() => setCurrentDir('')}
            className="px-2 py-1 rounded hover:bg-slate-800 text-indigo-300 font-medium"
          >
            Root
          </button>
          {breadcrumbs.map((seg, i) => {
            const target = breadcrumbs.slice(0, i + 1).join('/');
            return (
              <React.Fragment key={target}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <button
                  onClick={() => setCurrentDir(target)}
                  className="px-2 py-1 rounded hover:bg-slate-800 text-slate-200 truncate max-w-[160px]"
                >
                  {seg}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inside archive..."
              className="pl-8 pr-3 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500 w-48"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="name">Sort: Name</option>
            <option value="size">Sort: Size</option>
            <option value="type">Sort: Type</option>
            <option value="date">Sort: Date</option>
          </select>
          <button
            onClick={() => setSortAsc((v) => !v)}
            className="px-2 py-1 bg-slate-800 rounded-lg text-xs text-slate-300"
          >
            {sortAsc ? '↑' : '↓'}
          </button>
        </div>
      </div>

      {/* Entries Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-950 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Size</th>
              <th className="px-3 py-2 font-medium">Compressed</th>
              <th className="px-4 py-2 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {visibleEntries.slice(0, 500).map((entry) => {
              const ext = entry.extension.toLowerCase();
              const Icon = entry.isDirectory
                ? Folder
                : IMAGE_EXTS.has(ext)
                ? ImageIcon
                : VIDEO_EXTS.has(ext)
                ? Film
                : AUDIO_EXTS.has(ext)
                ? Music
                : ext === 'xlsx' || ext === 'csv'
                ? FileSpreadsheet
                : FileText;

              return (
                <tr
                  key={entry.path}
                  className="hover:bg-slate-800/50 transition cursor-pointer"
                  onClick={() => (entry.isDirectory ? setCurrentDir(entry.path) : openEntryPreview(entry))}
                >
                  <td className="px-4 py-2.5 flex items-center gap-2.5 text-slate-200">
                    <Icon className={`w-4 h-4 shrink-0 ${entry.isDirectory ? 'text-amber-400' : 'text-indigo-400'}`} />
                    <span className="truncate max-w-xs font-medium">{entry.name}</span>
                    {entry.encrypted && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                  </td>
                  <td className="px-3 py-2.5 text-slate-400">
                    {entry.isDirectory ? 'Folder' : ext.toUpperCase() || 'FILE'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-300 tabular-nums">
                    {entry.isDirectory ? '—' : formatSize(entry.size)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-400 tabular-nums">
                    {entry.isDirectory ? '—' : formatSize(entry.compressedSize)}
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-1.5" onClick={(e) => e.stopPropagation()}>
                    {!entry.isDirectory && (
                      <>
                        <button
                          onClick={() => openEntryPreview(entry)}
                          title="Preview inside NexaVault"
                          className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`/api/files/${fileId}/archive/entry?path=${encodeURIComponent(entry.path)}&mode=download`}
                          title="Download entry"
                          className="inline-block p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                    <button
                      onClick={() =>
                        runExtract(
                          entry.isDirectory
                            ? { folderPath: entry.path, conflictStrategy: 'ask' }
                            : { entryPath: entry.path, conflictStrategy: 'ask' }
                        )
                      }
                      title="Extract into My Files"
                      className="p-1.5 rounded hover:bg-slate-700 text-indigo-300 hover:text-indigo-200"
                    >
                      <FolderOutput className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleEntries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                  No matching entries in this folder.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Conflict Modal */}
      {conflictPrompt && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h4 className="text-sm font-bold text-white">File Already Exists</h4>
            <p className="text-xs text-slate-300">
              <span className="font-semibold text-white">{conflictPrompt.existingName}</span> already exists in My Files.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={() => setConflictPrompt(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const p = { ...conflictPrompt.payload, conflictStrategy: 'skip' };
                  setConflictPrompt(null);
                  runExtract(p);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200"
              >
                Skip
              </button>
              <button
                onClick={() => {
                  const p = { ...conflictPrompt.payload, conflictStrategy: 'rename' };
                  setConflictPrompt(null);
                  runExtract(p);
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-xs text-white"
              >
                Keep Both
              </button>
              <button
                onClick={() => {
                  const p = { ...conflictPrompt.payload, conflictStrategy: 'replace' };
                  setConflictPrompt(null);
                  runExtract(p);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs text-white"
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
