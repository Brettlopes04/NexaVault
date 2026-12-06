'use client';

import React, { useEffect, useState } from 'react';
import { Folder, X, ChevronRight, Home } from 'lucide-react';

interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
}

interface FolderPickerModalProps {
  isOpen: boolean;
  mode: 'move' | 'copy';
  itemCount: number;
  excludeFolderIds?: string[];
  onClose: () => void;
  onConfirm: (targetFolderId: string | null) => Promise<void>;
}

export const FolderPickerModal: React.FC<FolderPickerModalProps> = ({
  isOpen,
  mode,
  itemCount,
  excludeFolderIds = [],
  onClose,
  onConfirm,
}) => {
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setSelectedFolderId(null);
    fetch('/api/drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'GET_FOLDER_TREE' }),
    })
      .then((r) => (r.ok ? r.json() : { folders: [] }))
      .then((data) => {
        const excluded = new Set(excludeFolderIds);
        setFolders((data.folders || []).filter((f: FolderNode) => !excluded.has(f.id)));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, excludeFolderIds]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm(selectedFolderId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-xl w-full max-w-md overflow-hidden shadow-[var(--nv-shadow-lg)] text-xs"
      >
        <div className="px-4 py-3 border-b border-[var(--nv-border)] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--nv-text)]">
            {mode === 'move' ? 'Move' : 'Copy'} {itemCount} item{itemCount > 1 ? 's' : ''} to...
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 max-h-72 overflow-y-auto space-y-1">
          <button
            onClick={() => setSelectedFolderId(null)}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition ${
              selectedFolderId === null
                ? 'bg-[var(--nv-accent-soft)] text-[var(--nv-accent-text)] font-semibold'
                : 'hover:bg-[var(--nv-surface-2)] text-[var(--nv-text)]'
            }`}
          >
            <Home className="w-4 h-4 text-[#635BFF]" />
            <span>My Files (Root)</span>
          </button>

          {loading ? (
            <p className="text-center py-6 text-[var(--nv-text-muted)]">Loading folders...</p>
          ) : (
            folders.map((folder) => (
              <button
                key={folder.id}
                onClick={() => setSelectedFolderId(folder.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition ${
                  selectedFolderId === folder.id
                    ? 'bg-[var(--nv-accent-soft)] text-[var(--nv-accent-text)] font-semibold'
                    : 'hover:bg-[var(--nv-surface-2)] text-[var(--nv-text)]'
                }`}
              >
                <ChevronRight className="w-3 h-3 text-[var(--nv-text-muted)]" />
                <Folder className="w-4 h-4 text-amber-500 fill-amber-400/25 shrink-0" />
                <span className="truncate">{folder.name}</span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--nv-border)] flex justify-end gap-2 bg-[var(--nv-surface-2)]/50">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-[var(--nv-text-muted)] hover:bg-[var(--nv-surface)]"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={submitting}
            className="px-4 py-1.5 rounded-lg bg-[#635BFF] text-white font-semibold hover:bg-[#5249F5] disabled:opacity-50"
          >
            {submitting
              ? mode === 'move'
                ? 'Moving...'
                : 'Copying...'
              : mode === 'move'
              ? 'Move Here'
              : 'Copy Here'}
          </button>
        </div>
      </div>
    </div>
  );
};
