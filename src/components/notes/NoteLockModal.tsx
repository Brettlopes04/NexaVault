'use client';

import React, { useState } from 'react';
import { Lock, Shield, ShieldAlert, KeyRound, AlertTriangle, EyeOff, X, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useVault } from '@/components/vault/VaultContext';
import { encryptVaultPayload } from '@/lib/crypto/vaultCrypto';
import { NoteItemData } from '@/types/notes';

interface NoteLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  note: NoteItemData;
  onLocked: (updatedNote: NoteItemData) => void;
}

export const NoteLockModal: React.FC<NoteLockModalProps> = ({
  isOpen,
  onClose,
  note,
  onLocked,
}) => {
  const { isUnlocked: isVaultUnlocked, vaultKey } = useVault();
  const [lockType, setLockType] = useState<'COSMETIC' | 'ENCRYPTED'>('COSMETIC');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleApplyLock = async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      if (lockType === 'ENCRYPTED') {
        if (!isVaultUnlocked || !vaultKey) {
          setError(
            'SecureVault must be unlocked first to encrypt note content with your 256-bit AES-GCM Vault Key. Please unlock your SecureVault in the sidebar or vault view.'
          );
          setIsSubmitting(false);
          return;
        }

        // Zero-knowledge client-side encryption using Vault Key
        const { encryptedData, iv } = await encryptVaultPayload(note.content, vaultKey);

        const res = await fetch(`/api/notes/${note.id}/lock`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lockType: 'ENCRYPTED',
            encryptedData,
            encryptionIv: iv,
          }),
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Failed to encrypt note');
        }

        const data = await res.json();
        onLocked({
          ...note,
          isLocked: true,
          lockType: 'ENCRYPTED',
          encryptedData,
          encryptionIv: iv,
          lockedAt: data.note?.lockedAt || new Date().toISOString(),
        });
        onClose();
      } else {
        // Cosmetic Privacy Lock
        const res = await fetch(`/api/notes/${note.id}/lock`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lockType: 'COSMETIC' }),
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Failed to apply privacy lock');
        }

        const data = await res.json();
        onLocked({
          ...note,
          isLocked: true,
          lockType: 'COSMETIC',
          lockedAt: data.note?.lockedAt || new Date().toISOString(),
        });
        onClose();
      }
    } catch (err: any) {
      console.error('Lock error:', err);
      setError(err.message || 'An unexpected error occurred while locking note.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Protect Note & Lock Content</h2>
              <p className="text-xs text-slate-400">Choose your privacy protection tier for &quot;{note.title}&quot;</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Tier Selection */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
              Protection Mode
            </label>

            {/* Option 1: Cosmetic Privacy Lock */}
            <div
              onClick={() => setLockType('COSMETIC')}
              className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3.5 ${
                lockType === 'COSMETIC'
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-300 ring-1 ring-amber-500/30'
                  : 'bg-slate-950/50 border-slate-800 hover:border-slate-700 text-slate-400'
              }`}
            >
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0 mt-0.5">
                <EyeOff className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-white">Cosmetic Privacy Lock</span>
                  {lockType === 'COSMETIC' && <CheckCircle2 className="w-4 h-4 text-amber-400" />}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Masks note content from screen lists and shoulder-surfers. Content is stored encrypted at rest on the server and requires your account password to reveal.
                </p>
                <div className="pt-1 text-[11px] text-amber-400/90 font-medium">
                  • Fully recoverable via account password or admin reset
                </div>
              </div>
            </div>

            {/* Option 2: Zero-Knowledge Cryptographic Lock */}
            <div
              onClick={() => setLockType('ENCRYPTED')}
              className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3.5 ${
                lockType === 'ENCRYPTED'
                  ? 'bg-purple-500/10 border-purple-500/40 text-purple-300 ring-1 ring-purple-500/30'
                  : 'bg-slate-950/50 border-slate-800 hover:border-slate-700 text-slate-400'
              }`}
            >
              <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 shrink-0 mt-0.5">
                <Shield className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-white">Zero-Knowledge Cryptographic Encryption</span>
                  {lockType === 'ENCRYPTED' && <CheckCircle2 className="w-4 h-4 text-purple-400" />}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  End-to-end client-side encryption using your 256-bit AES-GCM SecureVault Key. The server only ever stores ciphertext and has zero visibility into plaintext content.
                </p>
                <div className="pt-1 text-[11px] text-purple-400/90 font-medium">
                  • Recoverable ONLY with your SecureVault Master Password or 24-word Recovery Key
                </div>
              </div>
            </div>
          </div>

          {/* Recovery & Platform Guidance */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              <span>Recovery & Inactivity Policy</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Protected notes automatically re-lock after <strong>15 minutes of inactivity</strong>. Unlocked content resides exclusively in browser memory and is purged on timeout, locking, or logout.
            </p>
            <div className="pt-1 border-t border-slate-800/50 flex items-start gap-1.5 text-[10px] text-slate-500">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
              <span>
                <strong>Browser Security Notice:</strong> Web apps cannot protect against compromised operating systems, keyloggers, screen recording software, or direct memory dump inspections.
              </span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/60 flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleApplyLock}
            isLoading={isSubmitting}
            className={lockType === 'ENCRYPTED' ? 'bg-purple-600 hover:bg-purple-500' : 'bg-amber-600 hover:bg-amber-500'}
          >
            {lockType === 'ENCRYPTED' ? 'Encrypt & Lock Note' : 'Apply Privacy Lock'}
          </Button>
        </div>
      </div>
    </div>
  );
};
