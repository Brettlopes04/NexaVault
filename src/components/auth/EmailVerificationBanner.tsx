'use client';

import React, { useState } from 'react';
import { Mail, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface EmailVerificationBannerProps {
  email: string;
  isVerified?: boolean;
}

export const EmailVerificationBanner: React.FC<EmailVerificationBannerProps> = ({ email, isVerified }) => {
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const { success, error: toastError, info } = useToast();

  if (isVerified) return null;

  const handleResend = async () => {
    if (sending || cooldown > 0) return;
    setSending(true);

    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to resend verification email.');
      }

      success('Verification email sent! Please check your inbox and spam folder.');
      setCooldown(60);

      const interval = setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: any) {
      toastError(err.message || 'Failed to send email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-gradient-to-r from-amber-500/15 via-amber-600/10 to-orange-500/15 border-b border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="truncate">
          Your email address (<strong className="text-white">{email}</strong>) is unverified. Sensitive operations require verification.
        </span>
      </div>

      <button
        onClick={handleResend}
        disabled={sending || cooldown > 0}
        className="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg text-amber-300 font-semibold text-[11px] flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
      >
        <RefreshCw className={`w-3 h-3 ${sending ? 'animate-spin' : ''}`} />
        <span>{cooldown > 0 ? `Resend in ${cooldown}s` : sending ? 'Sending...' : 'Resend Verification Email'}</span>
      </button>
    </div>
  );
};
