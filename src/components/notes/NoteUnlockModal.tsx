'use client';

import React, { useState } from 'react';
import { Lock, Unlock, KeyRound, AlertTriangle, X, Shield, Eye, EyeOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useVault } from '@/components/vault/VaultContext';
import { decryptVaultPayload } from '@/lib/crypto/vaultCrypto';
import { NoteItemData, UniversalNoteSchema } from '@/types/notes';

interface NoteUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  note: NoteItemData;
  onUnlocked: (unlockedNote: NoteItemData) => void;
  onRequestSecureDelete?: (noteId: string) => void;
}

export const NoteUnlockModal: React.FC<NoteUnlockModalProps> = ({
  isOpen,
  onClose,
  note,
  onUnlocked,
  onRequestSecureDelete,
}) => {
  const { isUnlocked: isVaultUnlocked, vaultKey, unlockVault } = useVault();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [permanentUnlock, setPermanentUnlock] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isEncrypted = note.lockType === 'ENCRYPTED';

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      if (isEncrypted) {
        let activeKey = vaultKey;

        // If vault is not already unlocked in memory, unlock using master password
        if (!activeKey) {
          if (!password) {
            setError('Please enter your SecureVault Master Password.');
            setIsSubmitting(false);
            return;
          }
          const unlocked = await unlockVault(password);
          if (!unlocked) {
            setError('Invalid Master Password. Could not unwrap Vault Key.');
            setIsSubmitting(false);
            return;
          }
        }

        // Fetch the raw encrypted payload from server if not already present on note object
        let encData = note.encryptedData;
        let encIv = note.encryptionIv;

        if (!encData || !encIv) {
          const res = await fetch(`/api/notes/${note.id}/unlock`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || 'Failed to retrieve encrypted note data');
          }
          const data = await res.json();
          encData = data.encryptedData;
          encIv = data.encryptionIv;
        }

        if (!encData || !encIv) {
          throw new Error('Encrypted payload missing on server record.');
        }

        // Decrypt zero-knowledge payload client-side
        const decryptedContent: UniversalNoteSchema = await decryptVaultPayload(
          encData,
          encIv,
          activeKey || vaultKey!
        );

        if (permanentUnlock) {
          // Send decrypted content back to server to permanently remove encryption
          const permRes = await fetch(`/api/notes/${note.id}/unlock`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              permanentUnlock: true,
              decryptedContent,
            }),
          });
          if (!permRes.ok) {
            const err = await permRes.json();
            throw new Error(err.error || 'Failed to remove encryption');
          }
          const permData = await permRes.json();
          onUnlocked(permData.note);
        } else {
          onUnlocked({
            ...note,
            content: decryptedContent,
            plainText: decryptedContent.plainText || '',
            isLocked: false,
          });
        }

        onClose();
      } else {
        // Cosmetic Privacy Unlock (Reauthentication via user password)
        if (!password) {
          setError('Password is required to unlock this note.');
          setIsSubmitting(false);
          return;
        }

        const res = await fetch(`/api/notes/${note.id}/unlock`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            password,
            permanentUnlock,
          }),
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Failed to unlock note');
        }

        const data = await res.json();
        onUnlocked(data.note);
        onClose();
      }
    } catch (err: any) {
      console.error('Unlock error:', err);
      setError(err.message || 'Unlock failed. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl border ${
                isEncrypted
                  ? 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
              }`}
            >
              {isEncrypted ? <Shield className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Unlock Protected Note</h2>
              <p className="text-xs text-slate-400">
                {isEncrypted ? 'Zero-Knowledge Encrypted Note' : 'Cosmetic Privacy Protected Note'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleUnlock} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-white truncate">&quot;{note.title}&quot;</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isEncrypted
                ? 'This note is protected with client-side AES-256-GCM encryption. Enter your SecureVault Master Password to decrypt content in memory.'
                : 'This note is locked with a cosmetic privacy screen. Enter your NexaVault account password to unlock it for your current session.'}
            </p>
          </div>

          {/* Password Input (only needed if not already unlocked in memory) */}
          {(!isEncrypted || !isVaultUnlocked) && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {isEncrypted ? 'SecureVault Master Password' : 'NexaVault Account Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEncrypted ? 'Enter master password' : 'Enter account password'}
                  autoFocus
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 pr-10"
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
          )}

          {isEncrypted && isVaultUnlocked && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>SecureVault Key already unlocked in memory. Ready to decrypt immediately.</span>
            </div>
          )}

          {/* Permanent Unlock Option */}
          <div className="pt-1 flex items-center gap-2">
            <input
              type="checkbox"
              id="permanentUnlock"
              checked={permanentUnlock}
              onChange={(e) => setPermanentUnlock(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 bg-slate-800 border-slate-700 cursor-pointer"
            />
            <label htmlFor="permanentUnlock" className="text-xs text-slate-300 cursor-pointer">
              Remove lock permanently (convert to standard public note)
            </label>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
            {onRequestSecureDelete ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestSecureDelete(note.id);
                }}
                className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Secure Shred</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" type="button" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                isLoading={isSubmitting}
                className={
                  isEncrypted
                    ? 'bg-purple-600 hover:bg-purple-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }
              >
                <Unlock className="w-3.5 h-3.5 mr-1" />
                <span>Unlock Note</span>
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
