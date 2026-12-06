'use client';

import React, { useState } from 'react';
import {
  NoteItemData,
  NoteFolderData,
  NoteColor,
  NoteContentType,
  NotesNavFilter,
} from '@/types/notes';
import {
  Search,
  LayoutGrid,
  List,
  Plus,
  Pin,
  Star,
  MoreVertical,
  PenTool,
  Volume2,
  FileCode2,
  CheckSquare,
  Paperclip,
  Trash2,
  Archive,
  Copy,
  RotateCcw,
  Tag,
  Folder,
  Palette,
  Check,
  Sparkles,
  Lock,
  Shield,
} from 'lucide-react';
import { clsx } from 'clsx';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';

interface NotesGridProps {
  notes: NoteItemData[];
  folders: NoteFolderData[];
  activeFilter: NotesNavFilter;
  activeFolderId: string | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedColor: string;
  setSelectedColor: (c: string) => void;
  selectedType: string;
  setSelectedType: (t: string) => void;
  sortBy: string;
  setSortBy: (s: string) => void;
  viewMode: 'grid' | 'list';
  setViewMode: (v: 'grid' | 'list') => void;
  onOpenNote: (note: NoteItemData) => void;
  onCreateQuickNote: () => void;
  onTogglePin: (noteId: string, current: boolean) => void;
  onToggleFavorite: (noteId: string, current: boolean) => void;
  onDuplicateNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onRestoreNote: (noteId: string) => void;
  onPermanentDeleteNote: (noteId: string) => void;
  onBulkAction: (action: string, noteIds: string[], extra?: any) => void;
}

const COLOR_CARD_THEMES: Record<NoteColor, { border: string; bg: string; hover: string; accent: string }> = {
  default: { border: 'border-slate-800/80', bg: 'bg-slate-900/60', hover: 'hover:border-slate-700', accent: '#64748b' },
  amber: { border: 'border-amber-700/40', bg: 'bg-amber-950/20', hover: 'hover:border-amber-500/50', accent: '#f59e0b' },
  emerald: { border: 'border-emerald-700/40', bg: 'bg-emerald-950/20', hover: 'hover:border-emerald-500/50', accent: '#10b981' },
  blue: { border: 'border-blue-700/40', bg: 'bg-blue-950/20', hover: 'hover:border-blue-500/50', accent: '#3b82f6' },
  purple: { border: 'border-purple-700/40', bg: 'bg-purple-950/20', hover: 'hover:border-purple-500/50', accent: '#a855f7' },
  rose: { border: 'border-rose-700/40', bg: 'bg-rose-950/20', hover: 'hover:border-rose-500/50', accent: '#f43f5e' },
  slate: { border: 'border-slate-700/60', bg: 'bg-slate-950/60', hover: 'hover:border-slate-600', accent: '#94a3b8' },
};

