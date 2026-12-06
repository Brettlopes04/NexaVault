'use client';

import React, { useState, useEffect } from 'react';
import {
  Share2,
  UserPlus,
  Link as LinkIcon,
  Copy,
  Check,
  Trash2,
  ShieldAlert,
  Clock,
  Lock,
  X,
  Users,
  Eye,
  Edit3,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';

interface NoteShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  noteTitle: string;
}

export const NoteShareModal: React.FC<NoteShareModalProps> = ({
  isOpen,
  onClose,
  noteId,
  noteTitle,
}) => {
  const [activeTab, setActiveTab] = useState<'collaborators' | 'link'>('collaborators');
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'VIEW' | 'EDIT'>('VIEW');
  const [shares, setShares] = useState<any[]>([]);
  const [shareLinks, setShareLinks] = useState<any[]>([]);
  const [isOwner, setIsOwner] = useState(true);

  // Link generator states
  const [linkExpiryDays, setLinkExpiryDays] = useState<string>('7');
  const [linkPassword, setLinkPassword] = useState<string>('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchShareDetails = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/notes/${noteId}/share`);
      if (res.ok) {
        const data = await res.json();
        setShares(data.shares || []);
        setShareLinks(data.shareLinks || []);
        setIsOwner(data.isOwner);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && noteId) {
      fetchShareDetails();
      setStatusMsg(null);
    }
  }, [isOpen, noteId]);

  if (!isOpen) return null;

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      const res = await fetch(`/api/notes/${noteId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'USER',
          email: email.trim(),
          permission,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setEmail('');
        setStatusMsg({ type: 'success', text: data.message || 'Invitation sent successfully' });
        fetchShareDetails();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to share note' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Network error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateLink = async () => {
    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      let expiresAt: string | null = null;
      if (linkExpiryDays !== 'never') {
        const d = new Date();
        d.setDate(d.getDate() + parseInt(linkExpiryDays, 10));
        expiresAt = d.toISOString();
      }

      const res = await fetch(`/api/notes/${noteId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'LINK',
          permission: 'VIEW',
          expiresAt,
          password: linkPassword.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setLinkPassword('');
        setStatusMsg({ type: 'success', text: 'Share link created successfully' });
        fetchShareDetails();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to generate link' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Network error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokeShare = async (userShareId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/share?userShareId=${userShareId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setShares(shares.filter((s) => s.id !== userShareId));
        setStatusMsg({ type: 'success', text: 'Collaborator permission revoked' });
      }
    } catch {}
  };

  const handleRevokeLink = async (shareLinkId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/share?shareLinkId=${shareLinkId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setShareLinks(shareLinks.filter((l) => l.id !== shareLinkId));
        setStatusMsg({ type: 'success', text: 'Share link revoked successfully' });
      }
    } catch {}
  };

  const copyToClipboard = (token: string) => {
    const fullUrl = `${window.location.origin}/share/${token}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Share Note</h3>
              <p className="text-xs text-slate-400 truncate max-w-sm">"{noteTitle}"</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-3 flex gap-2 border-b border-slate-800 bg-slate-950/40">
          <button
            type="button"
            onClick={() => setActiveTab('collaborators')}
            className={clsx(
              'px-4 py-2 text-xs font-semibold rounded-t-xl transition border-b-2 flex items-center gap-2',
              activeTab === 'collaborators'
                ? 'border-indigo-500 text-indigo-400 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            )}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Collaborators ({shares.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('link')}
            className={clsx(
              'px-4 py-2 text-xs font-semibold rounded-t-xl transition border-b-2 flex items-center gap-2',
              activeTab === 'link'
                ? 'border-indigo-500 text-indigo-400 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            )}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>Share Links ({shareLinks.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[60vh]">
          {/* Status Message */}
          {statusMsg && (
            <div
              className={clsx(
                'p-3 rounded-xl text-xs flex items-center gap-2',
                statusMsg.type === 'success'
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
              )}
            >
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* TAB 1: COLLABORATORS */}
          {activeTab === 'collaborators' && (
            <div className="space-y-4">
              {isOwner ? (
                <form onSubmit={handleInviteUser} className="space-y-3">
                  <label className="text-xs font-semibold text-slate-300">Invite by Email:</label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@example.com"
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    <select
                      value={permission}
                      onChange={(e: any) => setPermission(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="VIEW">Viewer (Read-only)</option>
                      <option value="EDIT">Editor (Collaborative)</option>
                    </select>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      isLoading={isSubmitting}
                      leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                    >
                      Invite
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Only the note owner can manage invitations and collaborator permissions.
                </p>
              )}

              {/* Active Collaborators List */}
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-400">Current Participants:</p>
                {isLoading ? (
                  <p className="text-xs text-slate-500 py-2">Loading collaborators...</p>
                ) : shares.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">
                    Not shared with any users yet. Only you have access.
                  </p>
                ) : (
                  shares.map((share) => (
                    <div
                      key={share.id}
                      className="flex items-center justify-between p-3 bg-slate-950/60 border border-slate-800 rounded-xl"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {share.recipient?.name || share.recipient?.email}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate">
                          {share.recipient?.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={clsx(
                            'text-[10px] px-2 py-0.5 rounded-full font-semibold border flex items-center gap-1',
                            share.permission === 'EDIT'
                              ? 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                              : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                          )}
                        >
                          {share.permission === 'EDIT' ? <Edit3 className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                          {share.permission === 'EDIT' ? 'Editor' : 'Viewer'}
                        </span>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleRevokeShare(share.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition"
                            title="Revoke collaborator access"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SHARE LINKS */}
          {activeTab === 'link' && (
            <div className="space-y-4">
              {isOwner && (
                <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-3">
                  <p className="text-xs font-semibold text-slate-200">Create Public / Expiring Link</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Expiration:</label>
                      <select
                        value={linkExpiryDays}
                        onChange={(e) => setLinkExpiryDays(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="1">Expires in 24 hours</option>
                        <option value="7">Expires in 7 days</option>
                        <option value="30">Expires in 30 days</option>
                        <option value="never">Never expires</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Password (Optional):</label>
                      <input
                        type="password"
                        placeholder="Leave blank for open link"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={isSubmitting}
                    onClick={handleCreateLink}
                    leftIcon={<LinkIcon className="w-3.5 h-3.5" />}
                    className="w-full mt-1"
                  >
                    Generate Share Link
                  </Button>
                </div>
              )}

              {/* Active Links */}
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-400">Active Share Links:</p>
                {shareLinks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">No active share links.</p>
                ) : (
                  shareLinks.map((link) => (
                    <div
                      key={link.id}
                      className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-indigo-400 truncate max-w-xs">
                          /share/{link.token}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => copyToClipboard(link.token)}
                            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                            title="Copy link to clipboard"
                          >
                            {copiedToken === link.token ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleRevokeLink(link.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition"
                              title="Revoke link"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] text-slate-500">
                        {link.expiresAt ? (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Expires: {new Date(link.expiresAt).toLocaleDateString()}
                          </span>
                        ) : (
                          <span>Never expires</span>
                        )}
                        {link.isPasswordProtected && (
                          <span className="flex items-center gap-1 text-amber-400">
                            <Lock className="w-3 h-3" /> Password protected
                          </span>
                        )}
                        <span>Used {link.accessCount} time(s)</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Legal / Security Notice */}
          <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-slate-400 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Notice:</strong> Recipients with access may copy or download note information. Revoking access prevents future views on NexaVault, but cannot delete previously downloaded offline copies.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex justify-end shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
