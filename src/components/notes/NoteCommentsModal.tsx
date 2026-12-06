'use client';

import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  CheckCircle2,
  Trash2,
  X,
  Clock,
  User,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clsx } from 'clsx';

interface NoteCommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  noteTitle: string;
  onCommentCountChange?: (count: number) => void;
}

export const NoteCommentsModal: React.FC<NoteCommentsModalProps> = ({
  isOpen,
  onClose,
  noteId,
  noteTitle,
  onCommentCountChange,
}) => {
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchComments = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/notes/${noteId}/comments`);
      if (res.ok) {
        const data = await res.json();
        setComments(data.comments || []);
        onCommentCountChange?.((data.comments || []).length);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && noteId) {
      fetchComments();
    }
  }, [isOpen, noteId]);

  if (!isOpen) return null;

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/notes/${noteId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newComment.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        setComments([...comments, data.comment]);
        setNewComment('');
        onCommentCountChange?.(comments.length + 1);
      } else {
        alert('Failed to post comment');
      }
    } catch {
      alert('Network error while posting comment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleResolved = async (commentId: string, currentResolved: boolean) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/comments`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, resolved: !currentResolved }),
      });

      if (res.ok) {
        setComments(
          comments.map((c) => (c.id === commentId ? { ...c, resolved: !currentResolved } : c))
        );
      }
    } catch {}
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/comments?commentId=${commentId}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        const updated = comments.filter((c) => c.id !== commentId);
        setComments(updated);
        onCommentCountChange?.(updated.length);
      }
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl h-[75vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Collaboration Comments</h3>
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

        {/* Comments Stream */}
        <div className="flex-1 p-6 space-y-3.5 overflow-y-auto">
          {isLoading ? (
            <p className="text-xs text-slate-500 text-center py-6">Loading comments...</p>
          ) : comments.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 font-medium">No comments yet</p>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                Leave a comment or feedback for yourself or your collaborators.
              </p>
            </div>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className={clsx(
                  'p-3.5 rounded-2xl border transition space-y-2',
                  c.resolved
                    ? 'bg-slate-950/30 border-slate-800/60 opacity-60'
                    : 'bg-slate-950/70 border-slate-800'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-purple-600/20 text-purple-400 font-bold text-[10px] flex items-center justify-center border border-purple-500/30">
                      {c.author?.name ? c.author.name[0].toUpperCase() : 'U'}
                    </div>
                    <span className="text-xs font-semibold text-white">
                      {c.author?.name || c.author?.email || 'Collaborator'}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleResolved(c.id, c.resolved)}
                      className={clsx(
                        'px-2 py-0.5 rounded-full text-[10px] font-semibold border transition flex items-center gap-1',
                        c.resolved
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                      )}
                    >
                      <Check className="w-3 h-3" />
                      {c.resolved ? 'Resolved' : 'Resolve'}
                    </button>
                    {(c.isOwn || c.noteOwner) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(c.id)}
                        className="p-1 text-slate-500 hover:text-rose-400 transition"
                        title="Delete comment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap pl-8">
                  {c.content}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Comment Input Footer */}
        <form onSubmit={handleAddComment} className="p-4 border-t border-slate-800 bg-slate-950/60 flex gap-2 shrink-0">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Type a comment or question..."
            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={!newComment.trim()}
            isLoading={isSubmitting}
            leftIcon={<Send className="w-3.5 h-3.5" />}
            className="bg-purple-600 hover:bg-purple-500 text-white"
          >
            Post
          </Button>
        </form>
      </div>
    </div>
  );
};
