'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Shield,
  KeyRound,
  Laptop,
  Smartphone,
  Globe,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  Check,
  Info,
  ExternalLink,
} from 'lucide-react';
import { GoogleSetupModal } from './GoogleSetupModal';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
    emailVerified?: boolean;
    role?: string;
  } | null;
  onUserUpdated?: () => void;
}

interface ProviderInfo {
  provider: string;
  providerAccountId: string;
  email: string | null;
  createdAt: string;
}

interface ProvidersResponse {
  hasPassword: boolean;
  providers: ProviderInfo[];
}

interface DeviceSession {
  id: string;
  deviceName?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
  lastActive: string;
  createdAt: string;
  isCurrent?: boolean;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'connected' | 'sessions'>('profile');
  
  // Profile state
  const [name, setName] = useState(currentUser?.name || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Verification state
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  // Security state
  const [hasPassword, setHasPassword] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Connected accounts state
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [unlinkingProvider, setUnlinkingProvider] = useState<string | null>(null);
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);
  const [oauthMessage, setOauthMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sessions state
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (isOpen) {
      loadProviders();
      loadSessions();
    }
  }, [isOpen]);

  const loadProviders = async () => {
    setLoadingProviders(true);
    try {
      const res = await fetch('/api/auth/account/providers');
      if (res.ok) {
        const data: ProvidersResponse = await res.json();
        setProviders(data.providers || []);
        setHasPassword(data.hasPassword);
      }
    } catch {
      // ignore
    } finally {
      setLoadingProviders(false);
    }
  };

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch('/api/security/sessions');
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);

    try {
      const res = await fetch('/api/auth/account/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileMessage({ type: 'error', text: data.error || 'Failed to update profile' });
      } else {
        setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
        if (onUserUpdated) onUserUpdated();
      }
    } catch {
      setProfileMessage({ type: 'error', text: 'An unexpected error occurred' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentUser?.email }),
      });
      if (res.ok) {
        setVerificationSent(true);
        setTimeout(() => setVerificationSent(false), 8000);
      }
    } catch {
      // ignore
    } finally {
      setResendingVerification(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);

    if (newPassword.length < 12) {
      setPasswordMessage({ type: 'error', text: 'New password must be at least 12 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await fetch('/api/auth/account/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: hasPassword ? currentPassword : undefined,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordMessage({ type: 'error', text: data.error || 'Failed to change password' });
      } else {
        setPasswordMessage({ type: 'success', text: 'Password successfully updated! All other sessions revoked.' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setHasPassword(true);
        loadSessions();
      }
    } catch {
      setPasswordMessage({ type: 'error', text: 'Failed to update password' });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setOauthMessage(null);
    try {
      const res = await fetch('/api/auth/oauth/google/status');
      const data = await res.json();
      if (!data.configured) {
        setShowGoogleSetup(true);
      } else {
        window.location.href = '/api/auth/oauth/google/authorize';
      }
    } catch {
      setShowGoogleSetup(true);
    }
  };

  const handleUnlinkProvider = async (provider: string) => {
    if (!confirm(`Are you sure you want to unlink ${provider.toUpperCase()} from your NexaVault account?`)) {
      return;
    }
    setUnlinkingProvider(provider);
    setOauthMessage(null);

    try {
      const res = await fetch('/api/auth/account/providers/unlink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOauthMessage({ type: 'error', text: data.error || 'Failed to unlink account' });
      } else {
        setOauthMessage({ type: 'success', text: 'Account unlinked successfully.' });
        loadProviders();
      }
    } catch {
      setOauthMessage({ type: 'error', text: 'Error unlinking account' });
    } finally {
      setUnlinkingProvider(null);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    setSessionMessage(null);

    try {
      const res = await fetch(`/api/security/sessions?sessionId=${sessionId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        setSessionMessage({ type: 'success', text: 'Session successfully revoked.' });
      } else {
        const data = await res.json();
        setSessionMessage({ type: 'error', text: data.error || 'Failed to revoke session' });
      }
    } catch {
      setSessionMessage({ type: 'error', text: 'Error revoking session' });
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeAllOtherSessions = async () => {
    if (!confirm('This will sign out all other devices and browsers. Continue?')) return;
    setRevokingAll(true);
    setSessionMessage(null);

    try {
      const res = await fetch('/api/security/sessions?revokeAll=true', {
        method: 'DELETE',
      });
      if (res.ok) {
        loadSessions();
        setSessionMessage({ type: 'success', text: 'All other sessions have been terminated.' });
      }
    } catch {
      setSessionMessage({ type: 'error', text: 'Error revoking sessions' });
    } finally {
      setRevokingAll(false);
    }
  };

  if (!isOpen) return null;

  const isGoogleLinked = providers.some(p => p.provider === 'google');
  const googleAccount = providers.find(p => p.provider === 'google');

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh]">
          {/* Left Navigation */}
          <div className="w-full md:w-64 bg-slate-950/60 p-4 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col justify-between shrink-0">
            <div>
              <div className="flex items-center gap-2 px-2 pb-4 border-b border-slate-800/80 mb-4">
                <div className="w-8 h-8 rounded-lg bg-indigo-600/30 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-white text-sm">Account Settings</h3>
                  <p className="text-[11px] text-slate-400">Security & identity</p>
                </div>
              </div>

              <div className="space-y-1">
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    activeTab === 'profile'
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 font-semibold'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>Profile & Identity</span>
                </button>

                <button
                  onClick={() => setActiveTab('security')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    activeTab === 'security'
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 font-semibold'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                  <span>Password & Security</span>
                </button>

                <button
                  onClick={() => setActiveTab('connected')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    activeTab === 'connected'
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 font-semibold'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>Connected Accounts</span>
                </button>

                <button
                  onClick={() => setActiveTab('sessions')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    activeTab === 'sessions'
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 font-semibold'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <Laptop className="w-4 h-4" />
                  <span>Active Sessions</span>
                </button>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-800/80 text-[11px] text-slate-500 px-2">
              <p>NexaVault v3.0 Enterprise</p>
              <p className="text-[10px] text-slate-600">Zero-Knowledge Protected</p>
            </div>
          </div>

          {/* Right Content Area */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <h2 className="text-base font-semibold text-white">
                {activeTab === 'profile' && 'Profile & Identity'}
                {activeTab === 'security' && 'Password & Security Policy'}
                {activeTab === 'connected' && 'Connected Login Methods'}
                {activeTab === 'sessions' && 'Active Devices & Sessions'}
              </h2>
              <button
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {/* TAB 1: PROFILE */}
              {activeTab === 'profile' && (
                <div className="space-y-6">
                  {profileMessage && (
                    <div
                      className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                        profileMessage.type === 'success'
                          ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
                      }`}
                    >
                      {profileMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{profileMessage.text}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-4 bg-slate-800/40 p-4 rounded-xl border border-slate-800">
                    <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xl border-2 border-indigo-400/40 shadow-inner">
                      {currentUser?.name?.[0]?.toUpperCase() || currentUser?.email?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{currentUser?.name || 'Unnamed User'}</h4>
                      <p className="text-xs text-slate-400">{currentUser?.email}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[10px] font-mono uppercase bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full border border-indigo-500/30">
                          {currentUser?.role || 'USER'}
                        </span>
                        {currentUser?.emailVerified ? (
                          <span className="text-[10px] font-medium bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                            <Check className="w-2.5 h-2.5" /> Email Verified
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full border border-amber-500/30 flex items-center gap-1">
                            <AlertTriangle className="w-2.5 h-2.5" /> Unverified
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!currentUser?.emailVerified && (
                    <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-400">Email Verification Required</span>
                        <button
                          onClick={handleResendVerification}
                          disabled={resendingVerification || verificationSent}
                          className="text-xs font-medium text-amber-300 hover:text-white underline disabled:opacity-50"
                        >
                          {resendingVerification
                            ? 'Sending...'
                            : verificationSent
                            ? 'Verification Sent!'
                            : 'Resend Verification Email'}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Please verify your email address to enable high-priority notifications and password recovery.
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleUpdateProfile} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Display Name</label>
                      <input
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Primary Email</label>
                      <input
                        type="email"
                        disabled
                        value={currentUser?.email || ''}
                        className="w-full bg-slate-950/40 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-400 cursor-not-allowed"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Primary email is linked to your files, SecureVault, and access tokens.
                      </p>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
                      >
                        {profileSaving ? 'Saving...' : 'Save Profile Changes'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 2: SECURITY */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  {passwordMessage && (
                    <div
                      className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                        passwordMessage.type === 'success'
                          ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
                      }`}
                    >
                      {passwordMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{passwordMessage.text}</span>
                    </div>
                  )}

                  {/* Cryptographic Architecture Invariant Banner */}
                  <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex gap-3 text-xs">
                    <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-semibold text-indigo-300">
                        Zero-Knowledge Architecture & SecureVault Isolation
                      </span>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        NexaVault protects your credentials with strict cryptographic separation:
                        <br />• <strong>Account Password</strong>: Authenticates your web session via Argon2id.
                        <br />• <strong>SecureVault Master Password</strong>: Derives AES-256-GCM encryption keys
                        locally in your browser. Changing your account password never alters or deletes your
                        SecureVault records.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                      {hasPassword ? 'Change Account Password' : 'Set Account Password'}
                    </h3>

                    {hasPassword && (
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">Current Password</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={currentPassword}
                          onChange={e => setCurrentPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        New Password (Min 12 characters)
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          placeholder="Min 12 characters, long passphrases welcomed"
                          className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 pr-10 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {newPassword.length > 0 && newPassword.length < 12 && (
                        <p className="text-[10px] text-amber-400 mt-1">
                          Need {12 - newPassword.length} more character{12 - newPassword.length > 1 ? 's' : ''} to meet
                          security standard.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm New Password</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={passwordSaving || newPassword.length < 12}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
                      >
                        {passwordSaving
                          ? 'Updating Password...'
                          : hasPassword
                          ? 'Update Password'
                          : 'Set Password'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 3: CONNECTED ACCOUNTS */}
              {activeTab === 'connected' && (
                <div className="space-y-6">
                  {oauthMessage && (
                    <div
                      className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                        oauthMessage.type === 'success'
                          ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
                      }`}
                    >
                      {oauthMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{oauthMessage.text}</span>
                    </div>
                  )}

                  <p className="text-xs text-slate-400 leading-relaxed">
                    Link your external OAuth identity providers to sign into NexaVault seamlessly without typing your
                    password every time.
                  </p>

                  <div className="border border-slate-800 bg-slate-800/40 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center p-2 shrink-0 shadow-sm">
                        <svg className="w-full h-full" viewBox="0 0 24 24">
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
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-white">Google Workspace / Account</h4>
                          {isGoogleLinked && (
                            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1 font-medium">
                              <Check className="w-2.5 h-2.5" /> Connected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {isGoogleLinked
                            ? `Linked as ${googleAccount?.email || 'Google User'}`
                            : 'Sign in with your Google account and OpenID Connect'}
                        </p>
                      </div>
                    </div>

                    <div>
                      {isGoogleLinked ? (
                        <button
                          onClick={() => handleUnlinkProvider('google')}
                          disabled={unlinkingProvider === 'google'}
                          className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-medium transition disabled:opacity-50"
                        >
                          {unlinkingProvider === 'google' ? 'Unlinking...' : 'Disconnect'}
                        </button>
                      ) : (
                        <button
                          onClick={handleConnectGoogle}
                          className="px-3.5 py-1.5 bg-white text-slate-900 hover:bg-slate-100 rounded-xl text-xs font-semibold shadow transition"
                        >
                          Connect Google
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lockout Prevention Notice */}
                  {isGoogleLinked && !hasPassword && (
                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex gap-3 text-xs text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                      <div>
                        <span className="font-semibold">Lockout Protection Active</span>
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                          Google is your only sign-in method. You cannot disconnect it until you set an account
                          password in the <strong>Password & Security</strong> tab.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: ACTIVE SESSIONS */}
              {activeTab === 'sessions' && (
                <div className="space-y-6">
                  {sessionMessage && (
                    <div
                      className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                        sessionMessage.type === 'success'
                          ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
                      }`}
                    >
                      {sessionMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{sessionMessage.text}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-white uppercase tracking-wider">Device History</h4>
                      <p className="text-[11px] text-slate-400">
                        Devices and locations that have accessed your account.
                      </p>
                    </div>

                    {sessions.length > 1 && (
                      <button
                        onClick={handleRevokeAllOtherSessions}
                        disabled={revokingAll}
                        className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 rounded-xl text-xs font-medium transition disabled:opacity-50"
                      >
                        {revokingAll ? 'Revoking...' : 'Sign Out Other Devices'}
                      </button>
                    )}
                  </div>

                  {loadingSessions ? (
                    <div className="flex justify-center py-8">
                      <RefreshCw className="w-5 h-5 text-indigo-400 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {sessions.map(s => (
                        <div
                          key={s.id}
                          className="p-3.5 bg-slate-800/40 border border-slate-800 rounded-xl flex items-center justify-between"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-300">
                              {s.deviceName?.toLowerCase().includes('phone') ||
                              s.deviceName?.toLowerCase().includes('mobile') ? (
                                <Smartphone className="w-4 h-4" />
                              ) : (
                                <Laptop className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-white">
                                  {s.deviceName || 'Web Browser'}
                                </span>
                                {s.isCurrent && (
                                  <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30 font-medium">
                                    Current Session
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                IP: {s.ipAddress || 'Unknown'} • Last active{' '}
                                {new Date(s.lastActive).toLocaleDateString()}{' '}
                                {new Date(s.lastActive).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>

                          {!s.isCurrent && (
                            <button
                              onClick={() => handleRevokeSession(s.id)}
                              disabled={revokingSessionId === s.id}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                              title="Sign out this device"
                            >
                              <LogOut className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <GoogleSetupModal isOpen={showGoogleSetup} onClose={() => setShowGoogleSetup(false)} />
    </>
  );
};
