'use client';

import React from 'react';
import {
  UploadCloud,
  CheckCircle2,
  XCircle,
  Minimize2,
  Maximize2,
  X,
  RefreshCw,
  FileText,
  Ban,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { formatEta, formatSpeed } from '@/lib/upload/resumableUploader';

export interface UploadTaskItem {
  id: string;
  filename: string;
  mimeType?: string;
  size: number;
  uploadedBytes?: number;
  progress: number;
  status: 'queued' | 'uploading' | 'paused' | 'processing' | 'completed' | 'error' | 'cancelled';
  speedBps?: number;
  etaSeconds?: number | null;
  error?: string;
  errorCode?: string;
}

interface UploadManagerProps {
  uploads: UploadTaskItem[];
  onCancelUpload: (id: string) => void;
  onPauseUpload?: (id: string) => void;
  onResumeUpload?: (id: string) => void;
  onRetryUpload?: (id: string) => void;
  onRemoveUpload?: (id: string) => void;
  onClearCompleted: () => void;
}

export const UploadManager: React.FC<UploadManagerProps> = ({
  uploads,
  onCancelUpload,
  onPauseUpload,
  onResumeUpload,
  onRetryUpload,
  onRemoveUpload,
  onClearCompleted,
}) => {
  const [isMinimized, setIsMinimized] = React.useState(false);

  if (uploads.length === 0) return null;

  const activeCount = uploads.filter(
    (u) => u.status === 'uploading' || u.status === 'queued' || u.status === 'processing'
  ).length;

  const formatSize = (bytes: number) => {
    const val = Math.max(0, Number(bytes) || 0);
    if (val < 1024) return `${val} B`;
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(val) / Math.log(k)));
    return `${parseFloat((val / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getExtLabel = (filename: string, mimeType?: string) => {
    const ext = filename.split('.').pop()?.toUpperCase();
    if (ext && ext.length <= 5) return ext;
    if (mimeType) return mimeType.split('/').pop()?.toUpperCase() || 'FILE';
    return 'FILE';
  };

  return (
    <div className="fixed bottom-5 right-5 w-[420px] max-w-[calc(100vw-2rem)] bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl shadow-[var(--nv-shadow-lg)] overflow-hidden z-50">
      {/* Header */}
      <div className="px-4 py-3 bg-[var(--nv-surface-2)] border-b border-[var(--nv-border)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <UploadCloud className="w-4 h-4 text-[#635BFF]" />
          <span className="text-xs font-semibold text-[var(--nv-text)]">
            {activeCount > 0
              ? `Uploading ${activeCount} item${activeCount > 1 ? 's' : ''}`
              : 'Uploads Complete'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onClearCompleted}
            title="Clear completed & failed"
            className="px-2 py-1 rounded text-[11px] text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] hover:bg-[var(--nv-surface)]"
          >
            Clear
          </button>
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            title={isMinimized ? 'Expand' : 'Minimize'}
            className="p-1 rounded text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] hover:bg-[var(--nv-surface)]"
          >
            {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onClearCompleted}
            title="Close"
            className="p-1 rounded text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] hover:bg-[var(--nv-surface)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body List */}
      {!isMinimized && (
        <div className="max-h-80 overflow-y-auto p-3 space-y-2.5 divide-y divide-[var(--nv-border)]">
          {uploads.map((task) => {
            const uploaded = task.uploadedBytes ?? (task.status === 'completed' ? task.size : 0);
            return (
              <div key={task.id} className="pt-2.5 first:pt-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 overflow-hidden min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#635BFF] shrink-0" />
                    <span className="truncate text-[var(--nv-text)] font-medium">{task.filename}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--nv-surface-2)] text-[9px] font-semibold text-[var(--nv-text-muted)] shrink-0">
                      {getExtLabel(task.filename, task.mimeType)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(task.status === 'uploading' || task.status === 'processing') && (
                      <span className="text-[#635BFF] font-semibold tabular-nums">
                        {task.status === 'processing' ? 'Finalizing...' : `${task.progress}%`}
                      </span>
                    )}
                    {task.status === 'paused' && (
                      <span className="text-amber-500 font-semibold text-[11px]">Paused</span>
                    )}
                    {task.status === 'completed' && (
                      <CheckCircle2 className="w-4 h-4 text-[#12B76A]" />
                    )}
                    {task.status === 'error' && <XCircle className="w-4 h-4 text-[#F04438]" />}
                    {task.status === 'cancelled' && <Ban className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />}

                    {task.status === 'uploading' && onPauseUpload && (
                      <button
                        onClick={() => onPauseUpload(task.id)}
                        title="Pause upload"
                        className="p-0.5 text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]"
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {task.status === 'paused' && onResumeUpload && (
                      <button
                        onClick={() => onResumeUpload(task.id)}
                        title="Resume upload"
                        className="p-0.5 text-[#635BFF] hover:opacity-80"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(task.status === 'uploading' || task.status === 'queued' || task.status === 'paused') && (
                      <button
                        onClick={() => onCancelUpload(task.id)}
                        title="Cancel upload"
                        className="p-0.5 text-[var(--nv-text-muted)] hover:text-[#F04438]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(task.status === 'error' || task.status === 'cancelled') && onRetryUpload && (
                      <button
                        onClick={() => onRetryUpload(task.id)}
                        title="Retry upload"
                        className="p-0.5 text-[var(--nv-text-muted)] hover:text-[#635BFF]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(task.status === 'completed' || task.status === 'error' || task.status === 'cancelled') &&
                      onRemoveUpload && (
                        <button
                          onClick={() => onRemoveUpload(task.id)}
                          title="Remove from queue"
                          className="p-0.5 text-[var(--nv-text-muted)] hover:text-[#F04438]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>
                </div>

                {/* Progress bar */}
                {(task.status === 'uploading' ||
                  task.status === 'processing' ||
                  task.status === 'queued' ||
                  task.status === 'paused') && (
                  <div className="w-full h-1.5 bg-[var(--nv-surface-2)] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        task.status === 'paused' ? 'bg-amber-500' : 'bg-[#635BFF]'
                      }`}
                      style={{ width: `${Math.max(2, task.progress)}%` }}
                    />
                  </div>
                )}

                {/* Detailed metrics */}
                <div className="flex items-center justify-between text-[10px] text-[var(--nv-text-muted)] gap-2">
                  <span>
                    {formatSize(uploaded)} / {formatSize(task.size)}
                  </span>
                  {task.status === 'uploading' && (
                    <span className="tabular-nums">
                      {formatSpeed(task.speedBps || 0)} · {formatEta(task.etaSeconds ?? null)} left
                    </span>
                  )}
                  {task.status === 'completed' && <span className="text-[#12B76A] font-medium">Stored & Verified</span>}
                </div>

                {task.error && (
                  <p className="text-[11px] text-[#F04438] leading-snug">{task.error}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
