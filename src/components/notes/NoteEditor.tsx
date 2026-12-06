'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { sanitizeRichHtml } from '@/lib/security/htmlSanitizer';
import {
  NoteItemData,
  UniversalNoteSchema,
  NoteColor,
  NoteFolderData,
  NoteDrawingStroke,
  NoteVectorShape,
  NoteAudioRecording,
  NoteChecklistItem,
  NoteAttachment,
  NotePageStyle,
} from '@/types/notes';
import {
  ArrowLeft,
  Star,
  Pin,
  Trash2,
  Archive,
  Copy,
  History,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Bell,
  Sliders,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Folder,
  Tag,
  PenTool,
  Volume2,
  CheckSquare,
  Paperclip,
  FileText,
  Palette,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Highlighter,
  Quote,
  Code,
  Link,
  Table,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Indent,
  Outdent,
  Minus,
  Search,
  Replace,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  X,
  UploadCloud,
  FileUp,
  Sparkles,
  Download,
  Share2,
  MessageSquare,
} from 'lucide-react';
import { clsx } from 'clsx';
import { NoteCanvas } from './NoteCanvas';
import { NoteAudioRecorder } from './NoteAudioRecorder';
import { NoteAudioStudio } from './NoteAudioStudio';
import { NoteVersionModal } from './NoteVersionModal';
import { NotePdfStudio } from './NotePdfStudio';
import { PdfSelectModal } from './PdfSelectModal';
import { NoteAiAssistModal } from './NoteAiAssistModal';
import { NotePageStyleModal } from './NotePageStyleModal';
import { NoteRemindersModal } from './NoteRemindersModal';
import { NoteConflictModal } from './NoteConflictModal';
import { NoteExportModal } from './NoteExportModal';
import { NoteShareModal } from './NoteShareModal';
import { NoteCommentsModal } from './NoteCommentsModal';
import { NoteLockModal } from './NoteLockModal';
import { NoteSecureDeleteModal } from './NoteSecureDeleteModal';
import { Lock, Shield } from 'lucide-react';
import { OfflineDB } from '@/lib/offline/offlineDb';
import { NoteAiAction } from '@/lib/services/ai/noteAiService';
import { Button } from '@/components/ui/Button';

interface NoteEditorProps {
  note: NoteItemData;
  folders: NoteFolderData[];
  onBack: () => void;
  onUpdateNote: (updatedNote: NoteItemData) => void;
  onDeleteNote: (noteId: string) => void;
}

const COLOR_CONFIG: Record<NoteColor, { label: string; bg: string; border: string; text: string }> = {
  default: { label: 'Slate', bg: 'bg-slate-900', border: 'border-slate-800', text: 'text-slate-200' },
  amber: { label: 'Amber', bg: 'bg-amber-950/30', border: 'border-amber-700/40', text: 'text-amber-200' },
  emerald: { label: 'Emerald', bg: 'bg-emerald-950/30', border: 'border-emerald-700/40', text: 'text-emerald-200' },
  blue: { label: 'Blue', bg: 'bg-blue-950/30', border: 'border-blue-700/40', text: 'text-blue-200' },
  purple: { label: 'Purple', bg: 'bg-purple-950/30', border: 'border-purple-700/40', text: 'text-purple-200' },
  rose: { label: 'Rose', bg: 'bg-rose-950/30', border: 'border-rose-700/40', text: 'text-rose-200' },
  slate: { label: 'Charcoal', bg: 'bg-slate-950', border: 'border-slate-700', text: 'text-slate-300' },
};

