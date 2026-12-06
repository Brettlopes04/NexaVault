'use client';

import React from 'react';
import { AlertTriangle, Trash2, X, FileText, Folder, FileEdit, HardDrive } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title?: string;
  itemName?: string;
  itemType?: 'file' | 'folder' | 'note' | 'document' | 'item';
  itemSize?: number;
  message?: string;
  isDeleting?: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  itemName = 'this item',
  itemType = 'file',
  itemSize,
  message,
  isDeleting = false,
  onClose,
  onConfirm,
}) => {
  // Handle ESC key to cancel
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formatSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return null;
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getItemIcon = () => {
    switch (itemType) {
      case 'folder':
        return <Folder className="w-5 h-5 text-indigo-400" />;
      case 'note':
        return <FileEdit className="w-5 h-5 text-emerald-400" />;
      default:
        return <FileText className="w-5 h-5 text-rose-400" />;
    }
  };

  const displayTitle = title || `Delete ${itemType.charAt(0).toUpperCase() + itemType.slice(1)}`;
  const displayMessage =
    message ||
    `Are you sure you want to delete this ${itemType}? It will be moved to Trash and can be restored or permanently removed within 30 days.`;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-5 shadow-2xl relative overflow-hidden"
      >
        {/* Subtle red background gradient accent */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 via-rose-600 to-amber-500" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0 text-rose-400 shadow-inner">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 id="confirm-delete-title" className="text-lg font-bold text-white leading-tight">
                {displayTitle}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Confirmation required</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Item Summary Box */}
        <div className="p-3.5 bg-slate-800/60 border border-slate-700/60 rounded-2xl flex items-center gap-3">
          <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800 shrink-0">
            {getItemIcon()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-200 truncate" title={itemName}>
              {itemName}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span className="capitalize">{itemType}</span>
              {formatSize(itemSize) && (
                <>
                  <span>•</span>
                  <span className="font-mono">{formatSize(itemSize)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Message */}
        <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 p-3 rounded-xl border border-slate-800/60">
          {displayMessage}
        </p>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={isDeleting}
            onClick={onConfirm}
            leftIcon={<Trash2 className="w-4 h-4" />}
            className="rounded-xl px-4 py-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30"
          >
            Delete {itemType.charAt(0).toUpperCase() + itemType.slice(1)}
          </Button>
        </div>
      </div>
    </div>
  );
};
