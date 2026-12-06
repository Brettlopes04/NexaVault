'use client';

import React, { useState } from 'react';
import { NotesNavFilter, NoteFolderData, NoteTemplateId } from '@/types/notes';
import {
  FileText,
  Clock,
  Pin,
  Star,
  PenTool,
  Volume2,
  FileCode2,
  Folder,
  FolderPlus,
  BookOpen,
  Archive,
  Trash2,
  Plus,
  Sparkles,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Edit2,
  Bell,
  Grid,
  Upload,
  Share2,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NotesSidebarProps {
  activeFilter: NotesNavFilter;
  setActiveFilter: (f: NotesNavFilter) => void;
  activeFolderId: string | null;
  setActiveFolderId: (folderId: string | null) => void;
  folders: NoteFolderData[];
  counts: Record<string, number>;
  onCreateFolderModal: () => void;
  onCreateNoteWithTemplate: (templateId: NoteTemplateId) => void;
  onOpenTemplatesModal?: () => void;
  onOpenImportModal?: () => void;
  onDeleteFolder: (folderId: string) => void;
}

export const NotesSidebar: React.FC<NotesSidebarProps> = ({
  activeFilter,
  setActiveFilter,
  activeFolderId,
  setActiveFolderId,
  folders,
  counts,
  onCreateFolderModal,
  onCreateNoteWithTemplate,
  onOpenTemplatesModal,
  onOpenImportModal,
  onDeleteFolder,
}) => {
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const mainNavItems = [
    { id: 'all' as NotesNavFilter, label: 'All Notes', icon: FileText, count: counts.all || 0 },
    { id: 'recent' as NotesNavFilter, label: 'Recent', icon: Clock },
    { id: 'pinned' as NotesNavFilter, label: 'Pinned Notes', icon: Pin, count: counts.pinned || 0 },
    { id: 'favorites' as NotesNavFilter, label: 'Favorites', icon: Star, count: counts.favorites || 0 },
    { id: 'shared' as NotesNavFilter, label: 'Shared with Me', icon: Share2, count: counts.shared || 0 },
    { id: 'sticky' as NotesNavFilter, label: 'Sticky Notes Board', icon: Sparkles },
    { id: 'reminders' as NotesNavFilter, label: 'Reminders & Alarms', icon: Bell, count: counts.reminders || 0 },
  ];

  const typeNavItems = [
    { id: 'handwriting' as NotesNavFilter, label: 'Handwriting', icon: PenTool, count: counts.handwriting || 0 },
    { id: 'audio' as NotesNavFilter, label: 'Voice Notes', icon: Volume2, count: counts.audio || 0 },
    { id: 'pdf' as NotesNavFilter, label: 'PDF Markup', icon: FileCode2, count: counts.pdf || 0 },
  ];

  const templates: Array<{ id: NoteTemplateId; label: string; desc: string }> = [
    { id: 'blank', label: 'Blank Note', desc: 'Clean canvas' },
    { id: 'lined', label: 'Lined Notebook', desc: 'College ruled paper' },
    { id: 'grid', label: 'Grid Paper', desc: 'Graph / sketch paper' },
    { id: 'meeting', label: 'Meeting Minutes', desc: 'Agenda & action items' },
    { id: 'checklist', label: 'Task Checklist', desc: 'Priorities & checkboxes' },
    { id: 'cornell', label: 'Cornell Notes', desc: 'Cues, notes & summary' },
  ];

  return (
    <aside className="w-64 bg-slate-900/95 border-r border-slate-800 flex flex-col h-full shrink-0 select-none text-slate-300">
      {/* 1. Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/20">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-white font-mono tracking-wide">NOTES</h2>
            <p className="text-[10px] text-amber-400 font-medium">Samsung-Inspired</p>
          </div>
        </div>
        <span className="text-xs font-mono font-semibold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700/60">
          {counts.all || 0}
        </span>
      </div>

      {/* 2. Scrollable Navigation List */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {/* Import Document Action */}
        {onOpenImportModal && (
          <button
            type="button"
            onClick={onOpenImportModal}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-xs font-semibold text-indigo-300 border border-indigo-500/30 hover:border-indigo-500/50 transition mb-2 shadow-sm active:scale-95"
            title="Import Markdown, Word, PDF, HTML, or TXT into Notes"
          >
            <Upload className="w-3.5 h-3.5 text-indigo-400" />
            <span>Import Document</span>
          </button>
        )}

        {/* Main Filters */}
        <div className="space-y-1">
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeFilter === item.id && activeFolderId === null;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveFilter(item.id);
                  setActiveFolderId(null);
                }}
                className={clsx(
                  'w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium transition-all duration-150',
                  isActive
                    ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30 shadow-inner'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon className={clsx('w-4 h-4', isActive ? 'text-amber-400' : 'text-slate-400')} />
                  <span>{item.label}</span>
                </div>
                {item.count !== undefined && item.count > 0 && (
                  <span className="text-[10px] font-mono text-slate-400">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Content Types (Handwriting, Audio, PDF) */}
        <div className="space-y-1 pt-2 border-t border-slate-800/60">
          <div className="px-3 text-[10px] font-bold text-slate-400 tracking-wider uppercase">
            Content Types
          </div>
          {typeNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeFilter === item.id && activeFolderId === null;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveFilter(item.id);
                  setActiveFolderId(null);
                }}
                className={clsx(
                  'w-full flex items-center justify-between px-3 py-1.5 rounded-xl font-medium transition-all duration-150',
                  isActive
                    ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30 shadow-inner'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon className={clsx('w-4 h-4', isActive ? 'text-amber-400' : 'text-slate-400')} />
                  <span>{item.label}</span>
                </div>
                {item.count !== undefined && item.count > 0 && (
                  <span className="text-[10px] font-mono text-slate-400">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Folders & Notebooks */}
        <div className="space-y-1 pt-2 border-t border-slate-800/60">
          <div className="flex items-center justify-between px-3">
            <button
              onClick={() => setFoldersOpen(!foldersOpen)}
              className="text-[10px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1 hover:text-slate-200"
            >
              {foldersOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>Notebooks &amp; Folders</span>
            </button>
            <button
              onClick={onCreateFolderModal}
              className="p-1 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800"
              title="Create Notebook or Folder"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {foldersOpen && (
            <div className="space-y-1 pl-1">
              {folders.map((f) => {
                const isSelected = activeFolderId === f.id;
                const isSubfolder = Boolean(f.parentId);
                return (
                  <div
                    key={f.id}
                    onClick={() => {
                      setActiveFolderId(f.id);
                      setActiveFilter('all');
                    }}
                    className={clsx(
                      'group flex items-center justify-between px-3 py-1.5 rounded-xl font-medium cursor-pointer transition-all duration-150',
                      isSubfolder && 'ml-3 pl-2.5 border-l-2 border-slate-700/60 text-xs',
                      isSelected
                        ? 'bg-indigo-600/20 text-indigo-300 font-semibold border border-indigo-500/30 shadow-inner'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                    )}
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                      <span className="truncate">{f.name}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {f.notesCount !== undefined && f.notesCount > 0 && (
                        <span className="text-[10px] font-mono text-slate-400 group-hover:hidden">
                          {f.notesCount}
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`Delete folder "${f.name}"? Contained notes will become uncategorized.`)) {
                            onDeleteFolder(f.id);
                          }
                        }}
                        className="hidden group-hover:block p-1 text-slate-500 hover:text-rose-400 rounded transition"
                        title="Delete Folder"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {folders.length === 0 && (
                <p className="text-[11px] text-slate-500 italic px-3 py-1">No custom folders yet.</p>
              )}
            </div>
          )}
        </div>

        {/* Templates Picker */}
        <div className="space-y-1 pt-2 border-t border-slate-800/60">
          <button
            onClick={() => setTemplatesOpen(!templatesOpen)}
            className="w-full text-[10px] font-bold text-slate-400 tracking-wider uppercase flex items-center justify-between px-3 hover:text-slate-200"
          >
            <span className="flex items-center gap-1">
              {templatesOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>Note Templates</span>
            </span>
            <Sparkles className="w-3 h-3 text-amber-400" />
          </button>

          {templatesOpen && (
            <div className="space-y-1 pl-1">
              {onOpenTemplatesModal && (
                <button
                  type="button"
                  onClick={onOpenTemplatesModal}
                  className="w-full text-left px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-950/40 to-purple-950/40 border border-indigo-500/30 text-indigo-300 hover:text-white transition flex items-center justify-between mb-1 text-xs font-semibold"
                >
                  <span>Browse 15+ Templates</span>
                  <span>&rarr;</span>
                </button>
              )}
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => onCreateNoteWithTemplate(tpl.id)}
                  className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition"
                >
                  <p className="text-xs font-medium text-slate-300">{tpl.label}</p>
                  <p className="text-[10px] text-slate-500">{tpl.desc}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Archive & Trash */}
        <div className="space-y-1 pt-2 border-t border-slate-800/60">
          <button
            onClick={() => {
              setActiveFilter('archive');
              setActiveFolderId(null);
            }}
            className={clsx(
              'w-full flex items-center justify-between px-3 py-1.5 rounded-xl font-medium transition-all duration-150',
              activeFilter === 'archive'
                ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            )}
          >
            <div className="flex items-center gap-3">
              <Archive className="w-4 h-4 text-violet-400" />
              <span>Archive</span>
            </div>
            {counts.archive !== undefined && counts.archive > 0 && (
              <span className="text-[10px] font-mono text-slate-400">{counts.archive}</span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveFilter('trash');
              setActiveFolderId(null);
            }}
            className={clsx(
              'w-full flex items-center justify-between px-3 py-1.5 rounded-xl font-medium transition-all duration-150',
              activeFilter === 'trash'
                ? 'bg-rose-500/20 text-rose-300 font-semibold border border-rose-500/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            )}
          >
            <div className="flex items-center gap-3">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>Trash</span>
            </div>
            {counts.trash !== undefined && counts.trash > 0 && (
              <span className="text-[10px] font-mono text-slate-400">{counts.trash}</span>
            )}
          </button>
        </div>
      </nav>
    </aside>
  );
};
