'use client';

import React, { useState, useEffect } from 'react';
import { generateTOTP } from '@/lib/crypto/vaultCrypto';
import { Copy, Check, ShieldCheck } from 'lucide-react';

interface TOTPViewerProps {
  secretKey: string;
  accountName?: string;
  issuer?: string;
  period?: number;
}

export const TOTPViewer: React.FC<TOTPViewerProps> = ({
  secretKey,
  accountName,
  issuer,
  period = 30,
}) => {
  const [code, setCode] = useState<string>('------');
  const [remaining, setRemaining] = useState<number>(30);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!secretKey) return;

    let mounted = true;

    const updateCode = async () => {
      try {
        const res = await generateTOTP(secretKey, period, 6);
        if (mounted) {
          setCode(res.code);
          setRemaining(res.remainingSeconds);
          setError(false);
        }
      } catch {
        if (mounted) {
          setError(true);
          setCode('ERROR');
        }
      }
    };

    updateCode();
    const interval = setInterval(updateCode, 1000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [secretKey, period]);

  const handleCopy = () => {
    if (code === '------' || code === 'ERROR') return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Formatted code e.g. "123 456"
  const formattedCode =
    code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3, 6)}` : code;

  // Percentage of remaining time (for circular/bar indicator)
  const percentRemaining = (remaining / period) * 100;
  const isExpiringSoon = remaining <= 5;

  return (
    <div
      onClick={handleCopy}
      className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl hover:border-indigo-500/40 transition cursor-pointer group flex items-center justify-between gap-3"
      title="Click to copy code"
    >
      <div className="flex items-center gap-3">
        {/* Countdown Ring */}
        <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
          <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
            <path
              className="text-slate-800"
              strokeWidth="3.5"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              className={`transition-all duration-1000 ${
                isExpiringSoon ? 'text-rose-500' : 'text-indigo-500'
              }`}
              strokeDasharray={`${percentRemaining}, 100`}
              strokeWidth="3.5"
              strokeLinecap="round"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
          </svg>
          <span
            className={`absolute text-[10px] font-mono font-bold ${
              isExpiringSoon ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            {remaining}
          </span>
        </div>

        <div>
          {(issuer || accountName) && (
            <div className="text-[11px] text-slate-400 font-medium truncate max-w-[150px]">
              {issuer ? `${issuer} (${accountName})` : accountName}
            </div>
          )}
          <div className="font-mono text-base font-bold tracking-wider text-indigo-300 group-hover:text-indigo-200 transition">
            {formattedCode}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 text-xs text-slate-400 group-hover:text-slate-200">
        {copied ? (
          <span className="flex items-center gap-1 text-emerald-400 font-medium">
            <Check className="w-4 h-4" />
            <span className="text-[11px]">Copied</span>
          </span>
        ) : (
          <Copy className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition" />
        )}
      </div>
    </div>
  );
};
