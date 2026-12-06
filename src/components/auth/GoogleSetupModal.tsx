'use client';

import React from 'react';
import { X, ExternalLink, KeyRound, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface GoogleSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  instructions?: string[];
  redirectUri?: string;
  onDevSimulateLogin?: () => void;
}

export const GoogleSetupModal: React.FC<GoogleSetupModalProps> = ({
  isOpen,
  onClose,
  instructions = [],
  redirectUri = 'http://localhost:3005/api/auth/oauth/google/callback',
  onDevSimulateLogin,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen) return null;

  const copyRedirectUri = () => {
    navigator.clipboard.writeText(redirectUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden relative">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Google OAuth 2.0 Setup Required</h3>
              <p className="text-xs text-slate-400">Google Client ID & Secret configuration guide</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200/90 leading-relaxed">
              To enable official Google Sign-In, you need to register OAuth 2.0 credentials in the Google Cloud Console and paste them into your <code className="px-1.5 py-0.5 bg-slate-800 text-amber-300 rounded font-mono">.env</code> file.
            </div>
          </div>

          {/* Quick Copy Redirect URI */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Authorized Redirect URI (Copy for Google Cloud Console)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={redirectUri}
                className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-indigo-300 font-mono select-all outline-none"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={copyRedirectUri}
                leftIcon={copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                className="shrink-0"
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          {/* Step-by-step instructions */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Configuration Steps</h4>
            <div className="space-y-2 bg-slate-950/40 p-4 rounded-2xl border border-slate-800/80 text-xs text-slate-300 font-sans leading-relaxed">
              <p>1. Open the <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-indigo-400 underline font-semibold inline-flex items-center gap-1">Google Cloud Console <ExternalLink className="w-3 h-3" /></a>.</p>
              <p>2. Create a project and configure the <strong>OAuth consent screen</strong> (App name: NexaVault, scopes: email, profile, openid).</p>
              <p>3. Go to <strong>Credentials</strong> &gt; <strong>Create Credentials</strong> &gt; <strong>OAuth client ID</strong> &gt; Application type: <strong>Web application</strong>.</p>
              <p>4. Add your domain to <strong>Authorized JavaScript origins</strong> (e.g. <code className="px-1 bg-slate-800 rounded font-mono">http://localhost:3005</code>).</p>
              <p>5. Add <code className="px-1 bg-slate-800 rounded font-mono">{redirectUri}</code> to <strong>Authorized redirect URIs</strong>.</p>
              <p>6. Save your Client ID and Client Secret in your <code className="px-1 bg-slate-800 rounded font-mono">.env</code>:</p>
              <pre className="p-3 bg-slate-900 border border-slate-800 rounded-xl text-slate-300 font-mono text-[11px] overflow-x-auto">
{`GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
GOOGLE_REDIRECT_URI="${redirectUri}"`}
              </pre>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-900/80">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition"
          >
            <span>Open Google Cloud Console</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
};
