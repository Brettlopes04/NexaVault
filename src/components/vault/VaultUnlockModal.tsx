'use client';

import React, { useState } from 'react';
import { useVault } from './VaultContext';
import { Shield, KeyRound, Lock, Eye, EyeOff, AlertTriangle, CheckCircle2, Copy, Check } from 'lucide-react';
import { generateSecurePassword } from '@/lib/crypto/vaultCrypto';

interface VaultUnlockModalProps {
  isOpen: boolean;
  onClose?: () => void;
}

export const VaultUnlockModal: React.FC<VaultUnlockModalProps> = ({ isOpen, onClose }) => {
  const { isInitialized, setupVault, unlockVault, unlockWithRecoveryKey, isLoading } = useVault();

  // Mode: 'unlock' | 'setup' | 'setup-recovery' | 'recover'
  const [mode, setMode] = useState<'unlock' | 'setup' | 'setup-recovery' | 'recover'>(
    isInitialized ? 'unlock' : 'setup'
  );

  // Form states
  const [masterPassword, setMasterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState('');
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const [savedRecoveryAcknowledged, setSavedRecoveryAcknowledged] = useState(false);

  // Calculate password strength for setup
  const passwordStrength = React.useMemo(() => {
    if (!masterPassword) return { score: 0, label: 'Too short', color: 'bg-slate-700' };
    let score = 0;
    if (masterPassword.length >= 8) score += 1;
    if (masterPassword.length >= 14) score += 1;
    if (/[A-Z]/.test(masterPassword) && /[a-z]/.test(masterPassword)) score += 1;
    if (/[0-9]/.test(masterPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(masterPassword)) score += 1;

    if (score <= 2) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
    if (score === 3) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
    if (score === 4) return { score: 3, label: 'Good', color: 'bg-emerald-500' };
    return { score: 4, label: 'Strong', color: 'bg-cyan-400' };
  }, [masterPassword]);

  if (!isOpen) return null;

  // Handler: Unlock
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!masterPassword) {
      setErrorMsg('Please enter your Master Password.');
      return;
    }

    const success = await unlockVault(masterPassword);
    if (!success) {
      setErrorMsg('Invalid Master Password. Please verify and try again.');
    } else {
      setMasterPassword('');
      if (onClose) onClose();
    }
  };

  // Handler: Setup Vault
  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (masterPassword.length < 8) {
      setErrorMsg('Master Password must be at least 8 characters long.');
      return;
    }
    if (masterPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    try {
      const { recoveryKey } = await setupVault(masterPassword);
      setGeneratedRecoveryKey(recoveryKey);
      setMode('setup-recovery');
    } catch (err: any) {
      setErrorMsg(err.message || 'Vault setup failed.');
    }
  };

  // Handler: Finish Recovery Setup
  const handleFinishRecoverySetup = () => {
    if (!savedRecoveryAcknowledged) {
      setErrorMsg('Please confirm that you have saved your recovery key.');
      return;
    }
    setMasterPassword('');
    setConfirmPassword('');
    setGeneratedRecoveryKey('');
    if (onClose) onClose();
  };

  // Handler: Recover Vault
  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!recoveryKeyInput.trim()) {
      setErrorMsg('Please enter your recovery key.');
      return;
    }

    const success = await unlockWithRecoveryKey(
      recoveryKeyInput.trim(),
      newPasswordInput.trim() ? newPasswordInput.trim() : undefined
    );

    if (success) {
      setRecoveryKeyInput('');
      setNewPasswordInput('');
      if (onClose) onClose();
    } else {
      setErrorMsg('Failed to decrypt vault with this recovery key. Please check the code.');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRecoveryKey(true);
    setTimeout(() => setCopiedRecoveryKey(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-7 overflow-hidden text-slate-100">
        {/* Glow accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1 bg-gradient-to-r from-transparent via-indigo-500 to-transparent" />

        {/* 1. UNLOCK MODE */}
        {mode === 'unlock' && (
          <form onSubmit={handleUnlock} className="space-y-5">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-inner">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white font-mono">Unlock SecureVault</h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Enter your zero-knowledge Master Password to decrypt your credentials.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Master Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={masterPassword}
                  onChange={(e) => setMasterPassword(e.target.value)}
                  placeholder="••••••••••••••••"
                  autoFocus
                  required
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 transition"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 transition-all duration-200 disabled:opacity-50"
            >
              {isLoading ? 'Decrypting Vault...' : 'Unlock Vault'}
            </button>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode('recover');
                }}
                className="text-xs text-slate-400 hover:text-indigo-400 transition"
              >
                Forgot Master Password? Use Emergency Recovery Key
              </button>
            </div>
          </form>
        )}

        {/* 2. INITIAL SETUP MODE */}
        {mode === 'setup' && (
          <form onSubmit={handleSetup} className="space-y-5">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
                <Shield className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white font-mono">Initialize SecureVault</h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Set up a secure zero-knowledge Master Password. Antigravity and NexaVault servers never store this password.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-300">Choose Master Password</label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    placeholder="Min. 8 characters (14+ recommended)"
                    autoFocus
                    required
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength bar */}
                {masterPassword && (
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between items-center text-[10px] text-slate-400">
                      <span>Strength: {passwordStrength.label}</span>
                      <span>{passwordStrength.score}/4</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full ${passwordStrength.color} transition-all duration-300`}
                        style={{ width: `${(passwordStrength.score / 4) * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300">Confirm Master Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat master password"
                  required
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition mt-1"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/50 text-[11px] text-slate-400 leading-relaxed">
              ⚠️ <strong className="text-slate-200">Zero-Knowledge Notice:</strong> If you lose both your Master Password and Recovery Key, your encrypted credentials cannot be recovered by anyone.
            </div>

            <button
              type="submit"
              disabled={isLoading || !masterPassword || !confirmPassword}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 transition-all duration-200 disabled:opacity-50"
            >
              {isLoading ? 'Generating Keys...' : 'Create Secure Vault'}
            </button>
          </form>
        )}

        {/* 3. RECOVERY KEY DISPLAY (Immediately after setup) */}
        {mode === 'setup-recovery' && (
          <div className="space-y-5">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-inner">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white font-mono">Emergency Recovery Key</h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Store this 128-bit key in a safe, offline place. It is your only way to regain access if you forget your Master Password.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/30 text-center font-mono text-sm tracking-widest text-indigo-300 select-all relative group">
              {generatedRecoveryKey}
              <button
                type="button"
                onClick={() => copyToClipboard(generatedRecoveryKey)}
                className="mt-3 mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-400 text-xs font-sans transition"
              >
                {copiedRecoveryKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRecoveryKey ? 'Copied to Clipboard!' : 'Copy Key'}</span>
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={savedRecoveryAcknowledged}
                onChange={(e) => setSavedRecoveryAcknowledged(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
              />
              <span>I have safely backed up my Emergency Recovery Key in a secure location.</span>
            </label>

            <button
              type="button"
              onClick={handleFinishRecoverySetup}
              disabled={!savedRecoveryAcknowledged}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-sm shadow-lg shadow-emerald-600/30 transition-all duration-200 disabled:opacity-40"
            >
              Continue to Vault
            </button>
          </div>
        )}

        {/* 4. RECOVERY KEY UNLOCK MODE */}
        {mode === 'recover' && (
          <form onSubmit={handleRecover} className="space-y-5">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shadow-inner">
                <KeyRound className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white font-mono">Emergency Recovery</h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Paste your 32-character recovery key to unlock your encrypted data.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-300">Recovery Key</label>
                <input
                  type="text"
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                  required
                  autoFocus
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2.5 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition mt-1 uppercase"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300">
                  New Master Password <span className="text-slate-500">(Optional)</span>
                </label>
                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Set new master password"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition mt-1"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode('unlock');
                }}
                className="w-1/3 py-2.5 px-4 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-300 transition"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isLoading || !recoveryKeyInput.trim()}
                className="w-2/3 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-sm shadow-lg shadow-amber-600/30 transition-all duration-200 disabled:opacity-50"
              >
                {isLoading ? 'Recovering...' : 'Recover Vault'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