export const NoteEditor: React.FC<NoteEditorProps> = ({
  note: initialNote,
  folders,
  onBack,
  onUpdateNote,
  onDeleteNote,
}) => {
  const [note, setNote] = useState<NoteItemData>(initialNote);
  const [title, setTitle] = useState(initialNote.title);
  const [bodyHtml, setBodyHtml] = useState(initialNote.content?.bodyHtml || '');
  const [color, setColor] = useState<NoteColor>(initialNote.color || 'default');
  const [folderId, setFolderId] = useState<string | null>(initialNote.folderId || null);
  const [isPinned, setIsPinned] = useState(initialNote.isPinned);
  const [isFavorite, setIsFavorite] = useState(initialNote.isFavorite);
  const [isArchived, setIsArchived] = useState(initialNote.isArchived);
  const [tags, setTags] = useState<string[]>(initialNote.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [paperStyle, setPaperStyle] = useState<'blank' | 'lined' | 'grid'>('blank');
  const [pageStyle, setPageStyle] = useState<NotePageStyle>(
    initialNote.content?.style || { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' }
  );
  const [showPageStyleModal, setShowPageStyleModal] = useState(false);
  const [showRemindersModal, setShowRemindersModal] = useState(false);
  const [hideCompletedChecklists, setHideCompletedChecklists] = useState(false);

  // Multi-modal content
  const [drawings, setDrawings] = useState<NoteDrawingStroke[]>(initialNote.content?.drawings || []);
  const [shapes, setShapes] = useState<NoteVectorShape[]>(initialNote.content?.shapes || []);
  const [audioRecordings, setAudioRecordings] = useState<NoteAudioRecording[]>(initialNote.content?.audioRecordings || []);
  const [checklists, setChecklists] = useState<NoteChecklistItem[]>(initialNote.content?.checklists || []);
  const [attachments, setAttachments] = useState<NoteAttachment[]>(initialNote.content?.attachments || []);
  const [pdfDocument, setPdfDocument] = useState<any>(initialNote.content?.pdfDocument);
  const [showPdfSelectModal, setShowPdfSelectModal] = useState(false);

  // UI Modes & Toggles
  const [activeTab, setActiveTab] = useState<'editor' | 'draw' | 'audio' | 'checklists' | 'attachments' | 'pdf'>('editor');
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [commentCount, setCommentCount] = useState(0);

  // Private Note Lock & Protection state
  const [showLockModal, setShowLockModal] = useState(false);
  const [showSecureDeleteModal, setShowSecureDeleteModal] = useState(false);
  const [isLockedState, setIsLockedState] = useState(initialNote.isLocked);

  const handleRelockNow = useCallback(async () => {
    try {
      await fetch(`/api/notes/${note.id}/relock`, { method: 'POST' });
    } catch {}
    setIsLockedState(true);
    onBack();
  }, [note.id, onBack]);

  // Inactivity auto-relock timer (15 minutes of inactivity)
  useEffect(() => {
    if (!note.isLocked && !isLockedState) return;

    let timer: NodeJS.Timeout;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        handleRelockNow();
      }, 15 * 60 * 1000);
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    resetTimer();

    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [note.id, note.isLocked, isLockedState, handleRelockNow]);

  // Find & Replace state
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  // AI Note Assist state
  const [showAiAssistModal, setShowAiAssistModal] = useState(false);
  const [aiSelectedText, setAiSelectedText] = useState('');

  const handleOpenAiAssist = () => {
    const selection = window.getSelection();
    const selStr = selection ? selection.toString().trim() : '';
    const fullNoteText = contentEditableRef.current?.innerText?.trim() || title;
    setAiSelectedText(selStr || fullNoteText);
    setShowAiAssistModal(true);
  };

  const handleApplyAiTransformation = (replacementText: string, action: NoteAiAction) => {
    if (action === 'suggest_title') {
      const titles = replacementText.split('\n').map((l) => l.replace(/^[-*•\d.]+\s*["']?|["']$/g, '').trim()).filter(Boolean);
      if (titles.length > 0) {
        setTitle(titles[0]);
      }
    } else if (action === 'convert_to_checklist' || action === 'extract_action_items') {
      const lines = replacementText.split('\n').map((l) => l.replace(/^[-*•\d.]+\s*(\[\s*\]\s*)?/, '').trim()).filter(Boolean);
      const newItems = lines.map((text) => ({
        id: `chk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        text,
        completed: false,
      }));
      setChecklists((prev) => [...prev, ...newItems]);
      executeCommand('insertHTML', `<div class="ai-generated my-2 p-3 bg-indigo-950/20 border border-indigo-500/30 rounded-2xl">${replacementText.replace(/\n/g, '<br/>')}</div><p></p>`);
    } else {
      executeCommand('insertHTML', `<div class="ai-generated my-2 p-3 bg-indigo-950/20 border border-indigo-500/30 rounded-2xl">${replacementText.replace(/\n/g, '<br/>')}</div><p></p>`);
    }
    markDirtyAndDebounceSave();
  };

  // Link & Table dialogs
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [showTableModal, setShowTableModal] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  // Inline Image Upload
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  // Word & Character count metrics
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  // Autosave State
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error' | 'conflict'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [serverConflictNote, setServerConflictNote] = useState<any | null>(null);
  const [localConflictPayload, setLocalConflictPayload] = useState<any | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const contentEditableRef = useRef<HTMLDivElement | null>(null);

  // Update counts
  const updateCounts = useCallback((text: string) => {
    const clean = text.replace(/<[^>]*>?/gm, ' ').trim();
    setCharCount(clean.length);
    const words = clean.split(/\s+/).filter(Boolean);
    setWordCount(words.length);
  }, []);

  useEffect(() => {
    updateCounts(bodyHtml);
  }, [bodyHtml, updateCounts]);

  // Synchronize when note prop updates
  useEffect(() => {
    setNote(initialNote);
    setTitle(initialNote.title);
    setBodyHtml(initialNote.content?.bodyHtml || '');
    setColor(initialNote.color || 'default');
    setFolderId(initialNote.folderId || null);
    setIsPinned(initialNote.isPinned);
    setIsFavorite(initialNote.isFavorite);
    setIsArchived(initialNote.isArchived);
    setTags(initialNote.tags || []);
    setDrawings(initialNote.content?.drawings || []);
    setShapes(initialNote.content?.shapes || []);
    setAudioRecordings(initialNote.content?.audioRecordings || []);
    setChecklists(initialNote.content?.checklists || []);
    setAttachments(initialNote.content?.attachments || []);
    setPdfDocument(initialNote.content?.pdfDocument);
    setPageStyle(initialNote.content?.style || { paperBackground: 'plain', margins: 'normal', fontSize: 'base', lineSpacing: 'normal' });
  }, [initialNote]);

  // SessionStorage draft recovery backup
  useEffect(() => {
    const draftKey = `nexavault_note_draft_${note.id}`;
    const draftData = {
      title,
      bodyHtml,
      drawings,
      shapes,
      audioRecordings,
      checklists,
      pdfDocument,
      color,
      folderId,
      style: pageStyle,
      updatedAt: Date.now(),
    };
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draftData));
    } catch {}
  }, [note.id, title, bodyHtml, drawings, shapes, audioRecordings, checklists, pdfDocument, color, folderId, pageStyle]);

  // Autosave execution
  const performSave = useCallback(async () => {
    setSaveStatus('saving');
    const plainText = contentEditableRef.current?.innerText || '';

    const updatedContent: UniversalNoteSchema = {
      schemaVersion: 2,
      bodyHtml,
      plainText,
      themeColor: color,
      style: pageStyle,
      drawings,
      shapes,
      audioRecordings,
      attachments,
      checklists,
      pdfDocument,
      wordCount,
      charCount,
    };

    try {
      const res = await fetch(`/api/notes/${note.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: note.version,
          title,
          folderId,
          color,
          content: updatedContent,
          tags,
          isPinned,
          isFavorite,
          isArchived,
        }),
      });

      if (res.status === 409) {
        setSaveStatus('conflict');
        const errData = await res.json().catch(() => ({}));
        let serverNoteData = null;
        try {
          const fetchRes = await fetch(`/api/notes/${note.id}`);
          if (fetchRes.ok) {
            const data = await fetchRes.json();
            serverNoteData = data.note;
          }
        } catch {}

        setServerConflictNote(serverNoteData || {
          id: note.id,
          version: errData.currentVersion || (note.version + 1),
          title: note.title,
          content: updatedContent,
          lastEditedAt: errData.serverUpdatedAt,
        });
        setLocalConflictPayload({
          id: note.id,
          version: note.version,
          title,
          content: updatedContent,
          plainText: updatedContent.plainText,
          tags,
          color,
        });
        setShowConflictModal(true);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setNote(data.note);
        onUpdateNote(data.note);
        setSaveStatus('saved');
        setLastSavedTime(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      } else {
        setSaveStatus('error');
      }
    } catch (err) {
      console.error('Autosave network error, saving to offline cache:', err);
      try {
        if (typeof window !== 'undefined') {
          const offlineNote = {
            ...note,
            title,
            content: updatedContent,
            plainText: updatedContent.plainText,
            tags,
            color,
            lastEditedAt: new Date().toISOString(),
          };
          await OfflineDB.saveCachedNote(offlineNote);
          setLastSavedTime('(Offline Cached)');
          setSaveStatus('saved');
          return;
        }
      } catch {}
      setSaveStatus('error');
    }
  }, [note.id, note.version, title, folderId, color, pageStyle, bodyHtml, drawings, shapes, audioRecordings, attachments, checklists, pdfDocument, tags, isPinned, isFavorite, isArchived, wordCount, charCount, onUpdateNote]);

  const markDirtyAndDebounceSave = () => {
    setSaveStatus('unsaved');
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      performSave();
    }, 450);
  };

  // Rich-text formatting command
  const executeCommand = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    if (contentEditableRef.current) {
      const newHtml = contentEditableRef.current.innerHTML;
      setBodyHtml(newHtml);
      updateCounts(newHtml);
      markDirtyAndDebounceSave();
    }
  };

  // Keyboard Shortcuts handler
  const handleEditorKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      if (e.key === 'b') {
        e.preventDefault();
        executeCommand('bold');
      } else if (e.key === 'i') {
        e.preventDefault();
        executeCommand('italic');
      } else if (e.key === 'u') {
        e.preventDefault();
        executeCommand('underline');
      } else if (e.key === 'k') {
        e.preventDefault();
        setShowLinkModal(true);
      } else if (e.key === 'f') {
        e.preventDefault();
        setShowFindReplace(true);
      }
    }
  };

  // Insert Custom Link
  const handleInsertLink = () => {
    if (!linkUrl.trim()) return;
    const url = linkUrl.startsWith('http') ? linkUrl : `https://${linkUrl}`;
    if (linkText.trim()) {
      executeCommand('insertHTML', `<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-indigo-400 underline font-medium hover:text-indigo-300">${linkText}</a>`);
    } else {
      executeCommand('createLink', url);
    }
    setShowLinkModal(false);
    setLinkUrl('');
    setLinkText('');
  };

  // Insert Table
  const handleInsertTable = () => {
    let tableHtml = `<table style="width:100%; border-collapse:collapse; margin:16px 0; border:1px solid #475569;"><thead><tr style="background:#1e293b;">`;
    for (let c = 0; c < tableCols; c++) {
      tableHtml += `<th style="border:1px solid #475569; padding:8px 12px; text-align:left; font-size:12px; color:#cbd5e1;">Header ${c + 1}</th>`;
    }
    tableHtml += `</tr></thead><tbody>`;
    for (let r = 0; r < tableRows; r++) {
      tableHtml += `<tr style="${r % 2 === 0 ? 'background:#0f172a;' : 'background:#1e293b;'}">`;
      for (let c = 0; c < tableCols; c++) {
        tableHtml += `<td style="border:1px solid #475569; padding:8px 12px; font-size:12px; color:#e2e8f0;">Data ${r + 1},${c + 1}</td>`;
      }
      tableHtml += `</tr>`;
    }
    tableHtml += `</tbody></table><p></p>`;
    executeCommand('insertHTML', tableHtml);
    setShowTableModal(false);
  };

  // Inline Image File Picker
  const handleInlineImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const imgHtml = `<p><img src="${dataUrl}" alt="${file.name}" style="max-width:100%; height:auto; border-radius:12px; margin:12px 0; border:1px solid #334155;" /></p><p></p>`;
      executeCommand('insertHTML', imgHtml);
    };
    reader.readAsDataURL(file);
  };

  // Drag and Drop files onto editor
  const handleEditorDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        handleInlineImageUpload(file);
      } else {
        // Add to attachments
        const newAtt: NoteAttachment = {
          id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          url: '',
        };
        setAttachments((prev) => [...prev, newAtt]);
        markDirtyAndDebounceSave();
      }
    }
  };

  // Find & Replace Engine
  const handleFindReplace = (replaceAll: boolean = false) => {
    if (!findText.trim() || !contentEditableRef.current) return;
    const currentHtml = contentEditableRef.current.innerHTML;

    if (replaceAll) {
      const regex = new RegExp(findText, 'gi');
      const updated = currentHtml.replace(regex, replaceText);
      contentEditableRef.current.innerHTML = updated;
      setBodyHtml(updated);
      updateCounts(updated);
      markDirtyAndDebounceSave();
    } else {
      const regex = new RegExp(findText, 'i');
      const updated = currentHtml.replace(regex, replaceText);
      contentEditableRef.current.innerHTML = updated;
      setBodyHtml(updated);
      updateCounts(updated);
      markDirtyAndDebounceSave();
    }
  };

  // Checklists item management
  const handleToggleChecklist = (id: string) => {
    const updated = checklists.map((chk) => (chk.id === id ? { ...chk, completed: !chk.completed } : chk));
    setChecklists(updated);
    markDirtyAndDebounceSave();
  };

  const handleAddChecklistItem = () => {
    const newItem: NoteChecklistItem = {
      id: `chk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      text: '',
      completed: false,
    };
    setChecklists([...checklists, newItem]);
    markDirtyAndDebounceSave();
  };

  const handleUpdateChecklistItemText = (id: string, text: string) => {
    const updated = checklists.map((chk) => (chk.id === id ? { ...chk, text } : chk));
    setChecklists(updated);
    markDirtyAndDebounceSave();
  };

  const handleDeleteChecklistItem = (id: string) => {
    const updated = checklists.filter((chk) => chk.id !== id);
    setChecklists(updated);
    markDirtyAndDebounceSave();
  };

  const handleMoveChecklistItem = (id: string, direction: 'up' | 'down') => {
    const idx = checklists.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= checklists.length) return;
    const copy = [...checklists];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setChecklists(copy);
    markDirtyAndDebounceSave();
  };

  const handleIndentChecklistItem = (id: string, delta: 1 | -1) => {
    const updated = checklists.map((chk) => {
      if (chk.id !== id) return chk;
      const currentIndent = chk.indent || 0;
      const newIndent = Math.max(0, Math.min(2, currentIndent + delta));
      return { ...chk, indent: newIndent };
    });
    setChecklists(updated);
    markDirtyAndDebounceSave();
  };

  const handleInsertChecklistTemplate = (type: string) => {
    let newTasks: Array<{ text: string; indent?: number }> = [];
    if (type === 'release_qa') {
      newTasks = [
        { text: 'Run automated end-to-end regression tests', indent: 0 },
        { text: 'Verify cross-browser responsive design', indent: 1 },
        { text: 'Validate zero-knowledge crypto invariants', indent: 1 },
        { text: 'Audit storage quota and database locks', indent: 0 },
        { text: 'Tag production git release and deploy', indent: 0 },
      ];
    } else if (type === 'meeting_prep') {
      newTasks = [
        { text: 'Review previous meeting action items', indent: 0 },
        { text: 'Finalize presentation deck and agenda', indent: 0 },
        { text: 'Send calendar invite with meeting link', indent: 1 },
        { text: 'Assign dedicated minute taker', indent: 0 },
      ];
    } else {
      newTasks = [
        { text: 'Review daily top milestones', indent: 0 },
        { text: 'Complete deep work sprint', indent: 0 },
        { text: 'Clear inbox and triage pending reviews', indent: 1 },
        { text: 'Daily retrospective and tomorrow plan', indent: 0 },
      ];
    }

    const items: NoteChecklistItem[] = newTasks.map((t, idx) => ({
      id: `chk_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      text: t.text,
      completed: false,
      indent: t.indent || 0,
      order: checklists.length + idx,
    }));

    setChecklists((prev) => [...prev, ...items]);
    markDirtyAndDebounceSave();
  };

  const handleChecklistKeyDown = (e: React.KeyboardEvent, chkId: string, currentText: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const currentIdx = checklists.findIndex((c) => c.id === chkId);
      const newItem: NoteChecklistItem = {
        id: `chk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        text: '',
        completed: false,
        indent: checklists[currentIdx]?.indent || 0,
      };
      const copy = [...checklists];
      copy.splice(currentIdx + 1, 0, newItem);
      setChecklists(copy);
      markDirtyAndDebounceSave();
      setTimeout(() => {
        const nextInput = document.getElementById(`chk_input_${newItem.id}`);
        nextInput?.focus();
      }, 50);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      handleIndentChecklistItem(chkId, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Backspace' && !currentText.trim() && checklists.length > 1) {
      e.preventDefault();
      handleDeleteChecklistItem(chkId);
    }
  };

  // Tags management
  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      const clean = tagInput.trim().replace(/^#/, '');
      if (!tags.includes(clean)) {
        const updated = [...tags, clean];
        setTags(updated);
        setTagInput('');
        markDirtyAndDebounceSave();
      }
    }
  };

  const handleRemoveTag = (t: string) => {
    const updated = tags.filter((item) => item !== t);
    setTags(updated);
    markDirtyAndDebounceSave();
  };

  return (
    <div className={clsx('flex-1 flex flex-col h-full overflow-hidden transition-colors duration-200', COLOR_CONFIG[color].bg)}>
      {/* 1. Top Navbar */}
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            title="Back to all notes"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Folder Selector */}
          <div className="relative">
            <button
              onClick={() => setShowFolderMenu(!showFolderMenu)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-xs text-slate-300 font-medium flex items-center gap-1.5 border border-slate-700/60 transition"
            >
              <Folder className="w-3.5 h-3.5 text-indigo-400" />
              <span>{folders.find((f) => f.id === folderId)?.name || 'Uncategorized'}</span>
            </button>

            {showFolderMenu && (
              <div className="absolute top-10 left-0 w-48 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-1 z-30 space-y-1">
                <button
                  onClick={() => {
                    setFolderId(null);
                    setShowFolderMenu(false);
                    markDirtyAndDebounceSave();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700 transition"
                >
                  Uncategorized
                </button>
                {folders.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setFolderId(f.id);
                      setShowFolderMenu(false);
                      markDirtyAndDebounceSave();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-700 flex items-center gap-2 transition"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: f.color }} />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Autosave Status */}
          <div className="flex items-center gap-1.5 text-xs font-mono pl-2">
            {saveStatus === 'saved' && (
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Saved {lastSavedTime ? `at ${lastSavedTime}` : ''}</span>
              </span>
            )}
            {saveStatus === 'saving' && (
              <span className="text-indigo-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </span>
            )}
            {saveStatus === 'unsaved' && (
              <span className="text-amber-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span>Unsaved changes</span>
              </span>
            )}
            {saveStatus === 'conflict' && (
              <button
                type="button"
                onClick={() => setShowConflictModal(true)}
                className="text-rose-400 flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-0.5 rounded-full border border-rose-500/30 transition cursor-pointer"
                title="Conflict detected. Click to reconcile versions."
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Conflict detected (Reconcile)</span>
              </button>
            )}
            {saveStatus === 'error' && (
              <button onClick={performSave} className="text-rose-400 underline hover:text-rose-300">
                Failed to save. Click to retry.
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowVersionModal(true)}
              className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800/80 hover:bg-slate-700/80 text-indigo-400 border border-slate-700/80 transition flex items-center gap-1"
              title="Click to view Version History & Revisions"
            >
              <History className="w-3 h-3 text-indigo-400" />
              <span>v{note.version}</span>
            </button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {/* AI Note Assist */}
          <button
            type="button"
            onClick={handleOpenAiAssist}
            className="px-2.5 py-1.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-500 hover:to-pink-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition active:scale-95"
            title="AI Note Assist (Writing & Transformation)"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span className="hidden sm:inline">AI Assist</span>
          </button>

          {/* Find & Replace Toggle */}
          <button
            onClick={() => setShowFindReplace(!showFindReplace)}
            className={clsx(
              'p-2 rounded-xl transition',
              showFindReplace ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            )}
            title="Find and Replace (Ctrl+F)"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Color Picker */}
          <div className="relative">
            <button
              onClick={() => setShowColorMenu(!showColorMenu)}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
              title="Change note color"
            >
              <Palette className="w-4 h-4" />
            </button>

            {showColorMenu && (
              <div className="absolute top-10 right-0 p-2 bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl flex items-center gap-2 z-30">
                {(Object.keys(COLOR_CONFIG) as NoteColor[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setColor(c);
                      setShowColorMenu(false);
                      markDirtyAndDebounceSave();
                    }}
                    className={clsx(
                      'w-6 h-6 rounded-full border transition',
                      color === c ? 'border-white scale-110 shadow-lg' : 'border-slate-600 hover:scale-105'
                    )}
                    style={{
                      backgroundColor:
                        c === 'default'
                          ? '#1e293b'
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
                          : '#0f172a',
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Pin */}
          <button
            onClick={() => {
              setIsPinned(!isPinned);
              markDirtyAndDebounceSave();
            }}
            className={clsx(
              'p-2 rounded-xl transition',
              isPinned ? 'text-indigo-400 bg-indigo-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            )}
            title={isPinned ? 'Unpin note' : 'Pin note'}
          >
            <Pin className="w-4 h-4" />
          </button>

          {/* Favorite */}
          <button
            onClick={() => {
              setIsFavorite(!isFavorite);
              markDirtyAndDebounceSave();
            }}
            className={clsx(
              'p-2 rounded-xl transition',
              isFavorite ? 'text-amber-400 fill-amber-400 bg-amber-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            )}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star className={clsx('w-4 h-4', isFavorite && 'fill-current')} />
          </button>

          {/* Page Style Settings */}
          <button
            type="button"
            onClick={() => setShowPageStyleModal(true)}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            title="Page Style & Background Textures"
          >
            <Sliders className="w-4 h-4" />
          </button>

          {/* Note Reminders */}
          <button
            type="button"
            onClick={() => setShowRemindersModal(true)}
            className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800 transition"
            title="Note Reminders & Alarms"
          >
            <Bell className="w-4 h-4" />
          </button>

          {/* Collaboration Comments */}
          <button
            type="button"
            onClick={() => setShowCommentsModal(true)}
            className="p-2 text-slate-400 hover:text-purple-400 rounded-xl hover:bg-slate-800 transition relative"
            title="Collaboration Comments & Discussion"
          >
            <MessageSquare className="w-4 h-4" />
            {commentCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-purple-600 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                {commentCount}
              </span>
            )}
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800 transition"
            title="Share note (Collaborators & Share Links)"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Export */}
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="p-2 text-slate-400 hover:text-emerald-400 rounded-xl hover:bg-slate-800 transition"
            title="Export to PDF, DOCX, Markdown, HTML, PNG, or Backup"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Version History */}
          <button
            onClick={() => setShowVersionModal(true)}
            className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800 transition"
            title="Version History"
          >
            <History className="w-4 h-4" />
          </button>

          {/* Private Note Lock / Relock Button */}
          {note.isLocked || isLockedState ? (
            <button
              type="button"
              onClick={handleRelockNow}
              className="px-2.5 py-1 text-xs font-semibold rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition flex items-center gap-1.5"
              title="Note is unlocked in memory. Click to immediately relock and purge decrypted state."
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Relock</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLockModal(true)}
              className="p-2 text-slate-400 hover:text-amber-400 rounded-xl hover:bg-slate-800 transition"
              title="Lock Note (Cosmetic Screen Mask or Zero-Knowledge Cryptographic Encryption)"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}

          {/* Archive */}
          <button
            onClick={() => {
              setIsArchived(!isArchived);
              markDirtyAndDebounceSave();
            }}
            className={clsx(
              'p-2 rounded-xl transition',
              isArchived ? 'text-violet-400 bg-violet-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            )}
            title={isArchived ? 'Unarchive' : 'Archive'}
          >
            <Archive className="w-4 h-4" />
          </button>

          {/* Trash */}
          <button
            onClick={() => onDeleteNote(note.id)}
            className="p-2 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-rose-500/10 transition"
            title="Move to Trash"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Find and Replace Floating Strip */}
      {showFindReplace && (
        <div className="px-4 py-2 bg-slate-800/90 border-b border-slate-700/80 flex flex-wrap items-center gap-2 text-xs z-20 animate-in fade-in">
          <div className="flex items-center gap-1 bg-slate-900/80 px-2 py-1 rounded-lg border border-slate-700">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Find in note..."
              className="bg-transparent outline-none text-slate-200 text-xs w-36"
            />
          </div>
          <div className="flex items-center gap-1 bg-slate-900/80 px-2 py-1 rounded-lg border border-slate-700">
            <Replace className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="bg-transparent outline-none text-slate-200 text-xs w-36"
            />
          </div>
          <button
            onClick={() => handleFindReplace(false)}
            disabled={!findText.trim()}
            className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-slate-200 rounded-lg text-xs"
          >
            Replace
          </button>
          <button
            onClick={() => handleFindReplace(true)}
            disabled={!findText.trim()}
            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg text-xs font-semibold"
          >
            Replace All
          </button>
          <button
            onClick={() => setShowFindReplace(false)}
            className="p-1 text-slate-400 hover:text-white rounded ml-auto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. Samsung Notes Style Mode Switcher & Rich Formatting Toolbar */}
      <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs select-none">
        {/* Mode Tabs */}
        <div className="flex items-center gap-1 bg-slate-800/60 p-1 rounded-xl border border-slate-700/60">
          <button
            onClick={() => setActiveTab('editor')}
            className={clsx(
              'px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition',
              activeTab === 'editor' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Rich Text</span>
          </button>

          <button
            onClick={() => setActiveTab('draw')}
            className={clsx(
              'px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition',
              activeTab === 'draw' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            )}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Canvas &amp; S-Pen ({drawings.length + shapes.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('audio')}
            className={clsx(
              'px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition',
              activeTab === 'audio' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            )}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Voice ({audioRecordings.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('checklists')}
            className={clsx(
              'px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition',
              activeTab === 'checklists' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            )}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Checklists ({checklists.length})</span>
          </button>

          <button
            onClick={() => {
              if (!pdfDocument?.fileId && !pdfDocument?.fileUrl) {
                setShowPdfSelectModal(true);
              } else {
                setActiveTab('pdf');
              }
            }}
            className={clsx(
              'px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition',
              activeTab === 'pdf' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            )}
          >
            <FileText className="w-3.5 h-3.5 text-rose-400" />
            <span>PDF Studio {pdfDocument ? `(${pdfDocument.annotations?.length || 0})` : ''}</span>
          </button>
        </div>

        {/* Text Formatting Toolbar (Active in Rich Text Mode) */}
        {activeTab === 'editor' && (
          <div className="flex items-center gap-1 flex-wrap border-l border-slate-800 pl-3">
            {/* Font Size Selector */}
            <select
              onChange={(e) => executeCommand('fontSize', e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-0.5 text-slate-300 text-[11px] outline-none"
              defaultValue="3"
            >
              <option value="1">10px</option>
              <option value="2">13px</option>
              <option value="3">16px (Normal)</option>
              <option value="4">18px (Medium)</option>
              <option value="5">24px (Large)</option>
              <option value="6">32px (Huge)</option>
            </select>

            <button onClick={() => executeCommand('bold')} title="Bold (Ctrl+B)" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('italic')} title="Italic (Ctrl+I)" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('underline')} title="Underline (Ctrl+U)" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('strikeThrough')} title="Strikethrough" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Strikethrough className="w-3.5 h-3.5" />
            </button>

            {/* Headings */}
            <button onClick={() => executeCommand('formatBlock', '<h1>')} title="Heading 1" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 font-bold">
              <Heading1 className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('formatBlock', '<h2>')} title="Heading 2" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('formatBlock', '<h3>')} title="Heading 3" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Heading3 className="w-3.5 h-3.5" />
            </button>

            {/* Lists & Indentation */}
            <button onClick={() => executeCommand('insertUnorderedList')} title="Bullet List" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <List className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('insertOrderedList')} title="Numbered List" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('indent')} title="Indent" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Indent className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('outdent')} title="Outdent" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Outdent className="w-3.5 h-3.5" />
            </button>

            {/* Alignment */}
            <button onClick={() => executeCommand('justifyLeft')} title="Align Left" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('justifyCenter')} title="Align Center" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('justifyRight')} title="Align Right" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <AlignRight className="w-3.5 h-3.5" />
            </button>

            {/* Highlights & Dividers */}
            <button onClick={() => executeCommand('hiliteColor', '#4f46e5')} title="Highlight text" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Highlighter className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('formatBlock', '<blockquote>')} title="Quote" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Quote className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('formatBlock', '<pre>')} title="Code block" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Code className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => executeCommand('insertHorizontalRule')} title="Horizontal Divider" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Minus className="w-3.5 h-3.5" />
            </button>

            {/* Link & Table Insertion */}
            <button onClick={() => setShowLinkModal(true)} title="Insert Link (Ctrl+K)" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Link className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShowTableModal(true)} title="Insert Table" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <Table className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => imageInputRef.current?.click()} title="Insert Inline Image" className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800">
              <ImageIcon className="w-3.5 h-3.5" />
            </button>

            <input
              type="file"
              ref={imageInputRef}
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleInlineImageUpload(e.target.files[0]);
                }
              }}
            />

            {/* Undo / Redo */}
            <div className="flex items-center gap-0.5 pl-2 border-l border-slate-800">
              <button onClick={() => executeCommand('undo')} title="Undo (Ctrl+Z)" className="p-1 text-slate-400 hover:text-white rounded">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => executeCommand('redo')} title="Redo (Ctrl+Y)" className="p-1 text-slate-400 hover:text-white rounded">
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Editor Canvas / Body Area */}
      <div
        className="flex-1 overflow-y-auto p-4 sm:p-8 max-w-4xl mx-auto w-full space-y-6"
        onDrop={handleEditorDrop}
        onDragOver={(e) => e.preventDefault()}
      >
        {/* Title Input */}
        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            markDirtyAndDebounceSave();
          }}
          placeholder="Untitled Note"
          className="w-full text-2xl sm:text-3xl font-black text-white bg-transparent border-none outline-none placeholder-slate-600 tracking-tight"
        />

        {/* Tags Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-800/60">
          <Tag className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {tags.map((t) => (
            <span
              key={t}
              className="px-2.5 py-0.5 rounded-full bg-slate-800/80 border border-slate-700/60 text-[11px] font-medium text-slate-300 flex items-center gap-1.5"
            >
              <span>#{t}</span>
              <button type="button" onClick={() => handleRemoveTag(t)} className="text-slate-500 hover:text-rose-400">
                &times;
              </button>
            </span>
          ))}
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleAddTag}
            placeholder="+ Add tag (Press Enter)"
            className="text-xs bg-transparent text-slate-400 placeholder-slate-600 outline-none w-36"
          />
        </div>

        {/* TAB 1: Rich Text Body with Customizable Page Backgrounds & Styles */}
        {activeTab === 'editor' && (
          <div
            className={clsx(
              'min-h-[450px] rounded-2xl transition focus:outline-none text-slate-200 border border-slate-800/40 shadow-inner',
              pageStyle.margins === 'compact' && 'p-3 sm:p-4',
              (!pageStyle.margins || pageStyle.margins === 'normal') && 'p-4 sm:p-6',
              pageStyle.margins === 'wide' && 'p-6 sm:p-10',
              pageStyle.fontSize === 'sm' && 'text-sm',
              (!pageStyle.fontSize || pageStyle.fontSize === 'base') && 'text-base',
              pageStyle.fontSize === 'lg' && 'text-lg',
              pageStyle.fontSize === 'xl' && 'text-xl',
              (!pageStyle.lineSpacing || pageStyle.lineSpacing === 'normal') && 'leading-normal',
              pageStyle.lineSpacing === 'relaxed' && 'leading-relaxed',
              pageStyle.lineSpacing === 'loose' && 'leading-loose',
              pageStyle.paperBackground === 'lined' && 'bg-[linear-gradient(transparent_27px,#334155_28px)] bg-[size:100%_28px]',
              pageStyle.paperBackground === 'grid' && 'bg-[linear-gradient(to_right,#334155_1px,transparent_1px),linear-gradient(to_bottom,#334155_1px,transparent_1px)] bg-[size:24px_24px]',
              pageStyle.paperBackground === 'dotted' && 'bg-[radial-gradient(#475569_1.5px,transparent_1.5px)] bg-[size:20px_20px]'
            )}
            style={{
              backgroundColor: pageStyle.paperColor || undefined,
            }}
          >
            <div
              ref={contentEditableRef}
              contentEditable
              dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(bodyHtml) }}
              onKeyDown={handleEditorKeyDown}
              onInput={() => {
                if (contentEditableRef.current) {
                  const newHtml = contentEditableRef.current.innerHTML;
                  setBodyHtml(newHtml);
                  updateCounts(newHtml);
                  markDirtyAndDebounceSave();
                }
              }}
              data-placeholder="Start typing your note, or drag and drop images and files..."
              className="outline-none min-h-[400px] empty:before:content-[attr(data-placeholder)] empty:before:text-slate-600"
            />
          </div>
        )}

        {/* TAB 2: Handwriting, Drawing & Shape Canvas */}
        {activeTab === 'draw' && (
          <div className="space-y-4">
            <NoteCanvas
              initialStrokes={drawings}
              initialShapes={shapes}
              onChange={(updatedStrokes, updatedShapes) => {
                setDrawings(updatedStrokes);
                if (updatedShapes) setShapes(updatedShapes);
                markDirtyAndDebounceSave();
              }}
              onOcrInsertText={(recognized) => {
                const inserted = `<p><strong>[Recognized Handwriting]:</strong> ${recognized}</p><p></p>`;
                executeCommand('insertHTML', inserted);
                setActiveTab('editor');
              }}
            />
          </div>
        )}

        {/* TAB 3: Voice Audio Intelligence Studio */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            <NoteAudioStudio
              recordings={audioRecordings}
              noteId={note.id}
              onChange={(updatedRecs) => {
                setAudioRecordings(updatedRecs);
                markDirtyAndDebounceSave();
              }}
              onApplySuggestedTitle={(newTitle) => {
                setTitle(newTitle);
                markDirtyAndDebounceSave();
              }}
              onAddActionItemsToChecklist={(items) => {
                const newChecklistItems = items.map((it) => ({
                  id: `chk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  text: it.text,
                  completed: false,
                }));
                setChecklists((prev) => [...prev, ...newChecklistItems]);
                markDirtyAndDebounceSave();
              }}
            />
          </div>
        )}

        {/* TAB 4: Interactive Checklists */}
        {activeTab === 'checklists' && (
          <div className="space-y-4 bg-slate-900/60 p-6 rounded-3xl border border-slate-800 shadow-xl">
            {/* Header with Progress Bar and Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="font-bold text-sm text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-emerald-400" />
                  <span>Interactive Task Checklist</span>
                </h3>
                {checklists.length > 0 && (
                  <p className="text-xs text-slate-400 mt-0.5">
                    {checklists.filter((c) => c.completed).length} of {checklists.length} tasks completed ({Math.round((checklists.filter((c) => c.completed).length / checklists.length) * 100)}%)
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {/* Template Preset Selector */}
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleInsertChecklistTemplate(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1 text-slate-300 text-xs outline-none focus:border-indigo-500"
                >
                  <option value="" disabled>+ Checklist Template...</option>
                  <option value="release_qa">QA Release Checklist</option>
                  <option value="meeting_prep">Meeting Preparation</option>
                  <option value="habits">Daily Habits &amp; Milestones</option>
                </select>

                {/* Hide / Show Completed Toggle */}
                <button
                  type="button"
                  onClick={() => setHideCompletedChecklists(!hideCompletedChecklists)}
                  className={`p-1.5 rounded-xl border text-xs flex items-center gap-1 transition ${
                    hideCompletedChecklists
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                  }`}
                  title={hideCompletedChecklists ? 'Show all tasks' : 'Hide completed tasks'}
                >
                  {hideCompletedChecklists ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{hideCompletedChecklists ? 'Hidden Done' : 'Hide Done'}</span>
                </button>

                <Button variant="secondary" size="sm" onClick={handleAddChecklistItem}>
                  + Add Task
                </Button>
              </div>
            </div>

            {/* Visual Completion Progress Bar */}
            {checklists.length > 0 && (
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-indigo-500 h-full transition-all duration-300"
                  style={{
                    width: `${Math.round((checklists.filter((c) => c.completed).length / checklists.length) * 100)}%`,
                  }}
                />
              </div>
            )}

            {/* Checklist Items List */}
            <div className="space-y-1.5">
              {checklists
                .filter((chk) => (hideCompletedChecklists ? !chk.completed : true))
                .map((chk) => (
                  <div
                    key={chk.id}
                    style={{ marginLeft: `${(chk.indent || 0) * 24}px` }}
                    className="flex items-center gap-2 p-2 bg-slate-800/40 hover:bg-slate-800/80 border border-slate-700/60 rounded-xl transition group"
                  >
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      checked={chk.completed}
                      onChange={() => handleToggleChecklist(chk.id)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 bg-slate-700 border-slate-600 cursor-pointer shrink-0"
                    />

                    {/* Text input with keyboard controls */}
                    <input
                      id={`chk_input_${chk.id}`}
                      type="text"
                      value={chk.text}
                      onChange={(e) => handleUpdateChecklistItemText(chk.id, e.target.value)}
                      onKeyDown={(e) => handleChecklistKeyDown(e, chk.id, chk.text)}
                      placeholder="Task item... (Enter = next, Tab = indent)"
                      className={clsx(
                        'flex-1 bg-transparent text-sm outline-none',
                        chk.completed ? 'line-through text-slate-500' : 'text-slate-200'
                      )}
                    />

                    {/* Actions: Reorder and Indent */}
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                      <button
                        type="button"
                        onClick={() => handleMoveChecklistItem(chk.id, 'up')}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700/60"
                        title="Move Up"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveChecklistItem(chk.id, 'down')}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700/60"
                        title="Move Down"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIndentChecklistItem(chk.id, -1)}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700/60"
                        title="Outdent"
                      >
                        <Outdent className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIndentChecklistItem(chk.id, 1)}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700/60"
                        title="Indent"
                      >
                        <Indent className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Delete */}
                    <button
                      onClick={() => handleDeleteChecklistItem(chk.id)}
                      className="text-slate-500 hover:text-rose-400 text-xs p-1 rounded hover:bg-rose-500/10 transition"
                      title="Delete task"
                    >
                      &times;
                    </button>
                  </div>
                ))}

              {checklists.length === 0 && (
                <p className="text-xs text-slate-500 italic py-3 text-center">
                  No tasks added yet. Click &quot;+ Add Task&quot; or choose a template above.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: PDF Annotation Studio */}
        {activeTab === 'pdf' && (
          <div className="h-[750px] w-full rounded-3xl overflow-hidden shadow-2xl border border-slate-800 bg-slate-900">
            {pdfDocument?.fileId || pdfDocument?.fileUrl ? (
              <NotePdfStudio
                fileId={pdfDocument.fileId}
                fileUrl={pdfDocument.fileUrl}
                fileName={pdfDocument.fileName || 'Document.pdf'}
                initialAnnotations={pdfDocument.annotations || []}
                initialBookmarks={pdfDocument.bookmarks || []}
                initialPageNotes={pdfDocument.pageNotes || {}}
                initialFlashcards={pdfDocument.flashcards || []}
                onSaveAnnotations={(data) => {
                  setPdfDocument((prev: any) => ({
                    ...prev,
                    annotations: data.annotations,
                    bookmarks: data.bookmarks,
                    pageNotes: data.pageNotes,
                    flashcards: data.flashcards,
                    currentPage: data.currentPage,
                    rotation: data.rotation,
                  }));
                  markDirtyAndDebounceSave();
                }}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                  <FileText className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">No PDF Document Attached</h3>
                  <p className="text-xs text-slate-400 max-w-sm mt-1">
                    Attach an existing PDF from NexaVault Drive or upload from your device to highlight, draw, and study.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPdfSelectModal(true)}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Select or Upload PDF</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Status Bar at Bottom: Words, Chars, Drawing Count, Attachments */}
      <div className="px-6 py-2 border-t border-slate-800/80 bg-slate-900/80 flex items-center justify-between text-[11px] text-slate-400 font-mono shrink-0 select-none">
        <div className="flex items-center gap-4">
          <span>Words: <strong className="text-slate-200">{wordCount}</strong></span>
          <span>Characters: <strong className="text-slate-200">{charCount}</strong></span>
          {drawings.length > 0 && <span>Strokes: <strong className="text-indigo-400">{drawings.length}</strong></span>}
          {shapes.length > 0 && <span>Shapes: <strong className="text-amber-400">{shapes.length}</strong></span>}
          {audioRecordings.length > 0 && <span>Audio Memos: <strong className="text-rose-400">{audioRecordings.length}</strong></span>}
        </div>

        <div className="flex items-center gap-3">
          <span>Version: <strong className="text-slate-300">v{note.version}</strong></span>
        </div>
      </div>

      {/* Insert Link Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-white">Insert Web Link</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Display Text (optional)</label>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="e.g. Project Dashboard"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Web URL</label>
                <input
                  type="text"
                  autoFocus
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShowLinkModal(false)}>Cancel</Button>
              <Button variant="primary" size="sm" onClick={handleInsertLink} disabled={!linkUrl.trim()}>Insert</Button>
            </div>
          </div>
        </div>
      )}

      {/* Insert Table Modal */}
      {showTableModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-white">Insert Table</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Rows</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={tableRows}
                  onChange={(e) => setTableRows(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Columns</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={tableCols}
                  onChange={(e) => setTableCols(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShowTableModal(false)}>Cancel</Button>
              <Button variant="primary" size="sm" onClick={handleInsertTable}>Insert Table</Button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      <NoteVersionModal
        isOpen={showVersionModal}
        onClose={() => setShowVersionModal(false)}
        noteId={note.id}
        currentVersion={note.version}
        onRestoreSuccess={(restored) => {
          setNote(restored);
          setTitle(restored.title);
          setBodyHtml(restored.content?.bodyHtml || '');
          setDrawings(restored.content?.drawings || []);
          setShapes(restored.content?.shapes || []);
          setAudioRecordings(restored.content?.audioRecordings || []);
          setChecklists(restored.content?.checklists || []);
          onUpdateNote(restored);
        }}
      />

      {/* PDF Selection & Import Modal */}
      <PdfSelectModal
        isOpen={showPdfSelectModal}
        onClose={() => setShowPdfSelectModal(false)}
        onSelectPdf={(pdfInfo) => {
          setPdfDocument({
            fileId: pdfInfo.fileId,
            fileName: pdfInfo.fileName,
            fileUrl: pdfInfo.fileUrl,
            annotations: [],
            bookmarks: [],
            pageNotes: {},
            flashcards: [],
          });
          setActiveTab('pdf');
          markDirtyAndDebounceSave();
        }}
      />

      {/* AI Note Assist Modal */}
      <NoteAiAssistModal
        isOpen={showAiAssistModal}
        onClose={() => setShowAiAssistModal(false)}
        selectedText={aiSelectedText}
        noteTitle={title}
        onApplyTransformation={handleApplyAiTransformation}
      />

      {/* Page Style Settings Modal */}
      <NotePageStyleModal
        isOpen={showPageStyleModal}
        onClose={() => setShowPageStyleModal(false)}
        style={pageStyle}
        onChangeStyle={(newStyle) => {
          setPageStyle(newStyle);
          markDirtyAndDebounceSave();
        }}
      />

      {/* Note Reminders Modal */}
      <NoteRemindersModal
        isOpen={showRemindersModal}
        onClose={() => setShowRemindersModal(false)}
        noteId={note.id}
        noteTitle={title}
      />

      {/* Simultaneous Edit Conflict Modal */}
      <NoteConflictModal
        isOpen={showConflictModal}
        onClose={() => setShowConflictModal(false)}
        noteId={note.id}
        serverNote={serverConflictNote}
        localPayload={localConflictPayload}
        onResolved={(resolvedNote) => {
          setNote(resolvedNote);
          onUpdateNote(resolvedNote);
          setTitle(resolvedNote.title);
          if (resolvedNote.content?.bodyHtml) {
            setBodyHtml(resolvedNote.content.bodyHtml);
          }
          setSaveStatus('saved');
        }}
        onOpenVersionHistory={() => setShowVersionModal(true)}
      />

      {/* Note Export Modal */}
      <NoteExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        note={{
          ...note,
          title,
          content: {
            ...note.content,
            bodyHtml,
            plainText: (note.content?.plainText || bodyHtml.replace(/<[^>]*>/g, ' ').trim()),
            drawings,
            shapes,
            audioRecordings,
            attachments,
            checklists,
            pdfDocument,
          },
          tags,
          version: note.version,
        }}
      />

      {/* Note Share Modal */}
      <NoteShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        noteId={note.id}
        noteTitle={title}
      />

      {/* Note Collaboration Comments Modal */}
      <NoteCommentsModal
        isOpen={showCommentsModal}
        onClose={() => setShowCommentsModal(false)}
        noteId={note.id}
        noteTitle={title}
        onCommentCountChange={(cnt) => setCommentCount(cnt)}
      />

      {/* Note Lock Modal */}
      <NoteLockModal
        isOpen={showLockModal}
        onClose={() => setShowLockModal(false)}
        note={{
          ...note,
          title,
          content: {
            ...note.content,
            bodyHtml,
            plainText: (note.content?.plainText || bodyHtml.replace(/<[^>]*>/g, ' ').trim()),
            drawings,
            shapes,
            audioRecordings,
            attachments,
            checklists,
            pdfDocument,
          },
        }}
        onLocked={(updated) => {
          setIsLockedState(true);
          onUpdateNote(updated);
          onBack();
        }}
      />

      {/* Note Secure Delete Modal */}
      <NoteSecureDeleteModal
        isOpen={showSecureDeleteModal}
        onClose={() => setShowSecureDeleteModal(false)}
        noteId={note.id}
        noteTitle={title}
        onDeleted={(deletedId) => {
          onDeleteNote(deletedId);
          onBack();
        }}
      />
    </div>
  );
};
