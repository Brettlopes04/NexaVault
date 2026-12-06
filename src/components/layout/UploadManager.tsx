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
} from 'lucide-react';

export interface UploadTaskItem {
  id: string;
  filename: string;
  size: number;
  progress: number;
  status: 'queued' | 'uploading' | 'processing' | 'completed' | 'error' | 'cancelled';
  speed?: string;
  error?: string;
}

interface UploadManagerProps {
  uploads: UploadTaskItem[];
  onCancelUpload: (id: string) => void;
  onRetryUpload?: (id: string) => void;
  onClearCompleted: () => void;
}

export const UploadManager: React.FC<UploadManagerProps> = ({
  uploads,
  onCancelUpload,
  onRetryUpload,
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

  return (
    <div className="fixed bottom-5 right-5 w-96 max-w-[calc(100vw-2rem)] bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl shadow-[var(--nv-shadow-lg)] overflow-hidden z-50">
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
        <div className="max-h-72 overflow-y-auto p-3 space-y-2.5 divide-y divide-[var(--nv-border)]">
          {uploads.map((task) => (
            <div key={task.id} className="pt-2 first:pt-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <div className="flex items-center gap-2 overflow-hidden min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[#635BFF] shrink-0" />
                  <span className="truncate text-[var(--nv-text)] font-medium">{task.filename}</span>
                  <span className="text-[10px] text-[var(--nv-text-muted)] shrink-0">
                    ({formatSize(task.size)})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(task.status === 'uploading' || task.status === 'processing') && (
                    <span className="text-[#635BFF] font-semibold tabular-nums">
                      {task.status === 'processing' ? 'Processing' : `${task.progress}%`}
                    </span>
                  )}
                  {task.status === 'completed' && (
                    <CheckCircle2 className="w-4 h-4 text-[#12B76A]" />
                  )}
                  {task.status === 'error' && <XCircle className="w-4 h-4 text-[#F04438]" />}
                  {task.status === 'cancelled' && <Ban className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />}

                  {(task.status === 'uploading' || task.status === 'queued') && (
                    <button
                      onClick={() => onCancelUpload(task.id)}
                      title="Cancel upload"
                      className="text-[var(--nv-text-muted)] hover:text-[#F04438]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {(task.status === 'error' || task.status === 'cancelled') && onRetryUpload && (
                    <button
                      onClick={() => onRetryUpload(task.id)}
                      title="Retry upload"
                      className="text-[var(--nv-text-muted)] hover:text-[#635BFF]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {(task.status === 'uploading' || task.status === 'processing' || task.status === 'queued') && (
                <div className="w-full h-1.5 bg-[var(--nv-surface-2)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#635BFF] rounded-full transition-all duration-150"
                    style={{ width: `${Math.max(4, task.progress)}%` }}
                  />
                </div>
              )}

              {task.error && (
                <p className="text-[11px] text-[#F04438] truncate">{task.error}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
