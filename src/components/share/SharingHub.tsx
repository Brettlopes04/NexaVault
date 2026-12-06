'use client';

import React from 'react';
import {
  Share2,
  Link as LinkIcon,
  Users,
  Clock,
  Shield,
  Download,
  Eye,
  Trash2,
  Copy,
  Check,
  AlertCircle,
  FileText,
  Folder,
  Send,
  MessageSquare,
  Lock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  ShareLinkDetail,
  UserShareDetail,
  ShareAccessLogDetail,
  SharingDashboardData,
  FileCommentDetail,
} from '@/lib/services/sharing/types';

export const SharingHub: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState<'by-me' | 'with-me' | 'invitations' | 'activity'>('by-me');
  const [data, setData] = React.useState<SharingDashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Comments modal state
  const [selectedFileForComments, setSelectedFileForComments] = React.useState<{ id: string; name: string } | null>(null);
  const [comments, setComments] = React.useState<FileCommentDetail[]>([]);
  const [newComment, setNewComment] = React.useState('');
  const [commentLoading, setCommentLoading] = React.useState(false);

  const fetchDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/share');
      if (!res.ok) throw new Error('Failed to load sharing dashboard');
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchDashboard();
  }, []);

  const handleCopy = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRevokeLink = async (linkId: string) => {
    if (!confirm('Revoke this share link? Future access will be immediately blocked.')) return;
    try {
      const res = await fetch('/api/share/manage', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linkId, action: 'REVOKE' }),
      });
      if (res.ok) fetchDashboard();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    if (!confirm('Permanently delete this share link?')) return;
    try {
      const res = await fetch(`/api/share/manage?linkId=${linkId}`, {
        method: 'DELETE',
      });
      if (res.ok) fetchDashboard();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRespondInvitation = async (shareId: string, action: 'ACCEPT' | 'DECLINE') => {
    try {
      const res = await fetch('/api/share/invitations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareId, action }),
      });
      if (res.ok) fetchDashboard();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRevokeUserShare = async (shareId: string) => {
    if (!confirm('Revoke access for this collaborator?')) return;
    try {
      const res = await fetch(`/api/share/invitations?shareId=${shareId}`, {
        method: 'DELETE',
      });
      if (res.ok) fetchDashboard();
    } catch (err) {
      console.error(err);
    }
  };

  const openComments = async (file: { id: string; name: string }) => {
    setSelectedFileForComments(file);
    try {
      const res = await fetch(`/api/share/comments?fileId=${file.id}`);
      if (res.ok) {
        const json = await res.json();
        setComments(json.comments || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !selectedFileForComments) return;
    setCommentLoading(true);
    try {
      const res = await fetch('/api/share/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: selectedFileForComments.id,
          content: newComment.trim(),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setComments((prev) => [...prev, json.comment]);
        setNewComment('');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCommentLoading(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`/api/share/comments?commentId=${commentId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Header Banner */}
      <div className="p-6 border-b border-slate-800/80 bg-slate-900/40 backdrop-blur-md">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-600/20">
                <Share2 className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight">Secure Sharing & Collaboration Hub</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Cryptographic links, role-based user invitations, access audits, and discussion threads.
            </p>
          </div>

          <button
            onClick={fetchDashboard}
            disabled={loading}
            className="self-start sm:self-auto px-3.5 py-2 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Stats Row */}
        {data && (
          <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <div className="p-3.5 bg-slate-800/40 border border-slate-800 rounded-2xl">
              <span className="text-[10px] text-slate-400 uppercase font-mono block">Active Links</span>
              <span className="text-lg font-bold text-white mt-0.5 block">
                {data.sharedByMe.links.filter((l) => l.status === 'ACTIVE').length}
              </span>
            </div>
            <div className="p-3.5 bg-slate-800/40 border border-slate-800 rounded-2xl">
              <span className="text-[10px] text-slate-400 uppercase font-mono block">Direct Collaborators</span>
              <span className="text-lg font-bold text-indigo-400 mt-0.5 block">
                {data.sharedByMe.userShares.length}
              </span>
            </div>
            <div className="p-3.5 bg-slate-800/40 border border-slate-800 rounded-2xl">
              <span className="text-[10px] text-slate-400 uppercase font-mono block">Shared With Me</span>
              <span className="text-lg font-bold text-violet-400 mt-0.5 block">
                {data.sharedWithMe.length}
              </span>
            </div>
            <div className="p-3.5 bg-slate-800/40 border border-slate-800 rounded-2xl">
              <span className="text-[10px] text-slate-400 uppercase font-mono block">Pending Invites</span>
              <span className="text-lg font-bold text-amber-400 mt-0.5 block">
                {data.pendingInvitations.length}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main Body */}
      <div className="max-w-6xl mx-auto w-full p-6 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 text-xs font-medium space-x-6">
          <button
            onClick={() => setActiveTab('by-me')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'by-me'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>Shared by Me ({data?.sharedByMe.links.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('with-me')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'with-me'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Shared with Me ({data?.sharedWithMe.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('invitations')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'invitations'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Invitations ({data?.pendingInvitations.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('activity')}
            className={`pb-3 border-b-2 flex items-center gap-2 transition ${
              activeTab === 'activity'
                ? 'border-indigo-500 text-indigo-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Access Audit Logs</span>
          </button>
        </div>

        {error && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center gap-3 text-rose-400 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 1. SHARED BY ME */}
        {activeTab === 'by-me' && (
          <div className="space-y-6">
            {/* Share Links */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <LinkIcon className="w-3.5 h-3.5 text-indigo-400" />
                <span>Public & Password-Protected Links</span>
              </h3>

              {!data?.sharedByMe.links.length ? (
                <div className="p-8 text-center bg-slate-900/30 border border-slate-800/80 rounded-2xl text-xs text-slate-400">
                  You haven't created any share links yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/40 overflow-hidden">
                  {data.sharedByMe.links.map((link) => (
                    <div key={link.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-indigo-400" />
                          <span className="font-semibold text-white">{link.fileName || link.folderName || 'Shared item'}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              link.status === 'ACTIVE'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : link.status === 'REVOKED'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            }`}
                          >
                            {link.status}
                          </span>
                          {link.isPasswordProtected && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] flex items-center gap-1">
                              <Lock className="w-3 h-3 text-amber-400" /> Protected
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                          <span>Role: {link.permission}</span>
                          <span>•</span>
                          <span>Downloads: {link.allowDownload ? 'Allowed' : 'Disabled'}</span>
                          <span>•</span>
                          <span>Accesses: {link.accessCount} {link.maxUses ? `/ ${link.maxUses}` : ''}</span>
                          {link.expiresAt && (
                            <>
                              <span>•</span>
                              <span>Expires: {new Date(link.expiresAt).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleCopy(link.id, link.url)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700/80 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          {copiedId === link.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === link.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {!link.isRevoked && (
                          <button
                            onClick={() => handleRevokeLink(link.id)}
                            className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-semibold transition"
                          >
                            Revoke
                          </button>
                        )}

                        <button
                          onClick={() => handleDeleteLink(link.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg transition"
                          title="Delete link"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct User Collaborators */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>Direct User Collaborators</span>
              </h3>

              {!data?.sharedByMe.userShares.length ? (
                <div className="p-8 text-center bg-slate-900/30 border border-slate-800/80 rounded-2xl text-xs text-slate-400">
                  No direct collaborator invitations sent yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/40 overflow-hidden">
                  {data.sharedByMe.userShares.map((share) => (
                    <div key={share.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{share.itemName}</span>
                          <span className="text-slate-400">shared with</span>
                          <span className="font-medium text-indigo-400">{share.recipientEmail}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              share.status === 'ACCEPTED'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : share.status === 'PENDING'
                                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            }`}
                          >
                            {share.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Role: <span className="text-slate-200 font-medium">{share.permission}</span> • Invited:{' '}
                          {new Date(share.createdAt).toLocaleDateString()}
                        </p>
                      </div>

                      {share.status !== 'REVOKED' && (
                        <button
                          onClick={() => handleRevokeUserShare(share.id)}
                          className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-lg text-xs font-semibold transition self-start sm:self-auto"
                        >
                          Revoke Access
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. SHARED WITH ME */}
        {activeTab === 'with-me' && (
          <div className="space-y-4">
            {!data?.sharedWithMe.length ? (
              <div className="p-12 text-center bg-slate-900/30 border border-slate-800/80 rounded-2xl text-xs text-slate-400">
                No files or folders have been shared with your account yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.sharedWithMe.map((item) => (
                  <div key={item.id} className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                          {item.itemType === 'folder' ? <Folder className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                        </div>
                        <div>
                          <h4 className="font-semibold text-sm text-white break-all">{item.itemName}</h4>
                          <p className="text-[11px] text-slate-400">
                            By {item.ownerName} ({item.ownerEmail})
                          </p>
                        </div>
                      </div>

                      <span className="px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 rounded text-[10px] font-semibold shrink-0">
                        {item.permission}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                      <span className="text-[11px] text-slate-400">
                        {item.fileSize ? `${(item.fileSize / 1024 / 1024).toFixed(2)} MB` : 'Folder'}
                      </span>

                      <div className="flex items-center gap-2">
                        {item.fileId && (
                          <button
                            onClick={() => openComments({ id: item.fileId!, name: item.itemName })}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center gap-1 transition"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Discuss</span>
                          </button>
                        )}

                        {item.fileId && (item.permission === 'DOWNLOAD' || item.permission === 'EDIT' || item.permission === 'MANAGE') && (
                          <a
                            href={`/api/files/${item.fileId}/download`}
                            download
                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. PENDING INVITATIONS */}
        {activeTab === 'invitations' && (
          <div className="space-y-4">
            {!data?.pendingInvitations.length ? (
              <div className="p-12 text-center bg-slate-900/30 border border-slate-800/80 rounded-2xl text-xs text-slate-400">
                You have no pending collaborator invitations.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/40 overflow-hidden">
                {data.pendingInvitations.map((inv) => (
                  <div key={inv.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{inv.itemName}</span>
                        <span className="text-slate-400">invited by</span>
                        <span className="font-medium text-indigo-400">{inv.ownerEmail}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Requested Role:{' '}
                        <span className="text-indigo-300 font-semibold">{inv.permission}</span> • Date:{' '}
                        {new Date(inv.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleRespondInvitation(inv.id, 'ACCEPT')}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>

                      <button
                        onClick={() => handleRespondInvitation(inv.id, 'DECLINE')}
                        className="px-4 py-1.5 bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. ACTIVITY & AUDIT */}
        {activeTab === 'activity' && (
          <div className="space-y-4">
            {!data?.recentActivity.length ? (
              <div className="p-12 text-center bg-slate-900/30 border border-slate-800/80 rounded-2xl text-xs text-slate-400">
                No recent sharing activity recorded.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-900/40 overflow-hidden">
                {data.recentActivity.map((log) => (
                  <div key={log.id} className="p-4 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                          log.action === 'DOWNLOAD'
                            ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                            : log.action === 'VIEW'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : log.action === 'COMMENT'
                            ? 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}
                      >
                        {log.action[0]}
                      </span>
                      <div>
                        <p className="text-slate-200">
                          <span className="font-semibold text-white">{log.userName}</span> performed{' '}
                          <span className="font-mono text-indigo-400">{log.action}</span>
                          {log.itemName ? ` on "${log.itemName}"` : ''}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {log.ipAddress ? `IP: ${log.ipAddress}` : ''} {log.userAgent ? `• Device: ${log.userAgent}` : ''}
                        </p>
                      </div>
                    </div>

                    <span className="text-[11px] text-slate-400 font-mono shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Discussion / Comments Modal */}
      {selectedFileForComments && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-sm text-white">Discussion on "{selectedFileForComments.name}"</h3>
              </div>
              <button
                onClick={() => setSelectedFileForComments(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {!comments.length ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">No comments yet. Start the conversation!</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-xl space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-indigo-300">{c.userName}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">
                          {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {c.isOwner && (
                          <button
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-slate-400 hover:text-rose-400 p-0.5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-200">{c.content}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendComment} className="flex gap-2 pt-2 border-t border-slate-800">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={commentLoading || !newComment.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
