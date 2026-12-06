'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  NoteItemData,
  NoteFolderData,
  NotesNavFilter,
  NoteTemplateId,
  NoteColor,
  NoteTemplateDefinition,
} from '@/types/notes';
import { NotesSidebar } from './NotesSidebar';
import { NotesGrid } from './NotesGrid';
import { NoteEditor } from './NoteEditor';
import { NoteTemplatesModal } from './NoteTemplatesModal';
import { NoteStickyBoard } from './NoteStickyBoard';
import { NoteImportModal } from './NoteImportModal';
import { NoteUnlockModal } from './NoteUnlockModal';
import { NoteSecureDeleteModal } from './NoteSecureDeleteModal';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';
import { FolderPlus, BookOpen, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NotesWorkspaceProps {
  initialPdfToAnnotate?: any | null;
  onClearInitialPdf?: () => void;
}

export const NotesWorkspace: React.FC<NotesWorkspaceProps> = ({
  initialPdfToAnnotate,
  onClearInitialPdf,
}) => {
  const [notes, setNotes] = useState<NoteItemData[]>([]);
  const [folders, setFolders] = useState<NoteFolderData[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [activeNote, setActiveNote] = useState<NoteItemData | null>(null);

  // Auto-import PDF from Files / Drive if triggered
  useEffect(() => {
    if (!initialPdfToAnnotate) return;

    const createOrOpenPdfNote = async () => {
      try {
        const res = await fetch('/api/notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Notes: ${initialPdfToAnnotate.name.replace(/\.pdf$/i, '')}`,
            type: 'PDF_ANNOTATION',
            content: {
              schemaVersion: 2,
              bodyHtml: `<p>Annotated PDF document linked from NexaVault Drive: <strong>${initialPdfToAnnotate.name}</strong></p>`,
              plainText: `Annotated PDF: ${initialPdfToAnnotate.name}`,
              drawings: [],
              shapes: [],
              audioRecordings: [],
              attachments: [],
              checklists: [],
              pdfDocument: {
                fileId: initialPdfToAnnotate.id,
                fileName: initialPdfToAnnotate.name,
                fileUrl: `/api/files/${initialPdfToAnnotate.id}/preview`,
                annotations: [],
                bookmarks: [],
                pageNotes: {},
                flashcards: [],
              },
            },
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setActiveNote(data.note);
          setNotes((prev) => [data.note, ...prev]);
          onClearInitialPdf?.();
        }
      } catch (err) {
        console.error('Error opening PDF in notes:', err);
      }
    };

    createOrOpenPdfNote();
  }, [initialPdfToAnnotate, onClearInitialPdf]);

  // Filters
  const [activeFilter, setActiveFilter] = useState<NotesNavFilter>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColor, setSelectedColor] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [sortBy, setSortBy] = useState('lastEdited');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#6366f1');
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [isNotebookType, setIsNotebookType] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [lockedNoteToUnlock, setLockedNoteToUnlock] = useState<NoteItemData | null>(null);
  const [shredNote, setShredNote] = useState<{ id: string; title: string } | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'note' | 'folder';
    id: string;
    title: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // 1. Fetch Folders
  const loadFolders = useCallback(async () => {
    try {
      const res = await fetch('/api/notes/folders');
      if (res.ok) {
        const data = await res.json();
        setFolders(data.allFolders || []);
      }
    } catch (err) {
      console.error('Failed to load note folders:', err);
    }
  }, []);

  // 2. Fetch Notes
  const loadNotes = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set('filter', activeFilter);
      if (activeFolderId) params.set('folderId', activeFolderId);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (selectedColor !== 'all') params.set('color', selectedColor);
      if (selectedType !== 'all') params.set('type', selectedType);
      params.set('sort', sortBy);

      const res = await fetch(`/api/notes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes || []);
        if (data.counts) setCounts(data.counts);
      }
    } catch (err) {
      console.error('Failed to load notes:', err);
    }
  }, [activeFilter, activeFolderId, searchQuery, selectedColor, selectedType, sortBy]);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  // Create Note Handlers
  const handleCreateNote = async (templateId: NoteTemplateId = 'blank', customColor: NoteColor = 'default') => {
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: templateId === 'meeting' ? 'Meeting Notes' : templateId === 'checklist' ? 'Task List' : 'Untitled Note',
          templateId,
          color: customColor,
          folderId: activeFolderId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setActiveNote(data.note);
        loadNotes();
        loadFolders();
      }
    } catch (err) {
      console.error('Failed to create note:', err);
    }
  };

  // Toggle Pin
  const handleTogglePin = async (noteId: string, current: boolean) => {
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPinned: !current }),
      });
      if (res.ok) {
        loadNotes();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Toggle Favorite
  const handleToggleFavorite = async (noteId: string, current: boolean) => {
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFavorite: !current }),
      });
      if (res.ok) {
        loadNotes();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Duplicate Note
  const handleDuplicateNote = async (noteId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/duplicate`, { method: 'POST' });
      if (res.ok) {
        loadNotes();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Move to Trash (Prompts Confirmation Modal)
  const handleDeleteNote = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    setDeleteTarget({
      type: 'note',
      id: noteId,
      title: target?.title || 'Untitled Note',
    });
  };

  // Delete Folder (Prompts Confirmation Modal)
  const handleDeleteFolder = (folderId: string) => {
    const target = folders.find((f) => f.id === folderId);
    setDeleteTarget({
      type: 'folder',
      id: folderId,
      title: target?.name || 'Folder',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'note') {
        const res = await fetch(`/api/notes/${deleteTarget.id}`, { method: 'DELETE' });
        if (res.ok) {
          if (activeNote?.id === deleteTarget.id) {
            setActiveNote(null);
          }
          loadNotes();
          loadFolders();
        }
      } else {
        const res = await fetch(`/api/notes/folders?folderId=${deleteTarget.id}`, { method: 'DELETE' });
        if (res.ok) {
          if (activeFolderId === deleteTarget.id) setActiveFolderId(null);
          loadFolders();
          loadNotes();
        }
      }
      setDeleteTarget(null);
    } catch (err) {
      console.error('Delete error:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  // Restore Note from Trash
  const handleRestoreNote = async (noteId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/restore`, { method: 'POST' });
      if (res.ok) {
        loadNotes();
        loadFolders();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Permanent Delete
  const handlePermanentDeleteNote = async (noteId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}`, { method: 'DELETE' });
      if (res.ok) {
        loadNotes();
        loadFolders();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Bulk Operations
  const handleBulkAction = async (action: string, noteIds: string[], extra?: any) => {
    try {
      const res = await fetch('/api/notes/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, noteIds, ...extra }),
      });
      if (res.ok) {
        loadNotes();
        loadFolders();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Create Folder / Notebook
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      const res = await fetch('/api/notes/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newFolderName.trim(),
          color: newFolderColor,
          parentId: newFolderParentId || null,
          isNotebook: isNotebookType,
        }),
      });
      if (res.ok) {
        setShowCreateFolderModal(false);
        setNewFolderName('');
        setNewFolderParentId(null);
        loadFolders();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleApplyTemplate = async (template: NoteTemplateDefinition) => {
    setShowTemplatesModal(false);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: template.name,
          templateId: template.id,
          color: template.content.themeColor || 'default',
          folderId: activeFolderId,
          content: template.content,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setActiveNote(data.note);
        loadNotes();
        loadFolders();
      }
    } catch (err) {
      console.error('Failed to apply template:', err);
    }
  };


  return (
    <div className="flex-1 flex h-full overflow-hidden">
      {/* 1. Left Notes Sidebar (Hidden when actively editing on small screens) */}
      <div className={activeNote ? 'hidden lg:block' : 'block'}>
        <NotesSidebar
          activeFilter={activeFilter}
          setActiveFilter={(f) => {
            setActiveFilter(f);
            setActiveNote(null);
          }}
          activeFolderId={activeFolderId}
          setActiveFolderId={(fId) => {
            setActiveFolderId(fId);
            setActiveNote(null);
          }}
          folders={folders}
          counts={counts}
          onCreateFolderModal={() => setShowCreateFolderModal(true)}
          onCreateNoteWithTemplate={(tpl) => handleCreateNote(tpl)}
          onOpenTemplatesModal={() => setShowTemplatesModal(true)}
          onOpenImportModal={() => setShowImportModal(true)}
          onDeleteFolder={handleDeleteFolder}
        />
        {/* 8. Generic Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'folder' ? 'Delete Notes Folder?' : 'Delete Note?'}
        itemName={deleteTarget?.title}
        itemType={deleteTarget?.type || 'note'}
        isDeleting={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>

      {/* 2. Main Workspace: Dashboard Grid, Sticky Corkboard, or Distraction-Free Editor */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {activeNote ? (
          <NoteEditor
            note={activeNote}
            folders={folders}
            onBack={() => setActiveNote(null)}
            onUpdateNote={(updated) => {
              setActiveNote(updated);
              setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
            }}
            onDeleteNote={handleDeleteNote}
          />
        ) : activeFilter === 'sticky' ? (
          <NoteStickyBoard onOpenConvertedNote={(n) => setActiveNote(n)} />
        ) : (
          <NotesGrid
            notes={notes}
            folders={folders}
            activeFilter={activeFilter}
            activeFolderId={activeFolderId}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedColor={selectedColor}
            setSelectedColor={setSelectedColor}
            selectedType={selectedType}
            setSelectedType={setSelectedType}
            sortBy={sortBy}
            setSortBy={setSortBy}
            viewMode={viewMode}
            setViewMode={setViewMode}
            onOpenNote={(n) => {
              if (n.isLocked) {
                setLockedNoteToUnlock(n);
              } else {
                setActiveNote(n);
              }
            }}
            onCreateQuickNote={() => handleCreateNote('blank')}
            onTogglePin={handleTogglePin}
            onToggleFavorite={handleToggleFavorite}
            onDuplicateNote={handleDuplicateNote}
            onDeleteNote={handleDeleteNote}
            onRestoreNote={handleRestoreNote}
            onPermanentDeleteNote={handlePermanentDeleteNote}
            onBulkAction={handleBulkAction}
          />
        )}
        {/* 8. Generic Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'folder' ? 'Delete Notes Folder?' : 'Delete Note?'}
        itemName={deleteTarget?.title}
        itemType={deleteTarget?.type || 'note'}
        isDeleting={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>

      {/* 3. Create Folder / Notebook Modal */}
      {/* 3. Create Folder Modal */}
      {showCreateFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-amber-400" />
                <span>Create Notebook or Folder</span>
              </h3>
              <button
                onClick={() => setShowCreateFolderModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Name</label>
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                  placeholder="e.g. Work Projects, Study Notes..."
                  className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Parent Folder (Optional for Nesting)</label>
                <select
                  value={newFolderParentId || ''}
                  onChange={(e) => setNewFolderParentId(e.target.value || null)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-amber-500"
                >
                  <option value="">None (Top-Level Folder)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Color Label</label>
                <div className="flex items-center gap-2">
                  {['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#06b6d4', '#64748b'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className="w-6 h-6 rounded-full border transition flex items-center justify-center"
                      style={{
                        backgroundColor: c,
                        borderColor: newFolderColor === c ? '#ffffff' : 'transparent',
                        transform: newFolderColor === c ? 'scale(1.15)' : 'scale(1)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="notebookCheckbox"
                  checked={isNotebookType}
                  onChange={(e) => setIsNotebookType(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-slate-800 border-slate-700 cursor-pointer"
                />
                <label htmlFor="notebookCheckbox" className="text-xs text-slate-300 cursor-pointer">
                  Treat as structured Notebook (e.g. multi-chapter collection)
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowCreateFolderModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCreateFolder}
                isLoading={isCreatingFolder}
                disabled={!newFolderName.trim()}
              >
                Create
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Note Templates Modal */}
      <NoteTemplatesModal
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        onApplyTemplate={handleApplyTemplate}
      />

      {/* 5. Note Import Modal */}
      <NoteImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        folders={folders}
        onImportSuccess={(importedNote) => {
          setNotes((prev) => [importedNote, ...prev]);
          setActiveNote(importedNote);
          loadNotes();
        }}
      />

      {/* 6. Unlock Protected Note Modal */}
      {lockedNoteToUnlock && (
        <NoteUnlockModal
          isOpen={!!lockedNoteToUnlock}
          onClose={() => setLockedNoteToUnlock(null)}
          note={lockedNoteToUnlock}
          onUnlocked={(unlockedNote) => {
            setLockedNoteToUnlock(null);
            setActiveNote(unlockedNote);
            setNotes((prev) => prev.map((n) => (n.id === unlockedNote.id ? unlockedNote : n)));
          }}
          onRequestSecureDelete={(noteId) => {
            const title = lockedNoteToUnlock.title;
            setLockedNoteToUnlock(null);
            setShredNote({ id: noteId, title });
          }}
        />
      )}

      {/* 7. Secure Shred Modal */}
      {shredNote && (
        <NoteSecureDeleteModal
          isOpen={!!shredNote}
          onClose={() => setShredNote(null)}
          noteId={shredNote.id}
          noteTitle={shredNote.title}
          onDeleted={(deletedId) => {
            setShredNote(null);
            setNotes((prev) => prev.filter((n) => n.id !== deletedId));
            if (activeNote?.id === deletedId) setActiveNote(null);
          }}
        />
      )}
      {/* 8. Generic Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'folder' ? 'Delete Notes Folder?' : 'Delete Note?'}
        itemName={deleteTarget?.title}
        itemType={deleteTarget?.type || 'note'}
        isDeleting={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
