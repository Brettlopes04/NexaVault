'use client';

import React, { use } from 'react';
import {
  HardDrive,
  Download,
  Lock,
  FileText,
  AlertCircle,
  Clock,
  Shield,
  Folder,
  Eye,
  Info,
  MessageSquare,
  Send,
  UserCheck,
} from 'lucide-react';

export default function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [password, setPassword] = React.useState('');
  const [data, setData] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [comments, setComments] = React.useState<any[]>([]);
  const [newComment, setNewComment] = React.useState('');
  const [commentLoading, setCommentLoading] = React.useState(false);

  const fetchShareData = async (pass?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/share/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass || password }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Access denied');
      }
      setData(resData);
      if (resData.link?.file?.id) {
        loadComments(resData.link.file.id);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadComments = async (fileId: string) => {
    try {
      const res = await fetch(`/api/share/comments?fileId=${fileId}`);
      if (res.ok) {
        const json = await res.json();
        setComments(json.comments || []);
      }
    } catch (e) {
      // Ignored for anonymous visitors
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !data?.link?.file?.id) return;
    setCommentLoading(true);
    try {
      const res = await fetch('/api/share/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: data.link.file.id, content: newComment.trim() }),
      });
      if (res.ok) {
        setNewComment('');
        loadComments(data.link.file.id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCommentLoading(false);
    }
  };

  React.useEffect(() => {
    fetchShareData();
  }, [token]);

  const file = data?.link?.file;
  const folder = data?.link?.folder;
  const isImage = file?.mimeType?.startsWith('image/');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <HardDrive className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-white font-mono tracking-wider">NEXAVAULT</h1>
              <p className="text-xs text-slate-400">Secure Shared Item</p>
            </div>
          </div>
          {data?.link?.ownerName && (
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">Shared by</span>
              <span className="text-xs font-semibold text-indigo-400">{data.link.ownerName}</span>
            </div>
          )}
        </div>

        {loading && (
          <div className="text-center py-12 text-slate-400 text-sm flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span>Validating secure link token...</span>
          </div>
        )}

        {error && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-start gap-3 text-rose-400 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-rose-300">Access Restricted</p>
              <p className="text-xs leading-relaxed text-rose-400/90">{error}</p>
            </div>
          </div>
        )}

        {/* Password Prompt */}
        {data?.isPasswordRequired && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchShareData(password);
            }}
            className="space-y-4 py-2"
          >
            <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 font-medium flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>This shared link is password-protected. Enter the recipient password to continue.</span>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Link Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password..."
                className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-600/30 transition active:scale-98"
            >
              Unlock Shared Item
            </button>
          </form>
        )}

        {/* File Detail View */}
        {file && (
          <div className="space-y-6">
            <div className="p-6 bg-slate-800/40 border border-slate-800 rounded-2xl text-center space-y-4">
              {isImage ? (
                <div className="max-h-64 overflow-hidden rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-center">
                  <img
                    src={`/api/files/${file.id}/preview?token=${token}`}
                    alt={file.name}
                    className="max-h-64 object-contain"
                  />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 mx-auto flex items-center justify-center text-indigo-400">
                  <FileText className="w-10 h-10" />
                </div>
              )}

              <div>
                <h2 className="text-lg font-bold text-white break-all">{file.name}</h2>
                <div className="flex items-center justify-center gap-3 text-xs text-slate-400 mt-1">
                  <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                  <span>•</span>
                  <span className="uppercase">{file.extension || 'file'}</span>
                  <span>•</span>
                  <span className="text-indigo-400 font-medium">Permission: {data.link.permission}</span>
                </div>
              </div>

              {/* Badges / Expiry */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {data.link.expiresAt && (
                  <span className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-full text-[11px] flex items-center gap-1.5 font-medium">
                    <Clock className="w-3 h-3" />
                    Expires {new Date(data.link.expiresAt).toLocaleDateString()}
                  </span>
                )}
                {data.link.maxUses && (
                  <span className="px-2.5 py-1 bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 rounded-full text-[11px] flex items-center gap-1.5 font-medium">
                    <Eye className="w-3 h-3" />
                    Uses: {data.link.accessCount} / {data.link.maxUses}
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2">
                {data.link.allowDownload ? (
                  <a
                    href={`/api/share/${token}/download`}
                    download
                    className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition text-sm inline-flex active:scale-98"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Shared File</span>
                  </a>
                ) : (
                  <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4 text-amber-400" />
                    <span>Download is disabled for this link. View-only preview allowed.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Security Notice */}
            <div className="p-4 bg-slate-800/30 border border-slate-800/70 rounded-2xl flex items-start gap-3 text-slate-400 text-xs leading-relaxed">
              <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-300">Security & Privacy Notice</p>
                <p className="mt-0.5">
                  This file is hosted in NexaVault personal digital vault. Link revocation terminates server-authorized
                  access immediately, but cannot erase copies already downloaded to recipient devices.
                </p>
              </div>
            </div>

            {/* Collaboration & Comments */}
            <div className="border-t border-slate-800/80 pt-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <MessageSquare className="w-4 h-4 text-indigo-400" />
                <span>Collaboration Comments ({comments.length})</span>
              </div>

              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No comments yet. Start a discussion below.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-xl space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-indigo-300">{c.userName}</span>
                        <span className="text-slate-400">{new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-xs text-slate-200">{c.content}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment or question..."
                  className="flex-1 px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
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

        {/* Folder Detail View */}
        {folder && (
          <div className="space-y-6">
            <div className="p-6 bg-slate-800/40 border border-slate-800 rounded-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                  <Folder className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">{folder.name}</h2>
                  <p className="text-xs text-slate-400">
                    {folder.filesCount} file(s) • {folder.subfoldersCount} subfolder(s)
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-800 border-t border-slate-800 pt-3 max-h-72 overflow-y-auto">
                {folder.files.map((f: any) => (
                  <div key={f.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 truncate">
                      <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="font-medium text-slate-200 truncate">{f.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-slate-400 font-mono">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
                      {data.link.allowDownload && (
                        <a
                          href={`/api/files/${f.id}/download?token=${token}`}
                          className="p-1.5 text-indigo-400 hover:text-white rounded-lg hover:bg-slate-700/60 transition"
                          title="Download file"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
