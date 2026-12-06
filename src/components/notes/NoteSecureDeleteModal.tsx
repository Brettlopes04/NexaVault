'use client';

import React, { useState } from 'react';
import { AlertTriangle, Trash2, X, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NoteSecureDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  noteTitle: string;
  onDeleted: (noteId: string) => void;
}

export const NoteSecureDeleteModal: React.FC<NoteSecureDeleteModalProps> = ({
  isOpen,
  onClose,
  noteId,
  noteTitle,
  onDeleted,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSecureDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Password is required to confirm secure shredding.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/notes/${noteId}/secure-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to shred note');
      }

      onDeleted(noteId);
      onClose();
    } catch (err: any) {
      console.error('Secure delete error:', err);
      setError(err.message || 'Shredding failed. Verify your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-slate-900 border border-rose-900/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-rose-900/30 flex items-center justify-between bg-rose-950/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Secure Shred Private Note</h2>
              <p className="text-xs text-rose-300">Irreversible Forensics Scrubbing</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSecureDelete} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-900/30 text-xs text-rose-300 leading-relaxed space-y-2">
            <p className="font-semibold text-rose-200">
              Are you sure you want to shred &quot;{noteTitle}&quot;?
            </p>
            <p className="text-slate-400 text-[11px]">
              This operation overwrites the database content fields with pseudo-random garbage before purging all associated version history, comments, and reminders. No recovery is possible.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Confirm Account Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to confirm"
                autoFocus
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2.5">
            <Button variant="ghost" size="sm" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              type="submit"
              isLoading={isSubmitting}
              className="bg-rose-600 hover:bg-rose-500 text-white font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              <span>Shred Permanently</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
