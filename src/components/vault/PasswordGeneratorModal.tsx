'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { generateSecurePassword, PasswordGeneratorOptions } from '@/lib/crypto/vaultCrypto';
import { RefreshCw, Copy, Check, X, Sliders, ShieldCheck } from 'lucide-react';

interface PasswordGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPassword?: (password: string) => void;
}

export const PasswordGeneratorModal: React.FC<PasswordGeneratorModalProps> = ({
  isOpen,
  onClose,
  onSelectPassword,
}) => {
  const [length, setLength] = useState<number>(20);
  const [includeUppercase, setIncludeUppercase] = useState<boolean>(true);
  const [includeLowercase, setIncludeLowercase] = useState<boolean>(true);
  const [includeNumbers, setIncludeNumbers] = useState<boolean>(true);
  const [includeSymbols, setIncludeSymbols] = useState<boolean>(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState<boolean>(false);

  const [generated, setGenerated] = useState<{
    password: string;
    entropy: number;
    strength: 'weak' | 'fair' | 'good' | 'strong';
  }>({ password: '', entropy: 0, strength: 'strong' });

  const [copied, setCopied] = useState(false);

  const regenerate = useCallback(() => {
    const opts: PasswordGeneratorOptions = {
      length,
      includeUppercase,
      includeLowercase,
      includeNumbers,
      includeSymbols,
      excludeAmbiguous,
    };
    const res = generateSecurePassword(opts);
    setGenerated(res);
  }, [length, includeUppercase, includeLowercase, includeNumbers, includeSymbols, excludeAmbiguous]);

  useEffect(() => {
    if (isOpen) {
      regenerate();
    }
  }, [isOpen, regenerate]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(generated.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const strengthBadge = {
    weak: { label: 'Weak', bg: 'bg-rose-500/20 text-rose-400 border-rose-500/30' },
    fair: { label: 'Fair', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
    good: { label: 'Good', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' },
    strong: { label: 'Strong', bg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30' },
  }[generated.strength];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-slate-100 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-base text-white">Password Generator</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Password Display Box */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 overflow-hidden">
            <div className="font-mono text-sm tracking-wider text-indigo-300 break-all select-all font-semibold">
              {generated.password}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={regenerate}
                title="Regenerate"
                className="p-2 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={handleCopy}
                title="Copy to Clipboard"
                className="p-2 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/60">
            <span className="text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              Entropy: <strong className="text-slate-300 font-mono">{generated.entropy} bits</strong>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${strengthBadge.bg}`}
            >
              {strengthBadge.label}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-4 text-xs">
          {/* Length Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-slate-300">
              <label>Length</label>
              <span className="font-mono text-indigo-400 font-bold">{length}</span>
            </div>
            <input
              type="range"
              min="8"
              max="64"
              value={length}
              onChange={(e) => setLength(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          {/* Character Options Grid */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/80 transition">
              <input
                type="checkbox"
                checked={includeUppercase}
                onChange={(e) => setIncludeUppercase(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-slate-300">A-Z Uppercase</span>
            </label>

            <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/80 transition">
              <input
                type="checkbox"
                checked={includeLowercase}
                onChange={(e) => setIncludeLowercase(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-slate-300">a-z Lowercase</span>
            </label>

            <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/80 transition">
              <input
                type="checkbox"
                checked={includeNumbers}
                onChange={(e) => setIncludeNumbers(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-slate-300">0-9 Numbers</span>
            </label>

            <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/80 transition">
              <input
                type="checkbox"
                checked={includeSymbols}
                onChange={(e) => setIncludeSymbols(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-slate-300">!@#$%^&* Symbols</span>
            </label>
          </div>

          <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-800/20 border border-slate-800/60 cursor-pointer hover:bg-slate-800/40 transition">
            <input
              type="checkbox"
              checked={excludeAmbiguous}
              onChange={(e) => setExcludeAmbiguous(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-slate-400">Exclude ambiguous characters (I, l, 1, O, 0)</span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-300 transition"
          >
            Cancel
          </button>
          {onSelectPassword ? (
            <button
              onClick={() => {
                onSelectPassword(generated.password);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition"
            >
              Use This Password
            </button>
          ) : (
            <button
              onClick={handleCopy}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Password'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
