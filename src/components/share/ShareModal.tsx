'use client';

import React from 'react';
import {
  X,
  Copy,
  Check,
  Lock,
  Calendar,
  Download,
  Link as LinkIcon,
  UserPlus,
  Shield,
  Eye,
  AlertTriangle,
  Send,
  Trash2,
  Clock,
  Key,
  Share2,
  MessageCircle,
  Smartphone,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { SharePermission } from '@/lib/services/sharing/types';
import {
  copyImageToSystemClipboard,
  copyTextFileContent,
  detectNativeFileShareSupport,
  ExternalShareResult,
  isImageCopyable,
  isTextCopyable,
  openWhatsAppWithLink,
  shareFileNatively,
  shareToWhatsApp,
  triggerBrowserFileDownload,
} from '@/lib/sharing/externalShare';

interface ShareModalProps {
  item: any | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ item, onClose }) => {
  const isFolderItem = Boolean(item?.hasOwnProperty('filesCount') || item?.type === 'folder' || item?.itemType === 'folder');
  const [activeSubTab, setActiveSubTab] = React.useState<'apps' | 'link' | 'invite'>(
    isFolderItem ? 'link' : 'apps'
  );
  const [extStatus, setExtStatus] = React.useState<ExternalShareResult | null>(null);
  const [extLoading, setExtLoading] = React.useState(false);
  const [showWhatsAppFallback, setShowWhatsAppFallback] = React.useState(false);
  const [nativeSupport, setNativeSupport] = React.useState<{ hasShareApi: boolean; canShareFiles: boolean }>({
    hasShareApi: false,
    canShareFiles: false,
  });

  React.useEffect(() => {
    setNativeSupport(detectNativeFileShareSupport());
    setExtStatus(null);
    setShowWhatsAppFallback(false);
  }, [item?.id]);

  // Link state
  const [password, setPassword] = React.useState('');
  const [expiresInDays, setExpiresInDays] = React.useState<number>(7);
  const [permission, setPermission] = React.useState<SharePermission>('VIEW');
  const [allowDownload, setAllowDownload] = React.useState(true);
  const [maxUses, setMaxUses] = React.useState<string>('');
  const [shareUrl, setShareUrl] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [linkLoading, setLinkLoading] = React.useState(false);

  // Invite state
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [invitePermission, setInvitePermission] = React.useState<SharePermission>('VIEW');
  const [inviteExpiresInDays, setInviteExpiresInDays] = React.useState<number>(30);
  const [inviteLoading, setInviteLoading] = React.useState(false);
  const [inviteSuccess, setInviteSuccess] = React.useState<string | null>(null);
  const [inviteError, setInviteError] = React.useState<string | null>(null);

  if (!item) return null;

  const isFolder = item.hasOwnProperty('filesCount') || item.type === 'folder';

  const handleGenerateLink = async () => {
    setLinkLoading(true);
    try {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: !isFolder ? item.id : undefined,
          folderId: isFolder ? item.id : undefined,
          password: password.trim() || undefined,
          expiresInDays: Number(expiresInDays) || undefined,
          permission,
          allowDownload,
          maxUses: maxUses ? parseInt(maxUses) : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShareUrl(data.shareLink.url);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLinkLoading(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim()) return;
    setInviteLoading(true);
    setInviteSuccess(null);
    setInviteError(null);

    try {
      const res = await fetch('/api/share/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: !isFolder ? item.id : undefined,
          folderId: isFolder ? item.id : undefined,
          recipientEmail: recipientEmail.trim(),
          permission: invitePermission,
          expiresInDays: Number(inviteExpiresInDays) || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send invite');
      }
      setInviteSuccess(`Invitation sent to ${recipientEmail}!`);
      setRecipientEmail('');
    } catch (err: any) {
      setInviteError(err.message);
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const generateOrGetSecureLink = async (): Promise<string | null> => {
    if (shareUrl) return shareUrl;
    const res = await fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileId: !isFolder ? item.id : undefined,
        folderId: isFolder ? item.id : undefined,
        expiresInDays: 7,
        permission: 'DOWNLOAD',
        allowDownload: true,
      }),
    });
    const data = await res.json();
    if (res.ok && data.shareLink?.url) {
      setShareUrl(data.shareLink.url);
      return data.shareLink.url;
    }
    return null;
  };

  const handleNativeDeviceShare = async () => {
    setExtLoading(true);
    setExtStatus(null);
    try {
      const result = await shareFileNatively(item);
      setExtStatus(result);
    } finally {
      setExtLoading(false);
    }
  };

  const handleWhatsAppShare = async () => {
    setExtLoading(true);
    setExtStatus(null);
    try {
      const result = await shareToWhatsApp(item);
      setExtStatus(result);
      if (result.status === 'fallback') {
        setShowWhatsAppFallback(true);
      }
    } finally {
      setExtLoading(false);
    }
  };

  const handleDownloadAndOpenWhatsApp = () => {
    triggerBrowserFileDownload(item);
    window.open('https://web.whatsapp.com/', '_blank', 'noopener,noreferrer');
    setExtStatus({
      status: 'downloaded',
      message: `"${item.name}" downloaded to your device.`,
      detail: 'Attach or drag the downloaded file into your WhatsApp chat.',
    });
  };

  const handleWhatsAppWithSecureLink = async () => {
    setExtLoading(true);
    try {
      const url = await generateOrGetSecureLink();
      if (url) {
        openWhatsAppWithLink(item.name, url);
        setExtStatus({
          status: 'shared',
          message: 'Opened WhatsApp with your secure NexaVault share link.',
        });
      } else {
        setExtStatus({ status: 'error', message: 'Could not generate secure share link.' });
      }
    } finally {
      setExtLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl relative">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">Share "{item.name}"</h3>
              <p className="text-[11px] text-slate-400">Configure secure permissions & collaboration</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex bg-slate-800/60 p-1 rounded-xl border border-slate-800 text-xs">
          {!isFolder && (
            <button
              onClick={() => setActiveSubTab('apps')}
              className={`flex-1 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
                activeSubTab === 'apps' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp &amp; Apps</span>
            </button>
          )}
          <button
            onClick={() => setActiveSubTab('link')}
            className={`flex-1 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
              activeSubTab === 'link' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>Secure Link</span>
          </button>
          <button
            onClick={() => setActiveSubTab('invite')}
            className={`flex-1 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
              activeSubTab === 'invite' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite User</span>
          </button>
        </div>

        {activeSubTab === 'apps' && !isFolder ? (
          <div className="space-y-4">
            {/* Browser Capability Banner */}
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] flex items-start gap-2.5 text-slate-300">
              <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                {nativeSupport.canShareFiles ? (
                  <span>
                    <strong className="text-emerald-400">Direct file sharing is supported</strong> on this browser. You can attach the actual file directly to WhatsApp, Gmail, or other installed apps.
                  </span>
                ) : (
                  <span>
                    <strong className="text-amber-400">Browser limitation detected:</strong> This browser does not allow websites to attach arbitrary files directly to the OS clipboard or WhatsApp. Use <strong>Download &amp; Attach</strong> or send a <strong>Secure Link</strong>.
                  </span>
                )}
              </div>
            </div>

            {extStatus && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  extStatus.status === 'shared' || extStatus.status === 'copied' || extStatus.status === 'downloaded'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : extStatus.status === 'cancelled'
                    ? 'bg-slate-800 border-slate-700 text-slate-300'
                    : extStatus.status === 'fallback'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{extStatus.message}</p>
                  {extStatus.detail && <p className="text-[11px] opacity-85 mt-0.5">{extStatus.detail}</p>}
                </div>
              </div>
            )}

            {/* Primary External Share Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={extLoading}
                onClick={handleWhatsAppShare}
                className="p-3 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/35 text-left flex items-center gap-3 transition disabled:opacity-50"
              >
                <div className="w-9 h-9 rounded-lg bg-[#25D366] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">WhatsApp</p>
                  <p className="text-[10px] text-slate-300">
                    {nativeSupport.canShareFiles ? 'Send actual file' : 'Download / link fallback'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={extLoading || !nativeSupport.hasShareApi}
                onClick={handleNativeDeviceShare}
                className="p-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-left flex items-center gap-3 transition disabled:opacity-40"
              >
                <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Share via Device</p>
                  <p className="text-[10px] text-slate-300">
                    {nativeSupport.hasShareApi ? 'Gmail, Outlook, Teams...' : 'Unavailable in browser'}
                  </p>
                </div>
              </button>
            </div>

            {/* WhatsApp Desktop / Fallback Options */}
            {(showWhatsAppFallback || !nativeSupport.canShareFiles) && (
              <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-2.5">
                <p className="text-xs font-semibold text-white">WhatsApp Desktop &amp; Web Options</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadAndOpenWhatsApp}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-950 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Download File &amp; Open WhatsApp Web</span>
                  </button>
                  <button
                    type="button"
                    disabled={extLoading}
                    onClick={handleWhatsAppWithSecureLink}
                    className="px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-xs font-semibold text-slate-950 flex items-center gap-1.5"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Send Secure Link on WhatsApp</span>
                  </button>
                </div>
              </div>
            )}

            {/* System Clipboard & Download Actions */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                System Clipboard &amp; Download
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  disabled={extLoading}
                  onClick={async () => {
                    const url = await generateOrGetSecureLink();
                    if (url) {
                      await navigator.clipboard.writeText(url);
                      setExtStatus({ status: 'copied', message: 'Your secure sharing link has been copied.' });
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-200 flex items-center gap-2 transition"
                >
                  <LinkIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">Copy Secure Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/api/files/${encodeURIComponent(item.id)}/download`;
                    navigator.clipboard.writeText(url);
                    setExtStatus({ status: 'copied', message: 'Authorized file download link copied.' });
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-200 flex items-center gap-2 transition"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">Copy File Link</span>
                </button>

                {isTextCopyable(item) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await copyTextFileContent(item);
                      setExtStatus(res);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-200 flex items-center gap-2 transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">Copy Text Content</span>
                  </button>
                )}

                {isImageCopyable(item) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await copyImageToSystemClipboard(item);
                      setExtStatus(res);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-200 flex items-center gap-2 transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Copy Image (Pasteable)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerBrowserFileDownload(item);
                    setExtStatus({ status: 'downloaded', message: `"${item.name}" downloaded.` });
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-200 flex items-center gap-2 transition"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">Download File</span>
                </button>
              </div>
            </div>
          </div>
        ) : activeSubTab === 'link' ? (
          <div className="space-y-4">
            {!shareUrl ? (
              <div className="space-y-3.5">
                {/* Permission Level */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Permission Level</span>
                  </label>
                  <select
                    value={permission}
                    onChange={(e) => {
                      const val = e.target.value as SharePermission;
                      setPermission(val);
                      if (val === 'DOWNLOAD' || val === 'EDIT') setAllowDownload(true);
                      else setAllowDownload(false);
                    }}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="VIEW">View Only (Metadata & Inline Preview)</option>
                    <option value="DOWNLOAD">Download Allowed (View & Download Raw Blob)</option>
                    <option value="EDIT">Full Edit & Collaboration</option>
                  </select>
                </div>

                {/* Expiration */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Link Expiration</span>
                    </label>
                    <select
                      value={expiresInDays}
                      onChange={(e) => setExpiresInDays(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value={1}>24 hours</option>
                      <option value={7}>7 days</option>
                      <option value={30}>30 days</option>
                      <option value={0}>Never expires</option>
                    </select>
                  </div>

                  {/* Max uses */}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Max Access Limit</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Unlimited"
                      value={maxUses}
                      onChange={(e) => setMaxUses(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Optional Password */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Optional Recipient Password</span>
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave empty for unpassworded link"
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Download Toggle */}
                <div className="flex items-center justify-between p-2.5 bg-slate-800/40 border border-slate-800 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-indigo-400" />
                    <div>
                      <span className="text-xs font-medium text-slate-200 block">Allow File Download</span>
                      <span className="text-[10px] text-slate-400">If disabled, recipient can only view previews</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowDownload}
                    onChange={(e) => setAllowDownload(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                  />
                </div>

                {/* Warning note */}
                <div className="p-2.5 bg-slate-800/20 border border-slate-800 rounded-xl flex items-start gap-2 text-[11px] text-slate-400 leading-normal">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Tokens use 256-bit entropy. Revoking a link terminates future server access, but cannot erase local
                    copies already downloaded by recipients.
                  </span>
                </div>

                <button
                  onClick={handleGenerateLink}
                  disabled={linkLoading}
                  className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
                >
                  {linkLoading ? 'Creating Secure Token...' : 'Generate Secure Share Link'}
                </button>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in">
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>Secure share link created with cryptographic token hash!</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Public Access Link</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-300 font-mono focus:outline-none"
                    />
                    <button
                      onClick={handleCopy}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setShareUrl(null)}
                  className="w-full py-2 text-xs text-slate-400 hover:text-white transition"
                >
                  Generate Another Link
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Invite Collaborator Form */
          <form onSubmit={handleSendInvite} className="space-y-3.5">
            {inviteSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{inviteSuccess}</span>
              </div>
            )}

            {inviteError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>{inviteError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Recipient Email Address</label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="collaborator@example.com"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Permission Role</label>
                <select
                  value={invitePermission}
                  onChange={(e) => setInvitePermission(e.target.value as SharePermission)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="VIEW">Viewer (Preview only)</option>
                  <option value="DOWNLOAD">Downloader (+ Raw Download)</option>
                  <option value="EDIT">Editor (+ Replace/Edit)</option>
                  <option value="MANAGE">Manager (+ Re-share)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Access Expiry</label>
                <select
                  value={inviteExpiresInDays}
                  onChange={(e) => setInviteExpiresInDays(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value={7}>7 days</option>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={0}>No expiry</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={inviteLoading || !recipientEmail.trim()}
              className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-600/30 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{inviteLoading ? 'Sending Invitation...' : 'Send Collaborator Invitation'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