export const NotesGrid: React.FC<NotesGridProps> = ({
  notes,
  folders,
  activeFilter,
  activeFolderId,
  searchQuery,
  setSearchQuery,
  selectedColor,
  setSelectedColor,
  selectedType,
  setSelectedType,
  sortBy,
  setSortBy,
  viewMode,
  setViewMode,
  onOpenNote,
  onCreateQuickNote,
  onTogglePin,
  onToggleFavorite,
  onDuplicateNote,
  onDeleteNote,
  onRestoreNote,
  onPermanentDeleteNote,
  onBulkAction,
}) => {
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [activeMenuNoteId, setActiveMenuNoteId] = useState<string | null>(null);

  const isTrashView = activeFilter === 'trash';
  const isArchiveView = activeFilter === 'archive';

  // Partition notes into Pinned vs Others (only in default views)
  const pinnedNotes = !isTrashView && !isArchiveView ? notes.filter((n) => n.isPinned) : [];
  const regularNotes = !isTrashView && !isArchiveView ? notes.filter((n) => !n.isPinned) : notes;

  const toggleSelectNote = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedNoteIds.length === notes.length) {
      setSelectedNoteIds([]);
    } else {
      setSelectedNoteIds(notes.map((n) => n.id));
    }
  };

  const formatEditedTime = (isoString: string) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

    if (diffHours < 24 && date.getDate() === now.getDate()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const getCleanSnippet = (note: NoteItemData) => {
    if (note.plainText && note.plainText.trim()) {
      return note.plainText.substring(0, 140);
    }
    if (note.content?.bodyHtml) {
      const stripped = note.content.bodyHtml.replace(/<[^>]*>?/gm, '').trim();
      return stripped ? stripped.substring(0, 140) : '';
    }
    return '';
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-slate-950">
      {/* 1. Dashboard Filter & Action Bar */}
      <div className="p-4 sm:p-6 border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md space-y-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes, text, tags..."
              className="w-full pl-10 pr-4 py-2 bg-slate-800/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-amber-500 transition"
            />
          </div>

          {/* Quick Actions & View Toggles */}
          <div className="flex items-center gap-2">
            {!isTrashView && (
              <button
                onClick={onCreateQuickNote}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-white font-semibold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 transition active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>New Note</span>
              </button>
            )}

            {/* Grid vs List view toggle */}
            <div className="flex items-center bg-slate-800/60 p-1 rounded-xl border border-slate-700/60">
              <button
                onClick={() => setViewMode('grid')}
                className={clsx(
                  'p-1.5 rounded-lg transition',
                  viewMode === 'grid' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-white'
                )}
                title="Grid view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={clsx(
                  'p-1.5 rounded-lg transition',
                  viewMode === 'list' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-white'
                )}
                title="List view"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Pills & Sorting */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Color & Type Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Color pills */}
            <div className="flex items-center gap-1 bg-slate-800/40 p-1 rounded-xl border border-slate-700/40">
              <button
                onClick={() => setSelectedColor('all')}
                className={clsx(
                  'px-2 py-0.5 rounded-lg text-[11px] font-medium transition',
                  selectedColor === 'all' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                )}
              >
                All
              </button>
              {(Object.keys(COLOR_CARD_THEMES) as NoteColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setSelectedColor(selectedColor === c ? 'all' : c)}
                  className={clsx(
                    'w-4 h-4 rounded-full border transition',
                    selectedColor === c ? 'border-white scale-110 shadow' : 'border-transparent hover:scale-105'
                  )}
                  style={{
                    backgroundColor:
                      c === 'default'
                        ? '#64748b'
                        : c === 'amber'
                        ? '#d97706'
                        : c === 'emerald'
                        ? '#059669'
                        : c === 'blue'
                        ? '#2563eb'
                        : c === 'purple'
                        ? '#7c3aed'
                        : c === 'rose'
                        ? '#e11d48'
                        : '#334155',
                  }}
                  title={`Filter by ${c}`}
                />
              ))}
            </div>

            {/* Sort order */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-slate-800/60 border border-slate-700/60 rounded-xl px-2.5 py-1 text-slate-300 text-xs outline-none"
            >
              <option value="lastEdited">Sort: Last Edited</option>
              <option value="created">Sort: Date Created</option>
              <option value="title">Sort: Title (A-Z)</option>
            </select>
          </div>

          {/* Bulk Selection count */}
          {notes.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleSelectAll}
                className="text-[11px] text-slate-400 hover:text-white underline font-mono"
              >
                {selectedNoteIds.length === notes.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Floating Bulk Selection Bar (When items are checked) */}
      {selectedNoteIds.length > 0 && (
        <div className="bg-gradient-to-r from-indigo-900/90 to-slate-900 border-b border-indigo-500/40 px-6 py-2.5 flex items-center justify-between text-xs text-white z-20 shrink-0 shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="font-bold text-indigo-300 font-mono">
              {selectedNoteIds.length} note(s) selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isTrashView ? (
              <>
                <button
                  onClick={() => onBulkAction('pin', selectedNoteIds)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1 transition"
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>Pin</span>
                </button>
                <button
                  onClick={() => onBulkAction('favorite', selectedNoteIds)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1 transition text-amber-400"
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>Favorite</span>
                </button>
                <button
                  onClick={() => onBulkAction('archive', selectedNoteIds)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1 transition"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </button>
                <button
                  onClick={() => onBulkAction('trash', selectedNoteIds)}
                  className="px-2.5 py-1 bg-rose-600/20 text-rose-300 hover:bg-rose-600/30 rounded-lg flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Move to Trash</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onBulkAction('restore', selectedNoteIds)}
                  className="px-2.5 py-1 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30 rounded-lg flex items-center gap-1 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Permanently delete ${selectedNoteIds.length} notes? This cannot be undone.`)) {
                      onBulkAction('delete', selectedNoteIds);
                    }
                  }}
                  className="px-2.5 py-1 bg-rose-600 text-white hover:bg-rose-500 rounded-lg flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Permanently</span>
                </button>
              </>
            )}
            <button
              onClick={() => setSelectedNoteIds([])}
              className="text-slate-400 hover:text-white px-2 py-1"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* 3. Notes Grid / List Canvas */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {notes.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-8 h-8 text-amber-400" />}
            title={isTrashView ? 'Trash is empty' : 'No notes found'}
            description={
              isTrashView
                ? 'Deleted notes will appear here for recovery.'
                : 'Create your first note, handwritten sketch, or voice memo to get started.'
            }
            actionLabel={!isTrashView ? '+ Create New Note' : undefined}
            onAction={!isTrashView ? onCreateQuickNote : undefined}
            className="my-12"
          />
        ) : (
          <>
            {/* PINNED SECTION */}
            {pinnedNotes.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                  <Pin className="w-3.5 h-3.5 fill-current" />
                  <span>Pinned Notes ({pinnedNotes.length})</span>
                </div>

                <div
                  className={clsx(
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4'
                      : 'space-y-2'
                  )}
                >
                  {pinnedNotes.map((n) => renderNoteCard(n))}
                </div>
              </div>
            )}

            {/* REGULAR NOTES SECTION */}
            {regularNotes.length > 0 && (
              <div className="space-y-3">
                {pinnedNotes.length > 0 && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <span>Other Notes ({regularNotes.length})</span>
                  </div>
                )}

                <div
                  className={clsx(
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4'
                      : 'space-y-2'
                  )}
                >
                  {regularNotes.map((n) => renderNoteCard(n))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  // Helper renderer for each note card
  function renderNoteCard(n: NoteItemData) {
    const isSelected = selectedNoteIds.includes(n.id);
    const theme = COLOR_CARD_THEMES[n.color] || COLOR_CARD_THEMES.default;
    const snippet = getCleanSnippet(n);

    return (
      <div
        key={n.id}
        onClick={() => onOpenNote(n)}
        className={clsx(
          'group relative border rounded-2xl p-4 cursor-pointer transition-all duration-200 shadow-sm flex flex-col justify-between',
          theme.bg,
          theme.border,
          theme.hover,
          isSelected && 'ring-2 ring-indigo-500 border-indigo-500 shadow-indigo-500/20'
        )}
      >
        <div className="space-y-2">
          {/* Card Top: Checkbox, Folder Badge, Pin & Favorite */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-hidden">
              <input
                type="checkbox"
                checked={isSelected}
                onClick={(e) => toggleSelectNote(n.id, e)}
                onChange={() => {}}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 bg-slate-800 border-slate-700 cursor-pointer"
              />
              {n.folder && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700/60 text-slate-300 font-medium truncate flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: n.folder.color }} />
                  <span className="truncate">{n.folder.name}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {!isTrashView && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(n.id, n.isPinned);
                    }}
                    className={clsx(
                      'p-1 text-slate-400 hover:text-white rounded transition',
                      n.isPinned ? 'text-amber-400 opacity-100' : 'opacity-0 group-hover:opacity-100'
                    )}
                    title={n.isPinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className={clsx('w-3.5 h-3.5', n.isPinned && 'fill-current')} />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(n.id, n.isFavorite);
                    }}
                    className={clsx(
                      'p-1 text-slate-400 hover:text-amber-400 rounded transition',
                      n.isFavorite ? 'text-amber-400 opacity-100' : 'opacity-0 group-hover:opacity-100'
                    )}
                    title={n.isFavorite ? 'Remove Favorite' : 'Favorite'}
                  >
                    <Star className={clsx('w-3.5 h-3.5', n.isFavorite && 'fill-current')} />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Lock Status Pill */}
          {n.isLocked && (
            <div className="pt-0.5 flex items-center">
              {n.lockType === 'ENCRYPTED' ? (
                <span className="px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 text-[10px] font-semibold flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  <span>Zero-Knowledge Encrypted</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-semibold flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>Private (Cosmetic Lock)</span>
                </span>
              )}
            </div>
          )}

          {/* Title */}
          <h3 className="font-bold text-sm text-white line-clamp-2 leading-snug tracking-tight">
            {n.title}
          </h3>

          {/* Text Snippet */}
          {n.isLocked ? (
            <p className="text-xs text-slate-500 italic flex items-center gap-1.5 py-1">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Protected private content. Click to unlock.</span>
            </p>
          ) : (
            snippet && (
              <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                {snippet}
              </p>
            )
          )}

          {/* Media Badges (Drawings, Audio, Tasks, Attachments) - Hidden on locked notes */}
          {!n.isLocked && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {n.hasHandwriting && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-medium flex items-center gap-1">
                  <PenTool className="w-3 h-3" />
                  <span>Draw</span>
                </span>
              )}
              {n.hasAudio && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-medium flex items-center gap-1">
                  <Volume2 className="w-3 h-3" />
                  <span>Voice</span>
                </span>
              )}
              {n.content?.checklists && n.content.checklists.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-medium flex items-center gap-1">
                  <CheckSquare className="w-3 h-3" />
                  <span>
                    {n.content.checklists.filter((c) => c.completed).length}/{n.content.checklists.length}
                  </span>
                </span>
              )}
              {n.hasPdf && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] font-medium flex items-center gap-1">
                  <FileCode2 className="w-3 h-3" />
                  <span>PDF</span>
                </span>
              )}
            </div>
          )}

          {/* Tags Chips */}
          {n.tags && n.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-1">
              {n.tags.slice(0, 3).map((t) => (
                <span key={t} className="text-[10px] text-slate-500 font-mono">
                  #{t}
                </span>
              ))}
              {n.tags.length > 3 && (
                <span className="text-[10px] text-slate-600 font-mono">
                  +{n.tags.length - 3}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Card Footer: Timestamp and Quick Actions */}
        <div className="pt-3 mt-2 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>{formatEditedTime(n.lastEditedAt)}</span>

          <div className="flex items-center gap-1">
            {!isTrashView ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicateNote(n.id);
                }}
                className="p-1 text-slate-500 hover:text-white rounded transition"
                title="Duplicate Note"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRestoreNote(n.id);
                }}
                className="p-1 text-emerald-400 hover:text-emerald-300 rounded transition"
                title="Restore Note"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={(e) => {
                e.stopPropagation();
                if (isTrashView) {
                  if (confirm('Permanently delete this note? This cannot be undone.')) {
                    onPermanentDeleteNote(n.id);
                  }
                } else {
                  onDeleteNote(n.id);
                }
              }}
              className="p-1 text-slate-500 hover:text-rose-400 rounded transition"
              title={isTrashView ? 'Delete Permanently' : 'Move to Trash'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }
};
