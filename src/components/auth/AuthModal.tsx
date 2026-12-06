'use client';

import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  FileText,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import { GoogleSetupModal } from './GoogleSetupModal';
import { NexaVaultLogo } from '@/components/brand/NexaVaultLogo';
import { useTheme } from '@/components/theme/ThemeProvider';

interface AuthModalProps {
  onLoginSuccess: (user: any) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onLoginSuccess }) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Google OAuth configuration guidance modal
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);
  const [googleInstructions, setGoogleInstructions] = useState<string[]>([]);
  const [redirectUri, setRedirectUri] = useState('http://localhost:3005/api/auth/oauth/google/callback');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const authErr = params.get('auth_error');
      const verified = params.get('verified');
      if (authErr) {
        setError(authErr.replace(/_/g, ' '));
      }
      if (verified === 'true') {
        setSuccessMsg('Email successfully verified! Please sign in to continue.');
      }
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      const res = await fetch('/api/auth/oauth/google/status');
      const data = await res.json();

      if (data.configured) {
        window.location.href = '/api/auth/oauth/google/authorize';
      } else {
        setGoogleInstructions(data.instructions?.steps || []);
        if (data.redirectUri) setRedirectUri(data.redirectUri);
        setShowGoogleSetup(true);
      }
    } catch {
      window.location.href = '/api/auth/oauth/google/authorize';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'register') {
      if (password.length < 12) {
        setError('Password must be at least 12 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'forgot') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to request reset link.');
        setSuccessMsg(data.message || 'Password reset instructions have been dispatched to your email.');
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password, rememberMe }
          : { email, password, name, rememberMe };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getPasswordStrength = () => {
    if (password.length === 0) return 0;
    if (password.length < 12) return 1;
    if (password.length >= 12 && /[A-Z]/.test(password) && /[0-9]/.test(password)) return 3;
    return 2;
  };

  return (
    <>
      <div className="min-h-screen w-full bg-[var(--nv-bg)] text-[var(--nv-text)] grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Authentication Form */}
        <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-[var(--nv-surface)] relative">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <NexaVaultLogo size="md" subtitle="Encrypted Digital Vault" />
            <button
              type="button"
              onClick={toggleTheme}
              title={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle color theme"
              className="p-2 rounded-xl border border-[var(--nv-border)] bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] transition"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {/* Center Form Container */}
          <div className="w-full max-w-md mx-auto my-8 space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--nv-text)]">
                {mode === 'login'
                  ? 'Welcome back'
                  : mode === 'register'
                  ? 'Create your account'
                  : 'Reset your password'}
              </h1>
              <p className="text-sm text-[var(--nv-text-muted)]">
                {mode === 'login'
                  ? 'Sign in to access your files, notes, and SecureVault.'
                  : mode === 'register'
                  ? 'Start organizing your digital life with zero-knowledge security.'
                  : 'Enter your email address and we will send a single-use reset link.'}
              </p>
            </div>

            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 p-1 bg-[var(--nv-surface-2)] rounded-xl border border-[var(--nv-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition ${
                    mode === 'login'
                      ? 'bg-[var(--nv-surface)] text-[var(--nv-text)] shadow-xs'
                      : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition ${
                    mode === 'register'
                      ? 'bg-[var(--nv-surface)] text-[var(--nv-text)] shadow-xs'
                      : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 bg-[#F04438]/10 border border-[#F04438]/25 rounded-xl text-xs text-[#F04438] font-medium flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="p-3 bg-[#12B76A]/10 border border-[#12B76A]/25 rounded-xl text-xs text-[#12B76A] font-medium flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 bg-[var(--nv-surface)] hover:bg-[var(--nv-surface-2)] text-[var(--nv-text)] font-medium rounded-xl border border-[var(--nv-border-strong)] shadow-xs flex items-center justify-center gap-3 transition text-sm active:scale-[0.99]"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-[var(--nv-border)] w-full" />
                  <span className="bg-[var(--nv-surface)] px-3 text-[11px] font-medium text-[var(--nv-text-muted)] uppercase tracking-wider shrink-0">
                    or continue with email
                  </span>
                  <div className="border-t border-[var(--nv-border)] w-full" />
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="text-xs font-medium text-[var(--nv-text-secondary)]">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[var(--nv-text-muted)] absolute left-3.5 top-3" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Doe"
                      className="w-full pl-10 pr-4 py-2.5 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl text-sm text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] outline-none focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/15 transition"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="text-xs font-medium text-[var(--nv-text-secondary)]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--nv-text-muted)] absolute left-3.5 top-3" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl text-sm text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] outline-none focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/15 transition"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="text-xs font-medium text-[var(--nv-text-secondary)]">
                      Password {mode === 'register' && <span className="text-[var(--nv-text-muted)]">(Min 12 chars)</span>}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className="text-xs font-medium text-[#635BFF] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--nv-text-muted)] absolute left-3.5 top-3" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 12 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full pl-10 pr-10 py-2.5 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl text-sm text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] outline-none focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/15 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {mode === 'register' && password.length > 0 && (
                    <div className="pt-1 flex items-center gap-1.5">
                      <div className={`h-1 flex-1 rounded-full ${getPasswordStrength() >= 1 ? 'bg-[#F79009]' : 'bg-[var(--nv-border)]'}`} />
                      <div className={`h-1 flex-1 rounded-full ${getPasswordStrength() >= 2 ? 'bg-[#635BFF]' : 'bg-[var(--nv-border)]'}`} />
                      <div className={`h-1 flex-1 rounded-full ${getPasswordStrength() >= 3 ? 'bg-[#12B76A]' : 'bg-[var(--nv-border)]'}`} />
                      <span className="text-[11px] text-[var(--nv-text-muted)] ml-1">
                        {password.length < 12 ? 'Too short' : getPasswordStrength() === 3 ? 'Strong' : 'Good'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm" className="text-xs font-medium text-[var(--nv-text-secondary)]">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--nv-text-muted)] absolute left-3.5 top-3" />
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl text-sm text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] outline-none focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/15 transition"
                    />
                  </div>
                </div>
              )}

              {mode === 'login' && (
                <div className="flex items-center justify-between text-xs text-[var(--nv-text-muted)] pt-0.5">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded text-[#635BFF] focus:ring-[#635BFF] border-[var(--nv-border-strong)] cursor-pointer"
                    />
                    <span>Keep me signed in (30 days)</span>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#635BFF] hover:bg-[#5249F5] text-white font-semibold rounded-xl flex items-center justify-center gap-2 shadow-sm shadow-[#635BFF]/20 transition text-sm active:scale-[0.99] disabled:opacity-60"
              >
                <span>
                  {loading
                    ? 'Processing...'
                    : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="text-center pt-2 border-t border-[var(--nv-border)] text-xs text-[var(--nv-text-muted)]">
              {mode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[#635BFF] hover:underline font-medium"
                >
                  &larr; Back to Sign In
                </button>
              ) : mode === 'login' ? (
                <p>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="text-[#635BFF] hover:underline font-semibold"
                  >
                    Create one
                  </button>
                </p>
              ) : (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="text-[#635BFF] hover:underline font-semibold"
                  >
                    Sign in
                  </button>
                </p>
              )}
            </div>
          </div>

          {/* Bottom Legal */}
          <div className="text-xs text-[var(--nv-text-muted)] text-center">
            Protected by Argon2id authentication &amp; zero-knowledge AES-256-GCM encryption.
          </div>
        </div>

        {/* Right: Brand & Security Showcase Panel (Desktop) */}
        <div
          className="hidden lg:flex lg:col-span-6 flex-col justify-between p-14 text-white relative overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, #101828 0%, #171E3A 55%, #1E1B4B 100%)',
          }}
        >
          {/* Subtle radial glow */}
          <div
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-25 blur-3xl pointer-events-none"
            style={{ background: '#635BFF' }}
          />
          <div
            className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full opacity-15 blur-3xl pointer-events-none"
            style={{ background: '#3B82F6' }}
          />

          <div className="relative z-10 flex items-center gap-2 text-xs font-medium text-indigo-300 bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 w-fit">
            <ShieldCheck className="w-3.5 h-3.5 text-[#12B76A]" />
            <span>Zero-Knowledge Digital Vault</span>
          </div>

          <div className="relative z-10 space-y-6 max-w-lg">
            <h2 className="text-3xl font-semibold tracking-tight leading-tight text-white">
              Your digital life, beautifully organized and securely protected.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              NexaVault unifies cloud drive storage, rich notes, AI document intelligence, and a client-side encrypted password vault in one calm, fast workspace.
            </p>

            <div className="grid grid-cols-1 gap-3.5 pt-2">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#635BFF]/20 text-indigo-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Zero-Knowledge SecureVault</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Passwords, payment cards, and secrets are encrypted in your browser before touching storage.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Unified Drive &amp; Rich Notes</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Organize files, annotate PDFs, record audio notes, and collaborate with granular permissions.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Private AI Brain</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Search and summarize permitted documents while keeping SecureVault credentials strictly isolated.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-slate-400 flex items-center justify-between border-t border-white/10 pt-5">
            <span>NexaVault Platform</span>
            <span>End-to-End Privacy Architecture</span>
          </div>
        </div>
      </div>

      <GoogleSetupModal
        isOpen={showGoogleSetup}
        onClose={() => setShowGoogleSetup(false)}
        instructions={googleInstructions}
        redirectUri={redirectUri}
      />
    </>
  );
};
