'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useVault, DecryptedVaultItem } from './VaultContext';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  KeyRound,
  Copy,
  Lock,
  Clock,
  History,
  CheckCircle2,
  ChevronRight,
  Laptop,
  Smartphone,
  Tablet,
  HelpCircle,
  Share2,
  HardDrive,
  Download,
  Trash2,
  Sliders,
  Check,
  ExternalLink,
  Info,
  PackageCheck,
  UserX,
  FileCheck2,
} from 'lucide-react';
import {
  SecurityOverviewData,
  SecurityAuditLogItem,
  SessionDetail,
  PrivacySettingsDTO,
} from '@/lib/services/security/types';

interface SecurityCenterProps {
  onOpenEditItem?: (item: DecryptedVaultItem) => void;
  onNavigateTab?: (tab: string) => void;
}

export const SecurityCenter: React.FC<SecurityCenterProps> = ({ onOpenEditItem, onNavigateTab }) => {
  const { items } = useVault();
  const [activeTab, setActiveTab] = useState<'overview' | 'sessions' | 'vault' | 'activity' | 'privacy'>('overview');

  const [overview, setOverview] = useState<SecurityOverviewData | null>(null);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLogItem[]>([]);
  const [auditFilter, setAuditFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingPrivacy, setIsUpdatingPrivacy] = useState(false);
  const [privacySuccess, setPrivacySuccess] = useState(false);

  // Privacy form state
  const [privacyForm, setPrivacyForm] = useState<PrivacySettingsDTO>({
    sessionTimeoutDays: 7,
    clipboardClearSeconds: 30,
    autoLockMinutes: 15,
    allowAiProcessing: true,
    allowDocumentIndexing: true,
    allowTelemetry: false,
  });

  const fetchOverview = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/security/overview');
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
        if (data.privacySettings) {
          setPrivacyForm(data.privacySettings);
        }
      }
    } catch (err) {
      console.error('Failed to fetch security overview:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAuditLogs = async (filter?: string) => {
    try {
      const url = filter && filter !== 'ALL' ? `/api/security/audit?eventType=${filter}` : '/api/security/audit';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchAuditLogs(auditFilter);
  }, []);

  const handleRevokeSession = async (sessionId: string) => {
    if (!confirm('Revoke this session? The device will be signed out immediately.')) return;
    try {
      const res = await fetch(`/api/security/sessions?sessionId=${sessionId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchOverview();
        fetchAuditLogs(auditFilter);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!confirm('Revoke all other active sessions across your other devices?')) return;
    try {
      const res = await fetch('/api/security/sessions?action=revoke-others', {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchOverview();
        fetchAuditLogs(auditFilter);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingPrivacy(true);
    setPrivacySuccess(false);
    try {
      const res = await fetch('/api/security/privacy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(privacyForm),
      });
      if (res.ok) {
        setPrivacySuccess(true);
        fetchOverview();
        setTimeout(() => setPrivacySuccess(false), 2500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsUpdatingPrivacy(false);
    }
  };

  // Password analysis from unlocked vault items
  const logins = useMemo(() => items.filter((i) => i.category === 'LOGIN' && i.data.password), [items]);

  const securityAnalysis = useMemo(() => {
    const weakItems: DecryptedVaultItem[] = [];
    const reusedMap = new Map<string, DecryptedVaultItem[]>();
    const missing2FA: DecryptedVaultItem[] = [];

    for (const item of logins) {
      const pwd = item.data.password || '';

      if (pwd.length < 10 || !/[A-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
        weakItems.push(item);
      }

      if (!reusedMap.has(pwd)) {
        reusedMap.set(pwd, []);
      }
      reusedMap.get(pwd)!.push(item);

      if (!item.data.totpSecret) {
        missing2FA.push(item);
      }
    }

    const reusedGroups = Array.from(reusedMap.values()).filter((group) => group.length > 1);

    return {
      weakItems,
      reusedGroups,
      missing2FA,
    };
  }, [logins]);

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Header Banner */}
      <div className="p-6 border-b border-slate-800/80 bg-slate-900/40 backdrop-blur-md">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight font-sans">
                Privacy & Security Center
              </h1>
              <p className="text-xs text-slate-400">
                Unified security diagnostics, session control, privacy preferences, and audit history.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              fetchOverview();
              fetchAuditLogs(auditFilter);
            }}
            disabled={isLoading}
            className="self-start sm:self-auto px-3.5 py-2 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Verify Status</span>
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="max-w-6xl mx-auto flex gap-6 mt-6 border-b border-slate-800 text-xs font-medium">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'overview'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Security Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('sessions')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'sessions'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Laptop className="w-4 h-4" />
            <span>Sessions & Devices ({overview?.activeSessions.length || 1})</span>
          </button>

          <button
            onClick={() => setActiveTab('vault')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'vault'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Password Health</span>
          </button>

          <button
            onClick={() => setActiveTab('activity')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'activity'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Security Audit Log</span>
          </button>

          <button
            onClick={() => setActiveTab('privacy')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'privacy'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Privacy & Data Export</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto w-full p-6 space-y-6">
        {/* 1. OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Verifiable Status Checks Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                  Real Verifiable Security Checks
                </h3>
                <span className="text-[11px] text-slate-400">
                  Last verified: {new Date().toLocaleTimeString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {overview?.checks.map((check) => (
                  <div
                    key={check.id}
                    className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-white">{check.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            check.status === 'SECURE'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : check.status === 'WARNING'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {check.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{check.details}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Verified: {new Date(check.lastVerifiedAt).toLocaleDateString()}</span>
                      {check.actionLabel && check.actionTab && (
                        <button
                          onClick={() => {
                            if (check.actionTab === 'sessions' || check.actionTab === 'activity' || check.actionTab === 'privacy') {
                              setActiveTab(check.actionTab as any);
                            } else if (onNavigateTab && check.actionTab) {
                              onNavigateTab(check.actionTab);
                            }
                          }}
                          className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1"
                        >
                          <span>{check.actionLabel}</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Evidence-Based Recommendations */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                Evidence-Based Recommendations ({overview?.recommendations.length || 0})
              </h3>

              {!overview?.recommendations.length ? (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-3 text-emerald-400 text-xs">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    No immediate security actions required. All storage and vault controls align with recommended baselines.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {overview.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              rec.severity === 'HIGH'
                                ? 'bg-rose-500/20 text-rose-300'
                                : rec.severity === 'MEDIUM'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-indigo-500/20 text-indigo-300'
                            }`}
                          >
                            {rec.severity} PRIORITY
                          </span>
                          <span className="font-semibold text-white">{rec.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          <strong className="text-slate-300">Evidence:</strong> {rec.evidence}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          <strong className="text-slate-300">Action:</strong> {rec.suggestedAction}
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          if (rec.actionTab === 'sessions' || rec.actionTab === 'activity' || rec.actionTab === 'privacy') {
                            setActiveTab(rec.actionTab as any);
                          } else if (onNavigateTab) {
                            onNavigateTab(rec.actionTab);
                          }
                        }}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shrink-0 transition"
                      >
                        Review
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Transparent Security Disclosures */}
            <div className="p-4 bg-slate-900/40 border border-slate-800 rounded-2xl flex items-start gap-3 text-slate-400 text-xs leading-relaxed">
              <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-semibold text-slate-300">Security Architecture & Disclosures</span>
                <p>
                  NexaVault uses client-side WebCrypto AES-GCM (256-bit) zero-knowledge encryption for vault items and
                  immutable content-hashed blobs for files. A web application cannot detect operating system compromises,
                  keyloggers, or hardware tampers on the client device. Always practice defense-in-depth on host machines.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 2. SESSIONS & DEVICES TAB */}
        {activeTab === 'sessions' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                  Active Authenticated Sessions
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sessions are tracked server-side. Revoking immediately terminates subsequent requests.
                </p>
              </div>

              {overview && overview.activeSessions.length > 1 && (
                <button
                  onClick={handleRevokeOtherSessions}
                  className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-xl text-xs font-semibold transition"
                >
                  Revoke All Other Sessions
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/60 overflow-hidden">
              {overview?.activeSessions.map((session) => (
                <div
                  key={session.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                      {session.deviceType === 'mobile' ? (
                        <Smartphone className="w-5 h-5" />
                      ) : session.deviceType === 'tablet' ? (
                        <Tablet className="w-5 h-5" />
                      ) : (
                        <Laptop className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {session.browser} on {session.os}
                        </span>
                        {session.isCurrent && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                            Current Session
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                        IP: {session.ipAddress} • Created: {new Date(session.createdAt).toLocaleDateString()} •
                        Last active: {new Date(session.lastActiveAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>

                  {!session.isCurrent && (
                    <button
                      onClick={() => handleRevokeSession(session.id)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border border-slate-700 rounded-lg text-xs font-semibold transition self-start sm:self-auto"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. PASSWORD HEALTH TAB */}
        {activeTab === 'vault' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl text-center">
                <span className="text-2xl font-bold font-mono text-rose-400">
                  {securityAnalysis.weakItems.length}
                </span>
                <span className="text-xs text-slate-400 block mt-1">Weak Passwords (&lt;10 chars)</span>
              </div>
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl text-center">
                <span className="text-2xl font-bold font-mono text-amber-400">
                  {securityAnalysis.reusedGroups.length}
                </span>
                <span className="text-xs text-slate-400 block mt-1">Reused Password Sets</span>
              </div>
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl text-center">
                <span className="text-2xl font-bold font-mono text-indigo-400">
                  {securityAnalysis.missing2FA.length}
                </span>
                <span className="text-xs text-slate-400 block mt-1">Logins without 2FA TOTP</span>
              </div>
            </div>

            {/* Findings list */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
                <h4 className="text-xs font-semibold text-rose-400 flex items-center gap-1.5 uppercase font-mono">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Weak Credentials</span>
                </h4>
                {securityAnalysis.weakItems.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No weak passwords detected in unlocked vault.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {securityAnalysis.weakItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => onOpenEditItem && onOpenEditItem(item)}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-rose-500/40 cursor-pointer transition flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-white">{item.title}</span>
                        <span className="text-[10px] text-rose-400 font-medium">Upgrade</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
                <h4 className="text-xs font-semibold text-amber-400 flex items-center gap-1.5 uppercase font-mono">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Reused Password Groups</span>
                </h4>
                {securityAnalysis.reusedGroups.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No credential reuse found across accounts.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {securityAnalysis.reusedGroups.map((group, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                        <span className="text-[10px] text-amber-400 font-semibold">Shared across:</span>
                        <div className="flex flex-wrap gap-1">
                          {group.map((item) => (
                            <span key={item.id} className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 text-[10px]">
                              {item.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. ACTIVITY AUDIT TAB */}
        {activeTab === 'activity' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                  Privacy-Conscious Audit Log
                </h3>
                <p className="text-xs text-slate-400">
                  Passwords, card numbers, and secret keys are never recorded in audit events.
                </p>
              </div>

              <select
                value={auditFilter}
                onChange={(e) => {
                  setAuditFilter(e.target.value);
                  fetchAuditLogs(e.target.value);
                }}
                className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
              >
                <option value="ALL">All Event Types</option>
                <option value="SIGN_IN">Sign In</option>
                <option value="AUTH_FAILED">Authentication Failures</option>
                <option value="SESSION_REVOKED">Session Revocations</option>
                <option value="PRIVACY_SETTINGS_UPDATED">Privacy Updates</option>
                <option value="DATA_EXPORT_GENERATED">Data Exports</option>
              </select>
            </div>

            <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/60 overflow-hidden font-mono text-xs">
              {!auditLogs.length ? (
                <div className="p-8 text-center text-slate-400 font-sans text-xs">
                  No security audit logs match the current filter.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 flex items-center justify-between gap-4">
                    <div className="space-y-0.5 truncate">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            log.eventType.includes('FAIL')
                              ? 'bg-rose-400'
                              : log.eventType.includes('REVOKE')
                              ? 'bg-amber-400'
                              : 'bg-indigo-400'
                          }`}
                        />
                        <span className="font-semibold text-white text-[11px]">{log.eventType}</span>
                        {log.details && (
                          <span className="text-slate-400 text-[11px] font-sans truncate">{log.details}</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {log.ipAddress ? `IP: ${log.ipAddress}` : ''} {log.userAgent ? `• Device: ${log.userAgent}` : ''}
                      </p>
                    </div>

                    <span className="text-[10px] text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. PRIVACY & EXPORT TAB */}
        {activeTab === 'privacy' && (
          <div className="space-y-6">
            <form onSubmit={handleSavePrivacy} className="space-y-6">
              {privacySuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>Privacy settings saved successfully!</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Session Timeout */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-2">
                  <label className="text-xs font-semibold text-white block">Session Lifespan</label>
                  <p className="text-[11px] text-slate-400">
                    Duration before authenticated sessions expire automatically.
                  </p>
                  <select
                    value={privacyForm.sessionTimeoutDays}
                    onChange={(e) =>
                      setPrivacyForm((prev) => ({ ...prev, sessionTimeoutDays: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
                  >
                    <option value={1}>1 Day (High Security)</option>
                    <option value={7}>7 Days (Recommended)</option>
                    <option value={14}>14 Days</option>
                    <option value={30}>30 Days</option>
                  </select>
                </div>

                {/* Auto-lock Timeout */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-2">
                  <label className="text-xs font-semibold text-white block">SecureVault Auto-Lock</label>
                  <p className="text-[11px] text-slate-400">
                    Inactivity timeout before decrypted vault keys are wiped from memory.
                  </p>
                  <select
                    value={privacyForm.autoLockMinutes}
                    onChange={(e) =>
                      setPrivacyForm((prev) => ({ ...prev, autoLockMinutes: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
                  >
                    <option value={5}>5 Minutes</option>
                    <option value={15}>15 Minutes (Default)</option>
                    <option value={30}>30 Minutes</option>
                    <option value={60}>1 Hour</option>
                  </select>
                </div>

                {/* Clipboard Clearing */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-2">
                  <label className="text-xs font-semibold text-white block">Clipboard Auto-Clear</label>
                  <p className="text-[11px] text-slate-400">
                    Seconds before copied passwords are sanitized from clipboard.
                  </p>
                  <select
                    value={privacyForm.clipboardClearSeconds}
                    onChange={(e) =>
                      setPrivacyForm((prev) => ({ ...prev, clipboardClearSeconds: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
                  >
                    <option value={15}>15 Seconds</option>
                    <option value={30}>30 Seconds (Default)</option>
                    <option value={60}>60 Seconds</option>
                    <option value={0}>Never Clear</option>
                  </select>
                </div>

                {/* AI & Telemetry Toggles */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-white block">AI Document Processing</span>
                      <span className="text-[10px] text-slate-400">Allow AI Brain to retrieve document passages</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacyForm.allowAiProcessing}
                      onChange={(e) =>
                        setPrivacyForm((prev) => ({ ...prev, allowAiProcessing: e.target.checked }))
                      }
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <div>
                      <span className="text-xs font-semibold text-white block">Anonymous Telemetry</span>
                      <span className="text-[10px] text-slate-400">Zero tracking by default</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacyForm.allowTelemetry}
                      onChange={(e) =>
                        setPrivacyForm((prev) => ({ ...prev, allowTelemetry: e.target.checked }))
                      }
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPrivacy}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
              >
                {isUpdatingPrivacy ? 'Saving Preferences...' : 'Save Privacy Settings'}
              </button>
            </form>

            {/* Data Portability / Export */}
            <div className="p-5 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                    Personal Data Portability & Archive Export
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-xl">
                    Download an encrypted export containing your files catalog, sharing history, audit logs, and
                    encrypted vault backup in standard JSON format (GDPR Art. 20 compliant).
                  </p>
                </div>

                <a
                  href="/api/security/export"
                  download
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 transition"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>Download Archive (.json)</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
