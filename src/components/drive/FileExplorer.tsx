'use client';

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RefreshCw,
  Search,
  X,
  Plus,
  FolderPlus,
  UploadCloud,
  FileEdit,
  Scissors,
  Copy,
  ClipboardPaste,
  Edit2,
  Share2,
  Trash2,
  ArrowUpDown,
  LayoutList,
  MoreHorizontal,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Star,
  Download,
  Eye,
  Info,
  FolderOpen,
  CloudDownload,
  PanelRight,
  Check,
  Undo2,
  FolderInput,
  FilePlus,
  CopyPlus,
  MessageCircle,
  Smartphone,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useOfflineSync } from '@/lib/offline/useOfflineSync';
import { useToast } from '@/components/ui/Toast';
import {
  copyImageToSystemClipboard,
  copyTextFileContent,
  isImageCopyable,
  isTextCopyable,
  shareFileNatively,
} from '@/lib/sharing/externalShare';
import { FolderPickerModal } from './FolderPickerModal';
import {
  DATE_GROUP_ORDER,
  formatExplorerDate,
  formatFileSize,
  getDateGroupLabel,
  getExplorerIcon,
  getHumanFileType,
} from './explorerUtils';

export type ExplorerViewMode = 'details' | 'list' | 'medium' | 'large' | 'xlarge';
export type ExplorerSortField = 'name' | 'updatedAt' | 'createdAt' | 'type' | 'size';
export type ExplorerGroupBy = 'date' | 'type' | 'name' | 'size' | 'none';

export interface ExplorerItem {
  id: string;
  itemType: 'folder' | 'file';
  name: string;
  size: number;
  mimeType?: string;
  extension?: string;
  isFavorite?: boolean;
  createdAt?: string;
  updatedAt?: string;
  folderId?: string | null;
  parentId?: string | null;
  raw: any;
}

interface FileExplorerProps {
  currentFolderId: string | null;
  breadcrumbs: Array<{ id: string; name: string }>;
  folders: Array<any>;
  files: Array<any>;
  viewMode: 'grid' | 'list';
  onNavigateFolder: (folderId: string | null) => void;
  onOpenFilePreview: (file: any) => void;
  onDownloadFile: (file: any) => void;
  onToggleFavorite: (type: 'file' | 'folder', id: string) => void;
  onRenameItem: (type: 'file' | 'folder', item: any) => void;
  onShareItem: (type: 'file' | 'folder', item: any) => void;
  onDeleteItem: (type: 'file' | 'folder', item: any) => void;
  onDropUploadFiles: (files: FileList | File[]) => void;
  onOpenUploadModal: () => void;
  onOpenCreateFolderModal: () => void;
  onRefresh?: () => void;
  onOpenNewNote?: () => void;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  currentFolderId,
  breadcrumbs,
  folders,
  files,
  onNavigateFolder,
  onOpenFilePreview,
  onDownloadFile,
  onToggleFavorite,
  onRenameItem,
  onShareItem,
  onDeleteItem,
  onDropUploadFiles,
  onOpenUploadModal,
  onOpenCreateFolderModal,
  onRefresh,
  onOpenNewNote,
}) => {
  const { pinFileOffline } = useOfflineSync();
  const { success: toastSuccess, info: toastInfo, error: toastError } = useToast();

  // Explorer View, Sort, Group state
  const [explorerView, setExplorerView] = useState<ExplorerViewMode>('details');
  const [sortField, setSortField] = useState<ExplorerSortField>('updatedAt');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [groupBy, setGroupBy] = useState<ExplorerGroupBy>('date');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Local folder search
  const [localSearch, setLocalSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const folderUploadInputRef = useRef<HTMLInputElement>(null);

  // Navigation history stack (Back / Forward)
  const [navHistory, setNavHistory] = useState<Array<string | null>>([currentFolderId]);
  const [navIndex, setNavIndex] = useState(0);

  // Selection state
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [lastSelectedKey, setLastSelectedKey] = useState<string | null>(null);

  // Internal clipboard (Cut / Copy / Paste within NexaVault)
  const [clipboard, setClipboard] = useState<{
    mode: 'cut' | 'copy';
    fileIds: string[];
    folderIds: string[];
    count: number;
  } | null>(null);
  const [isPasting, setIsPasting] = useState(false);

  // Dropdowns & Context Menu
  const [openMenu, setOpenMenu] = useState<'new' | 'sort' | 'view' | 'more' | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: ExplorerItem;
  } | null>(null);
  const [bgContextMenu, setBgContextMenu] = useState<{ x: number; y: number } | null>(null);

  // Move To / Copy To & New Text File & Undo stack
  const [pickerModal, setPickerModal] = useState<{
    mode: 'move' | 'copy';
    items: ExplorerItem[];
  } | null>(null);
  const [showNewTextModal, setShowNewTextModal] = useState(false);
  const [newTextName, setNewTextName] = useState('New Text Document.txt');
  const [undoStack, setUndoStack] = useState<
    Array<
      | { type: 'rename'; itemType: 'file' | 'folder'; id: string; oldName: string; newName: string }
      | { type: 'move'; fileIds: string[]; folderIds: string[]; fromFolderId: string | null; toFolderId: string | null }
    >
  >([]);

  // Details Pane & Rename Dialog & Properties Dialog
  const [showDetailsPane, setShowDetailsPane] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ExplorerItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [propertiesItem, setPropertiesItem] = useState<ExplorerItem | null>(null);

  // Drag & Drop overlay
  const [isDragOver, setIsDragOver] = useState(false);

  // Pagination for very large folders
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 200;

  // Load persisted view mode
  useEffect(() => {
    try {
      const saved = localStorage.getItem('nexavault-explorer-view') as ExplorerViewMode | null;
      if (saved && ['details', 'list', 'medium', 'large', 'xlarge'].includes(saved)) {
        setExplorerView(saved);
      }
    } catch {}
  }, []);

  const changeExplorerView = (mode: ExplorerViewMode) => {
    setExplorerView(mode);
    setOpenMenu(null);
    try {
      localStorage.setItem('nexavault-explorer-view', mode);
    } catch {}
  };

  // Sync navigation history when currentFolderId changes externally
  useEffect(() => {
    setSelectedKeys([]);
    setLastSelectedKey(null);
    setCurrentPage(1);
    setNavHistory((prev) => {
      if (prev[navIndex] === currentFolderId) return prev;
      const next = prev.slice(0, navIndex + 1);
      next.push(currentFolderId);
      setNavIndex(next.length - 1);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolderId]);

  const navigateWithHistory = useCallback(
    (folderId: string | null) => {
      if (folderId === currentFolderId) return;
      onNavigateFolder(folderId);
    },
    [currentFolderId, onNavigateFolder]
  );

  const handleBack = useCallback(() => {
    if (navIndex > 0) {
      const nextIdx = navIndex - 1;
      setNavIndex(nextIdx);
      onNavigateFolder(navHistory[nextIdx]);
    }
  }, [navIndex, navHistory, onNavigateFolder]);

  const handleForward = useCallback(() => {
    if (navIndex < navHistory.length - 1) {
      const nextIdx = navIndex + 1;
      setNavIndex(nextIdx);
      onNavigateFolder(navHistory[nextIdx]);
    }
  }, [navIndex, navHistory, onNavigateFolder]);

  const handleUpFolder = useCallback(() => {
    if (breadcrumbs.length > 1) {
      onNavigateFolder(breadcrumbs[breadcrumbs.length - 2].id);
    } else if (currentFolderId !== null) {
      onNavigateFolder(null);
    }
  }, [breadcrumbs, currentFolderId, onNavigateFolder]);

  // Normalize folders + files into unified ExplorerItem[]
  const allItems = useMemo<ExplorerItem[]>(() => {
    const folderItems: ExplorerItem[] = folders.map((f) => ({
      id: f.id,
      itemType: 'folder',
      name: f.name,
      size: 0,
      isFavorite: f.isFavorite,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt || f.createdAt,
      parentId: f.parentId,
      raw: f,
    }));

    const fileItems: ExplorerItem[] = files.map((f) => ({
      id: f.id,
      itemType: 'file',
      name: f.name,
      size: Number(f.size) || 0,
      mimeType: f.mimeType,
      extension: f.extension,
      isFavorite: f.isFavorite,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt || f.createdAt,
      folderId: f.folderId,
      raw: f,
    }));

    return [...folderItems, ...fileItems];
  }, [folders, files]);

  // Filter by local search
  const filteredItems = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((item) => {
      const typeStr = item.itemType === 'folder' ? 'file folder' : getHumanFileType(item).toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.extension || '').toLowerCase().includes(q) ||
        typeStr.includes(q)
      );
    });
  }, [allItems, localSearch]);

  // Sort items (folders first in Windows File Explorer style unless sorting by date/size across all)
  const sortedItems = useMemo(() => {
    const copy = [...filteredItems];
    copy.sort((a, b) => {
      if (a.itemType !== b.itemType && sortField === 'name') {
        return a.itemType === 'folder' ? -1 : 1;
      }
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      } else if (sortField === 'size') {
        cmp = a.size - b.size;
      } else if (sortField === 'type') {
        const ta = a.itemType === 'folder' ? 'File folder' : getHumanFileType(a);
        const tb = b.itemType === 'folder' ? 'File folder' : getHumanFileType(b);
        cmp = ta.localeCompare(tb);
      } else if (sortField === 'createdAt') {
        cmp = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      } else {
        cmp = new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime();
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [filteredItems, sortField, sortAsc]);

  const paginatedItems = useMemo(() => {
    return sortedItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  }, [sortedItems, currentPage]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));

  // Group items
  const groupedSections = useMemo(() => {
    if (groupBy === 'none') {
      return [{ label: 'All items', items: paginatedItems }];
    }

    const map = new Map<string, ExplorerItem[]>();

    for (const item of paginatedItems) {
      let label = 'Other';
      if (groupBy === 'date') {
        label = getDateGroupLabel(item.updatedAt || item.createdAt);
      } else if (groupBy === 'type') {
        label = item.itemType === 'folder' ? 'Folders' : getHumanFileType(item);
      } else if (groupBy === 'name') {
        const ch = (item.name[0] || '#').toUpperCase();
        label = /[A-Z]/.test(ch) ? ch : '0–9 & Symbols';
      } else if (groupBy === 'size') {
        if (item.itemType === 'folder') label = 'Folders';
        else if (item.size === 0) label = 'Empty (0 KB)';
        else if (item.size < 1024 * 100) label = 'Small (< 100 KB)';
        else if (item.size < 1024 * 1024 * 5) label = 'Medium (100 KB – 5 MB)';
        else label = 'Large (> 5 MB)';
      }
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(item);
    }

    if (groupBy === 'date') {
      return DATE_GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({
        label: g,
        items: map.get(g)!,
      }));
    }

    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [paginatedItems, groupBy]);

  const itemKey = (item: ExplorerItem) => `${item.itemType}:${item.id}`;

  const selectedItems = useMemo(() => {
    const set = new Set(selectedKeys);
    return sortedItems.filter((i) => set.has(itemKey(i)));
  }, [sortedItems, selectedKeys]);

  const primarySelected = selectedItems[0] || null;

  // Selection handler
  const handleSelectItem = (e: React.MouseEvent, item: ExplorerItem) => {
    e.stopPropagation();
    setContextMenu(null);
    setOpenMenu(null);
    const key = itemKey(item);

    if (e.shiftKey && lastSelectedKey) {
      const keys = paginatedItems.map(itemKey);
      const start = keys.indexOf(lastSelectedKey);
      const end = keys.indexOf(key);
      if (start !== -1 && end !== -1) {
        const [lo, hi] = start < end ? [start, end] : [end, start];
        setSelectedKeys(keys.slice(lo, hi + 1));
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      setSelectedKeys((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
      setLastSelectedKey(key);
      return;
    }

    setSelectedKeys([key]);
    setLastSelectedKey(key);
  };

  const handleOpenItem = useCallback(
    (item: ExplorerItem) => {
      if (item.itemType === 'folder') {
        navigateWithHistory(item.id);
      } else {
        onOpenFilePreview(item.raw);
      }
    },
    [navigateWithHistory, onOpenFilePreview]
  );

  // Cut / Copy / Paste handlers
  const handleCopyOrCut = useCallback(
    (mode: 'cut' | 'copy', targetItems?: ExplorerItem[]) => {
      const list = targetItems && targetItems.length > 0 ? targetItems : selectedItems;
      if (list.length === 0) return;
      const fileIds = list.filter((i) => i.itemType === 'file').map((i) => i.id);
      const folderIds = list.filter((i) => i.itemType === 'folder').map((i) => i.id);
      setClipboard({
        mode,
        fileIds,
        folderIds,
        count: list.length,
      });
    },
    [selectedItems]
  );

  const handlePaste = useCallback(async () => {
    if (!clipboard || isPasting) return;
    setIsPasting(true);
    try {
      if (clipboard.mode === 'cut') {
        const res = await fetch('/api/drive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'MOVE_ITEMS',
            fileIds: clipboard.fileIds,
            folderIds: clipboard.folderIds,
            targetFolderId: currentFolderId,
          }),
        });
        if (res.ok) {
          setClipboard(null);
        }
      } else if (clipboard.fileIds.length > 0 || clipboard.folderIds.length > 0) {
        await fetch('/api/drive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'COPY_ITEMS',
            fileIds: clipboard.fileIds,
            folderIds: clipboard.folderIds,
            targetFolderId: currentFolderId,
          }),
        });
      }
      if (onRefresh) onRefresh();
    } finally {
      setIsPasting(false);
    }
  }, [clipboard, isPasting, currentFolderId, onRefresh]);

  const handleDuplicate = useCallback(
    async (items: ExplorerItem[]) => {
      if (items.length === 0) return;
      const fileIds = items.filter((i) => i.itemType === 'file').map((i) => i.id);
      const folderIds = items.filter((i) => i.itemType === 'folder').map((i) => i.id);
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DUPLICATE_ITEMS',
          fileIds,
          folderIds,
          currentFolderId,
        }),
      });
      if (res.ok && onRefresh) onRefresh();
    },
    [currentFolderId, onRefresh]
  );

  const handleDownloadZip = useCallback(async (items: ExplorerItem[]) => {
    if (items.length === 0) return;
    const fileIds = items.filter((i) => i.itemType === 'file').map((i) => i.id);
    const folderIds = items.filter((i) => i.itemType === 'folder').map((i) => i.id);
    const archiveName = items.length === 1 ? items[0].name : 'nexavault-selection';

    const res = await fetch('/api/files/download-zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileIds, folderIds, archiveName }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${archiveName}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleUndo = useCallback(async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    if (last.type === 'rename') {
      await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          last.itemType === 'folder'
            ? { action: 'RENAME_FOLDER', folderId: last.id, name: last.oldName }
            : { action: 'RENAME_FILE', fileId: last.id, name: last.oldName }
        ),
      });
      if (onRefresh) onRefresh();
    } else if (last.type === 'move') {
      await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'MOVE_ITEMS',
          fileIds: last.fileIds,
          folderIds: last.folderIds,
          targetFolderId: last.fromFolderId,
        }),
      });
      if (onRefresh) onRefresh();
    }
  }, [undoStack, onRefresh]);

  const handleCreateTextFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTextName.trim()) return;
    const res = await fetch('/api/drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'CREATE_TEXT_FILE',
        name: newTextName.trim(),
        content: '',
        folderId: currentFolderId,
      }),
    });
    if (res.ok) {
      setShowNewTextModal(false);
      setNewTextName('New Text Document.txt');
      if (onRefresh) onRefresh();
    }
  };

  // Rename submission
  const startRename = useCallback((item: ExplorerItem) => {
    setRenameTarget(item);
    setRenameValue(item.name);
  }, []);

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim() || isRenaming) return;
    setIsRenaming(true);
    try {
      const action = renameTarget.itemType === 'folder' ? 'RENAME_FOLDER' : 'RENAME_FILE';
      const payload =
        renameTarget.itemType === 'folder'
          ? { action, folderId: renameTarget.id, name: renameValue.trim() }
          : { action, fileId: renameTarget.id, name: renameValue.trim() };

      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const trimmed = renameValue.trim();
        setUndoStack((prev) => [
          ...prev,
          {
            type: 'rename',
            itemType: renameTarget.itemType,
            id: renameTarget.id,
            oldName: renameTarget.name,
            newName: trimmed,
          },
        ]);
        onRenameItem(renameTarget.itemType, { ...renameTarget.raw, name: trimmed });
        if (onRefresh) onRefresh();
        setRenameTarget(null);
      }
    } finally {
      setIsRenaming(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
          setOpenMenu(null);
          setContextMenu(null);
        }
        return;
      }

      if (e.key === 'Escape') {
        setOpenMenu(null);
        setContextMenu(null);
        setBgContextMenu(null);
        setSelectedKeys([]);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && undoStack.length > 0) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedKeys(paginatedItems.map(itemKey));
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedItems.length > 0) {
        e.preventDefault();
        handleCopyOrCut('copy');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && selectedItems.length > 0) {
        e.preventDefault();
        handleCopyOrCut('cut');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboard) {
        e.preventDefault();
        handlePaste();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onOpenCreateFolderModal();
        return;
      }

      if (e.key === 'F2' && primarySelected) {
        e.preventDefault();
        startRename(primarySelected);
        return;
      }

      if (e.key === 'Delete' && primarySelected) {
        e.preventDefault();
        onDeleteItem(primarySelected.itemType, primarySelected.raw);
        return;
      }

      if (e.key === 'Enter' && primarySelected) {
        e.preventDefault();
        handleOpenItem(primarySelected);
        return;
      }

      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
        return;
      }

      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
        return;
      }

      if ((e.altKey && e.key === 'ArrowUp') || e.key === 'Backspace') {
        e.preventDefault();
        handleUpFolder();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    paginatedItems,
    selectedItems,
    primarySelected,
    clipboard,
    handleCopyOrCut,
    handlePaste,
    handleOpenItem,
    handleBack,
    handleForward,
    handleUpFolder,
    onDeleteItem,
    onOpenCreateFolderModal,
    startRename,
  ]);

  // Context menu opener clamped to viewport
  const openContextMenu = (e: React.MouseEvent, item: ExplorerItem) => {
    e.preventDefault();
    e.stopPropagation();
    const key = itemKey(item);
    if (!selectedKeys.includes(key)) {
      setSelectedKeys([key]);
      setLastSelectedKey(key);
    }
    const menuWidth = 220;
    const menuHeight = 360;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({ x: Math.max(8, x), y: Math.max(8, y), item });
    setOpenMenu(null);
  };

  const toggleColumnSort = (field: ExplorerSortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'name' || field === 'type');
    }
  };

  const currentFolderName =
    breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].name : 'My Files';

  const totalVisibleSize = useMemo(
    () => sortedItems.reduce((acc, i) => acc + i.size, 0),
    [sortedItems]
  );

  // Drag & Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropUploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex flex-col h-full bg-[var(--nv-surface)] text-[var(--nv-text)] relative select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => {
        setContextMenu(null);
        setBgContextMenu(null);
        setOpenMenu(null);
      }}
    >
      {/* Hidden Folder Upload Input */}
      <input
        ref={folderUploadInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is supported in Chromium/Edge/Firefox
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDropUploadFiles(e.target.files);
          }
        }}
      />

      {/* Drag & Drop Upload Overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-[#635BFF]/10 backdrop-blur-xs border-2 border-dashed border-[#635BFF] m-3 rounded-xl flex items-center justify-center pointer-events-none">
          <div className="bg-[var(--nv-surface)] border border-[var(--nv-border)] px-6 py-5 rounded-xl shadow-lg text-center space-y-1.5">
            <UploadCloud className="w-8 h-8 text-[#635BFF] mx-auto" />
            <p className="text-sm font-semibold text-[var(--nv-text)]">
              Drop files here to upload to NexaVault
            </p>
            <p className="text-xs text-[var(--nv-text-muted)]">
              Destination: <span className="font-medium text-[var(--nv-text)]">{currentFolderName}</span>
            </p>
          </div>
        </div>
      )}

      {/* 1. ADDRESS / BREADCRUMB BAR + SEARCH */}
      <div className="px-3 py-2 border-b border-[var(--nv-border)] bg-[var(--nv-surface-2)]/60 flex flex-wrap items-center gap-2 shrink-0">
        {/* Back / Forward / Up / Refresh */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleBack}
            disabled={navIndex <= 0}
            title="Back (Alt + Left)"
            aria-label="Back"
            className="p-1.5 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={handleForward}
            disabled={navIndex >= navHistory.length - 1}
            title="Forward (Alt + Right)"
            aria-label="Forward"
            className="p-1.5 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={handleUpFolder}
            disabled={currentFolderId === null}
            title="Up one folder (Alt + Up)"
            aria-label="Up one folder"
            className="p-1.5 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            onClick={() => onRefresh && onRefresh()}
            title="Refresh"
            aria-label="Refresh"
            className="p-1.5 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface)] transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Clickable Address / Breadcrumb Bar */}
        <nav
          aria-label="Folder Address"
          className="flex-1 min-w-[200px] h-8 px-2.5 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-md flex items-center gap-1 overflow-x-auto text-xs"
        >
          <button
            onClick={() => navigateWithHistory(null)}
            className={clsx(
              'px-1.5 py-0.5 rounded hover:bg-[var(--nv-surface-2)] transition shrink-0 font-medium',
              currentFolderId === null ? 'text-[var(--nv-text)]' : 'text-[var(--nv-text-muted)]'
            )}
          >
            My Files
          </button>
          {breadcrumbs.map((bc, idx) => (
            <React.Fragment key={bc.id || idx}>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--nv-text-muted)] shrink-0" />
              <button
                onClick={() => bc.id !== 'recent' && bc.id !== 'favorites' && navigateWithHistory(bc.id)}
                className={clsx(
                  'px-1.5 py-0.5 rounded hover:bg-[var(--nv-surface-2)] transition truncate max-w-[160px]',
                  idx === breadcrumbs.length - 1
                    ? 'text-[var(--nv-text)] font-medium'
                    : 'text-[var(--nv-text-muted)]'
                )}
              >
                {bc.name}
              </button>
            </React.Fragment>
          ))}
        </nav>

        {/* Explorer Search Field */}
        <div className="w-full sm:w-64 relative">
          <Search className="w-3.5 h-3.5 text-[var(--nv-text-muted)] absolute left-2.5 top-2.5 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={`Search ${currentFolderName}`}
            aria-label={`Search ${currentFolderName}`}
            className="w-full h-8 pl-8 pr-7 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-md text-xs text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] focus:outline-none focus:border-[#635BFF] transition"
          />
          {localSearch && (
            <button
              onClick={() => setLocalSearch('')}
              aria-label="Clear folder search"
              className="absolute right-2 top-2 text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. WINDOWS 11 COMMAND TOOLBAR */}
      <div
        className="px-3 py-1.5 border-b border-[var(--nv-border)] bg-[var(--nv-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* NEW Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'new' ? null : 'new')}
              className="h-8 px-2.5 rounded-md flex items-center gap-1.5 text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] border border-transparent hover:border-[var(--nv-border)] transition"
            >
              <span className="w-4 h-4 rounded-full bg-[#635BFF] text-white flex items-center justify-center">
                <Plus className="w-3 h-3" />
              </span>
              <span>New</span>
              <ChevronDown className="w-3 h-3 text-[var(--nv-text-muted)]" />
            </button>
            {openMenu === 'new' && (
              <div className="absolute left-0 mt-1 w-48 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 z-30 text-xs">
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenCreateFolderModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left"
                >
                  <FolderPlus className="w-4 h-4 text-amber-500" />
                  <span>New Folder</span>
                </button>
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    setShowNewTextModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left"
                >
                  <FilePlus className="w-4 h-4 text-slate-500" />
                  <span>Text Document</span>
                </button>
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenUploadModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left"
                >
                  <UploadCloud className="w-4 h-4 text-[#635BFF]" />
                  <span>Upload Files</span>
                </button>
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    folderUploadInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left"
                >
                  <FolderOpen className="w-4 h-4 text-sky-500" />
                  <span>Upload Folder</span>
                </button>
                {onOpenNewNote && (
                  <button
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenNewNote();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left border-t border-[var(--nv-border)] mt-1 pt-1.5"
                  >
                    <FileEdit className="w-4 h-4 text-emerald-500" />
                    <span>New Note</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-[var(--nv-border)] mx-1" />

          {/* Context-sensitive File Operations */}
          <button
            onClick={() => handleCopyOrCut('cut')}
            disabled={selectedItems.length === 0}
            title="Cut (Ctrl + X)"
            aria-label="Cut"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Scissors className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleCopyOrCut('copy')}
            disabled={selectedItems.length === 0}
            title="Copy (Ctrl + C)"
            aria-label="Copy"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            onClick={handlePaste}
            disabled={!clipboard || isPasting}
            title={clipboard ? `Paste ${clipboard.count} item(s) (Ctrl + V)` : 'Paste'}
            aria-label="Paste"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition relative"
          >
            <ClipboardPaste className="w-4 h-4" />
            {clipboard && (
              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#635BFF] text-white text-[9px] flex items-center justify-center font-bold">
                {clipboard.count}
              </span>
            )}
          </button>
          <button
            onClick={() => primarySelected && startRename(primarySelected)}
            disabled={selectedItems.length !== 1}
            title="Rename (F2)"
            aria-label="Rename"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => primarySelected && onShareItem(primarySelected.itemType, primarySelected.raw)}
            disabled={selectedItems.length !== 1}
            title="Share"
            aria-label="Share"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => primarySelected && onDeleteItem(primarySelected.itemType, primarySelected.raw)}
            disabled={selectedItems.length === 0}
            title="Delete (Del)"
            aria-label="Delete"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:text-[#F04438] hover:bg-[#F04438]/10 disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleDownloadZip(selectedItems)}
            disabled={selectedItems.length === 0}
            title="Download as ZIP"
            aria-label="Download as ZIP"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl + Z)"
            aria-label="Undo"
            className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] disabled:opacity-35 disabled:pointer-events-none transition"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-[var(--nv-border)] mx-1" />

          {/* SORT Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'sort' ? null : 'sort')}
              className="h-8 px-2.5 rounded-md flex items-center gap-1.5 text-xs font-medium text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] transition"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort</span>
              <ChevronDown className="w-3 h-3 text-[var(--nv-text-muted)]" />
            </button>
            {openMenu === 'sort' && (
              <div className="absolute left-0 mt-1 w-48 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 z-30 text-xs">
                {(
                  [
                    ['name', 'Name'],
                    ['updatedAt', 'Date modified'],
                    ['createdAt', 'Date created'],
                    ['type', 'Type'],
                    ['size', 'Size'],
                  ] as Array<[ExplorerSortField, string]>
                ).map(([field, label]) => (
                  <button
                    key={field}
                    onClick={() => {
                      toggleColumnSort(field);
                      setOpenMenu(null);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] text-left"
                  >
                    <span>{label}</span>
                    {sortField === field && <Check className="w-3.5 h-3.5 text-[#635BFF]" />}
                  </button>
                ))}
                <div className="border-t border-[var(--nv-border)] my-1" />
                <button
                  onClick={() => {
                    setSortAsc(true);
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                >
                  <span>Ascending</span>
                  {sortAsc && <Check className="w-3.5 h-3.5 text-[#635BFF]" />}
                </button>
                <button
                  onClick={() => {
                    setSortAsc(false);
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                >
                  <span>Descending</span>
                  {!sortAsc && <Check className="w-3.5 h-3.5 text-[#635BFF]" />}
                </button>
              </div>
            )}
          </div>

          {/* VIEW Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}
              className="h-8 px-2.5 rounded-md flex items-center gap-1.5 text-xs font-medium text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] transition"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>View</span>
              <ChevronDown className="w-3 h-3 text-[var(--nv-text-muted)]" />
            </button>
            {openMenu === 'view' && (
              <div className="absolute left-0 mt-1 w-48 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 z-30 text-xs">
                {(
                  [
                    ['details', 'Details'],
                    ['list', 'List'],
                    ['medium', 'Medium icons'],
                    ['large', 'Large icons'],
                    ['xlarge', 'Extra large icons'],
                  ] as Array<[ExplorerViewMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() => changeExplorerView(mode)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                  >
                    <span>{label}</span>
                    {explorerView === mode && <Check className="w-3.5 h-3.5 text-[#635BFF]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* MORE OPTIONS (...) */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
              title="See more"
              aria-label="More options"
              className="h-8 px-2 rounded-md text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] transition"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {openMenu === 'more' && (
              <div className="absolute left-0 mt-1 w-52 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 z-30 text-xs">
                <button
                  onClick={() => {
                    setSelectedKeys(paginatedItems.map(itemKey));
                    setOpenMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                >
                  Select all
                </button>
                <button
                  onClick={() => {
                    const current = new Set(selectedKeys);
                    setSelectedKeys(paginatedItems.map(itemKey).filter((k) => !current.has(k)));
                    setOpenMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                >
                  Invert selection
                </button>
                <div className="border-t border-[var(--nv-border)] my-1" />
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--nv-text-muted)]">
                  Group by
                </div>
                {(
                  [
                    ['date', 'Date modified'],
                    ['type', 'File type'],
                    ['name', 'Name'],
                    ['size', 'Size'],
                    ['none', '(None)'],
                  ] as Array<[ExplorerGroupBy, string]>
                ).map(([g, label]) => (
                  <button
                    key={g}
                    onClick={() => {
                      setGroupBy(g);
                      setOpenMenu(null);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
                  >
                    <span>{label}</span>
                    {groupBy === g && <Check className="w-3.5 h-3.5 text-[#635BFF]" />}
                  </button>
                ))}
                <div className="border-t border-[var(--nv-border)] my-1" />
                <button
                  onClick={() => {
                    setOpenMenu(null);
                    if (primarySelected) setPropertiesItem(primarySelected);
                  }}
                  disabled={!primarySelected}
                  className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] disabled:opacity-40"
                >
                  Properties
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Details Pane Toggle */}
        <button
          onClick={() => setShowDetailsPane((v) => !v)}
          className={clsx(
            'h-8 px-2.5 rounded-md flex items-center gap-1.5 text-xs font-medium transition border',
            showDetailsPane
              ? 'bg-[var(--nv-accent-soft)] text-[var(--nv-accent-text)] border-[#635BFF]/30'
              : 'text-[var(--nv-text-secondary)] border-transparent hover:bg-[var(--nv-surface-2)]'
          )}
          title="Toggle Details Pane"
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Details</span>
        </button>
      </div>

      {/* 3. MAIN CONTENT + OPTIONAL DETAILS PANE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div
          className="flex-1 overflow-y-auto px-3 py-2"
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu(null);
            setOpenMenu(null);
            const x = Math.min(e.clientX, window.innerWidth - 220);
            const y = Math.min(e.clientY, window.innerHeight - 300);
            setBgContextMenu({ x: Math.max(8, x), y: Math.max(8, y) });
          }}
        >
          {sortedItems.length === 0 ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-8 space-y-2.5">
              <FolderOpen className="w-10 h-10 text-[var(--nv-text-muted)] opacity-60" />
              <p className="text-sm font-medium text-[var(--nv-text)]">
                {localSearch ? `No items match "${localSearch}"` : 'This folder is empty.'}
              </p>
              <p className="text-xs text-[var(--nv-text-muted)]">
                Drag and drop files here, or use New → Upload Files.
              </p>
            </div>
          ) : explorerView === 'details' ? (
            /* DETAILS VIEW (WINDOWS 11 FILE EXPLORER TABLE) */
            <div className="w-full">
              {/* Sticky Column Headers */}
              <div className="grid grid-cols-12 items-center px-2 py-1.5 text-[11px] font-medium text-[var(--nv-text-muted)] border-b border-[var(--nv-border)] sticky top-0 bg-[var(--nv-surface)] z-10">
                <div className="col-span-6 sm:col-span-6 flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    aria-label="Select all items"
                    checked={
                      paginatedItems.length > 0 && selectedKeys.length === paginatedItems.length
                    }
                    onChange={(e) =>
                      setSelectedKeys(e.target.checked ? paginatedItems.map(itemKey) : [])
                    }
                    className="w-3.5 h-3.5 rounded border-[var(--nv-border-strong)] accent-[#635BFF] cursor-pointer"
                  />
                  <button
                    onClick={() => toggleColumnSort('name')}
                    className="flex items-center gap-1 hover:text-[var(--nv-text)] transition truncate"
                  >
                    <span>Name</span>
                    {sortField === 'name' &&
                      (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                  </button>
                </div>

                <button
                  onClick={() => toggleColumnSort('updatedAt')}
                  className="hidden sm:flex col-span-3 items-center gap-1 hover:text-[var(--nv-text)] transition text-left"
                >
                  <span>Date modified</span>
                  {sortField === 'updatedAt' &&
                    (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                </button>

                <button
                  onClick={() => toggleColumnSort('type')}
                  className="col-span-4 sm:col-span-2 flex items-center gap-1 hover:text-[var(--nv-text)] transition text-left"
                >
                  <span>Type</span>
                  {sortField === 'type' &&
                    (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                </button>

                <button
                  onClick={() => toggleColumnSort('size')}
                  className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1 hover:text-[var(--nv-text)] transition"
                >
                  <span>Size</span>
                  {sortField === 'size' &&
                    (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                </button>
              </div>

              {/* Grouped Rows */}
              <div className="divide-y divide-transparent space-y-2 mt-1">
                {groupedSections.map((section) => {
                  const isCollapsed = collapsedGroups[section.label];
                  return (
                    <div key={section.label}>
                      {groupBy !== 'none' && (
                        <button
                          onClick={() =>
                            setCollapsedGroups((prev) => ({
                              ...prev,
                              [section.label]: !prev[section.label],
                            }))
                          }
                          className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-[#635BFF] hover:bg-[var(--nv-surface-2)] rounded-md transition"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{section.label}</span>
                          <span className="text-[11px] font-normal text-[var(--nv-text-muted)]">
                            ({section.items.length})
                          </span>
                          <div className="flex-1 h-px bg-[var(--nv-border)] ml-1" />
                        </button>
                      )}

                      {!isCollapsed && (
                        <div className="space-y-0.5 mt-0.5">
                          {section.items.map((item) => {
                            const key = itemKey(item);
                            const isSelected = selectedKeys.includes(key);
                            const isCut =
                              clipboard?.mode === 'cut' &&
                              (clipboard.fileIds.includes(item.id) ||
                                clipboard.folderIds.includes(item.id));

                            return (
                              <div
                                key={key}
                                onClick={(e) => handleSelectItem(e, item)}
                                onDoubleClick={() => handleOpenItem(item)}
                                onContextMenu={(e) => openContextMenu(e, item)}
                                className={clsx(
                                  'grid grid-cols-12 items-center px-2 py-1.5 rounded-md text-xs cursor-default transition-colors group',
                                  isSelected
                                    ? 'bg-[var(--nv-accent-soft)] text-[var(--nv-text)]'
                                    : 'hover:bg-[var(--nv-surface-2)]/80 text-[var(--nv-text)]',
                                  isCut && 'opacity-50'
                                )}
                              >
                                <div className="col-span-6 sm:col-span-6 flex items-center gap-2.5 min-w-0 pr-2">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}}
                                    onClick={(e) => handleSelectItem(e, item)}
                                    aria-label={`Select ${item.name}`}
                                    className={clsx(
                                      'w-3.5 h-3.5 rounded border-[var(--nv-border-strong)] accent-[#635BFF] cursor-pointer transition-opacity',
                                      isSelected
                                        ? 'opacity-100'
                                        : 'opacity-0 group-hover:opacity-100'
                                    )}
                                  />
                                  <span className="shrink-0">
                                    {getExplorerIcon({
                                      type: item.itemType,
                                      mimeType: item.mimeType,
                                      extension: item.extension,
                                      name: item.name,
                                    })}
                                  </span>
                                  <span className="truncate font-normal">{item.name}</span>
                                  {item.isFavorite && (
                                    <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                                  )}
                                </div>

                                <div className="hidden sm:block col-span-3 text-[var(--nv-text-muted)] truncate pr-2">
                                  {formatExplorerDate(item.updatedAt || item.createdAt)}
                                </div>

                                <div className="col-span-4 sm:col-span-2 text-[var(--nv-text-muted)] truncate pr-2">
                                  {item.itemType === 'folder'
                                    ? 'File folder'
                                    : getHumanFileType(item)}
                                </div>

                                <div className="col-span-2 sm:col-span-1 text-right text-[var(--nv-text-muted)] tabular-nums">
                                  {item.itemType === 'folder' ? '' : formatFileSize(item.size)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : explorerView === 'list' ? (
            /* COMPACT LIST VIEW */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
              {paginatedItems.map((item) => {
                const key = itemKey(item);
                const isSelected = selectedKeys.includes(key);
                return (
                  <div
                    key={key}
                    onClick={(e) => handleSelectItem(e, item)}
                    onDoubleClick={() => handleOpenItem(item)}
                    onContextMenu={(e) => openContextMenu(e, item)}
                    className={clsx(
                      'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs cursor-default',
                      isSelected ? 'bg-[var(--nv-accent-soft)]' : 'hover:bg-[var(--nv-surface-2)]'
                    )}
                  >
                    {getExplorerIcon({
                      type: item.itemType,
                      mimeType: item.mimeType,
                      extension: item.extension,
                      name: item.name,
                    })}
                    <span className="truncate flex-1">{item.name}</span>
                    {item.isFavorite && <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />}
                  </div>
                );
              })}
            </div>
          ) : (
            /* MEDIUM / LARGE / EXTRA LARGE ICON VIEWS */
            <div
              className={clsx(
                'grid gap-3 py-2',
                explorerView === 'medium' && 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8',
                explorerView === 'large' && 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6',
                explorerView === 'xlarge' && 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              )}
            >
              {paginatedItems.map((item) => {
                const key = itemKey(item);
                const isSelected = selectedKeys.includes(key);
                const isImage = item.itemType === 'file' && item.mimeType?.startsWith('image/');
                const boxH =
                  explorerView === 'xlarge'
                    ? 'h-32'
                    : explorerView === 'large'
                    ? 'h-24'
                    : 'h-16';
                const iconSize =
                  explorerView === 'xlarge'
                    ? 'w-12 h-12'
                    : explorerView === 'large'
                    ? 'w-10 h-10'
                    : 'w-8 h-8';

                return (
                  <div
                    key={key}
                    onClick={(e) => handleSelectItem(e, item)}
                    onDoubleClick={() => handleOpenItem(item)}
                    onContextMenu={(e) => openContextMenu(e, item)}
                    className={clsx(
                      'p-2.5 rounded-lg flex flex-col items-center text-center gap-2 cursor-default transition',
                      isSelected
                        ? 'bg-[var(--nv-accent-soft)] ring-1 ring-[#635BFF]/40'
                        : 'hover:bg-[var(--nv-surface-2)]'
                    )}
                  >
                    <div className={clsx('w-full flex items-center justify-center overflow-hidden rounded-md', boxH)}>
                      {isImage ? (
                        <img
                          src={`/api/files/${item.id}/preview`}
                          alt={item.name}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain rounded"
                        />
                      ) : (
                        getExplorerIcon(
                          {
                            type: item.itemType,
                            mimeType: item.mimeType,
                            extension: item.extension,
                            name: item.name,
                          },
                          iconSize
                        )
                      )}
                    </div>
                    <p className="text-xs text-[var(--nv-text)] line-clamp-2 break-all w-full">
                      {item.name}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-4 pt-3 border-t border-[var(--nv-border)] flex items-center justify-between text-xs text-[var(--nv-text-muted)]">
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  className="px-2.5 py-1 rounded border border-[var(--nv-border)] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-[var(--nv-border)] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* OPTIONAL RIGHT DETAILS PANE */}
        {showDetailsPane && (
          <aside className="w-72 border-l border-[var(--nv-border)] bg-[var(--nv-surface-2)]/50 p-4 overflow-y-auto shrink-0 space-y-4 hidden md:block">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--nv-text-muted)]">
                Details
              </h3>
              <button
                onClick={() => setShowDetailsPane(false)}
                className="p-1 rounded hover:bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {primarySelected ? (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-[var(--nv-surface)] border border-[var(--nv-border)] flex flex-col items-center text-center gap-2">
                  {getExplorerIcon(
                    {
                      type: primarySelected.itemType,
                      mimeType: primarySelected.mimeType,
                      extension: primarySelected.extension,
                      name: primarySelected.name,
                    },
                    'w-10 h-10'
                  )}
                  <p className="font-semibold text-[var(--nv-text)] break-all">{primarySelected.name}</p>
                  <p className="text-[11px] text-[var(--nv-text-muted)]">
                    {primarySelected.itemType === 'folder'
                      ? 'File folder'
                      : getHumanFileType(primarySelected)}
                  </p>
                </div>

                <dl className="space-y-2.5">
                  <div>
                    <dt className="text-[11px] text-[var(--nv-text-muted)]">Size</dt>
                    <dd className="font-medium text-[var(--nv-text)]">
                      {primarySelected.itemType === 'folder'
                        ? '—'
                        : formatFileSize(primarySelected.size)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--nv-text-muted)]">Date modified</dt>
                    <dd className="font-medium text-[var(--nv-text)]">
                      {formatExplorerDate(primarySelected.updatedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--nv-text-muted)]">Date created</dt>
                    <dd className="font-medium text-[var(--nv-text)]">
                      {formatExplorerDate(primarySelected.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--nv-text-muted)]">Location</dt>
                    <dd className="font-medium text-[var(--nv-text)]">{currentFolderName}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--nv-text-muted)]">Favourites</dt>
                    <dd className="font-medium text-[var(--nv-text)]">
                      {primarySelected.isFavorite ? 'Starred' : 'Not starred'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="text-xs text-[var(--nv-text-muted)]">
                Select a file or folder to inspect its properties and metadata.
              </p>
            )}
          </aside>
        )}
      </div>

      {/* 4. WINDOWS 11 STATUS BAR */}
      <div className="px-3 py-1.5 border-t border-[var(--nv-border)] bg-[var(--nv-surface-2)]/60 flex items-center justify-between text-[11px] text-[var(--nv-text-muted)] shrink-0">
        <div className="flex items-center gap-3">
          <span>{sortedItems.length} items</span>
          {selectedItems.length > 0 && (
            <>
              <span>|</span>
              <span className="text-[var(--nv-text)] font-medium">
                {selectedItems.length} item{selectedItems.length > 1 ? 's' : ''} selected
              </span>
            </>
          )}
          {totalVisibleSize > 0 && (
            <>
              <span>|</span>
              <span>{formatFileSize(totalVisibleSize)}</span>
            </>
          )}
        </div>
        <div className="hidden sm:block">
          {clipboard ? `Clipboard: ${clipboard.count} item(s) (${clipboard.mode})` : 'NexaVault Explorer'}
        </div>
      </div>

      {/* 5. RIGHT-CLICK CONTEXT MENU */}
      {contextMenu && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <button
            onClick={() => {
              handleOpenItem(contextMenu.item);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] font-medium"
          >
            {contextMenu.item.itemType === 'folder' ? (
              <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#635BFF]" />
            )}
            <span>{contextMenu.item.itemType === 'folder' ? 'Open' : 'Preview'}</span>
          </button>

          {contextMenu.item.itemType === 'file' ? (
            <button
              onClick={() => {
                onDownloadFile(contextMenu.item.raw);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <Download className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
              <span>Download</span>
            </button>
          ) : (
            <button
              onClick={() => {
                handleDownloadZip([contextMenu.item]);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <Download className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
              <span>Download as ZIP</span>
            </button>
          )}

          {contextMenu.item.itemType === 'file' && (
            <button
              onClick={() => {
                pinFileOffline(contextMenu.item.raw);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <CloudDownload className="w-3.5 h-3.5 text-sky-500" />
              <span>Make Available Offline</span>
            </button>
          )}

          <div className="border-t border-[var(--nv-border)] my-1" />

          <button
            onClick={() => {
              handleCopyOrCut('cut', [contextMenu.item]);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Scissors className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Cut</span>
          </button>

          <button
            onClick={() => {
              handleCopyOrCut('copy', [contextMenu.item]);
              toastInfo(`"${contextMenu.item.name}" copied to NexaVault clipboard. Press Ctrl+V in any NexaVault folder.`);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Copy (In NexaVault)</span>
          </button>

          {contextMenu.item.itemType === 'file' && isTextCopyable(contextMenu.item) && (
            <button
              onClick={async () => {
                const target = contextMenu.item;
                setContextMenu(null);
                const res = await copyTextFileContent(target);
                if (res.status === 'copied') toastSuccess(res.message);
                else toastError(res.message);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <FileText className="w-3.5 h-3.5 text-sky-500" />
              <span>Copy Text Content</span>
            </button>
          )}

          {contextMenu.item.itemType === 'file' && isImageCopyable(contextMenu.item) && (
            <button
              onClick={async () => {
                const target = contextMenu.item;
                setContextMenu(null);
                const res = await copyImageToSystemClipboard(target);
                if (res.status === 'copied') toastSuccess(res.message);
                else if (res.status === 'fallback') toastInfo(res.message);
                else toastError(res.message);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />
              <span>Copy Image</span>
            </button>
          )}

          <button
            onClick={() => {
              handleDuplicate([contextMenu.item]);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <CopyPlus className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Duplicate</span>
          </button>

          <button
            onClick={() => {
              setPickerModal({ mode: 'move', items: [contextMenu.item] });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <FolderInput className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Move to...</span>
          </button>

          <button
            onClick={() => {
              setPickerModal({ mode: 'copy', items: [contextMenu.item] });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Copy to...</span>
          </button>

          <button
            onClick={() => {
              startRename(contextMenu.item);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Edit2 className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Rename</span>
          </button>

          <button
            onClick={() => {
              onShareItem(contextMenu.item.itemType, contextMenu.item.raw);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
            <span>Share / WhatsApp...</span>
          </button>

          {contextMenu.item.itemType === 'file' && (
            <button
              onClick={async () => {
                const target = contextMenu.item;
                setContextMenu(null);
                const res = await shareFileNatively(target);
                if (res.status === 'shared') toastSuccess(res.message);
                else if (res.status === 'cancelled') toastInfo(res.message);
                else if (res.status === 'fallback') {
                  toastInfo(res.message);
                  onShareItem(target.itemType, target.raw);
                } else {
                  toastError(res.message);
                }
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#635BFF]" />
              <span>Share via Device...</span>
            </button>
          )}

          <button
            onClick={() => {
              onToggleFavorite(contextMenu.item.itemType, contextMenu.item.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Star className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {contextMenu.item.isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
            </span>
          </button>

          <div className="border-t border-[var(--nv-border)] my-1" />

          <button
            onClick={() => {
              setPropertiesItem(contextMenu.item);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Info className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Properties</span>
          </button>

          <button
            onClick={() => {
              onDeleteItem(contextMenu.item.itemType, contextMenu.item.raw);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[#F04438]/10 text-[#F04438]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* 6. RENAME MODAL */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onSubmit={submitRename}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-xl w-full max-w-sm p-5 space-y-4 shadow-[var(--nv-shadow-lg)]"
          >
            <h3 className="text-sm font-semibold text-[var(--nv-text)]">
              Rename {renameTarget.itemType === 'folder' ? 'Folder' : 'File'}
            </h3>
            <input
              type="text"
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-lg text-xs text-[var(--nv-text)] focus:outline-none focus:border-[#635BFF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-[var(--nv-text-muted)] hover:bg-[var(--nv-surface-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isRenaming || !renameValue.trim()}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#635BFF] text-white hover:bg-[#5249F5] disabled:opacity-50"
              >
                {isRenaming ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 7. PROPERTIES MODAL */}
      {propertiesItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPropertiesItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-xl w-full max-w-md p-5 space-y-4 shadow-[var(--nv-shadow-lg)] text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--nv-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                {getExplorerIcon(
                  {
                    type: propertiesItem.itemType,
                    mimeType: propertiesItem.mimeType,
                    extension: propertiesItem.extension,
                    name: propertiesItem.name,
                  },
                  'w-5 h-5'
                )}
                <h3 className="font-semibold text-[var(--nv-text)] truncate">
                  {propertiesItem.name} Properties
                </h3>
              </div>
              <button
                onClick={() => setPropertiesItem(null)}
                className="p-1 rounded hover:bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-3 gap-y-2.5">
              <dt className="text-[var(--nv-text-muted)]">Type:</dt>
              <dd className="col-span-2 text-[var(--nv-text)] font-medium">
                {propertiesItem.itemType === 'folder'
                  ? 'File folder'
                  : getHumanFileType(propertiesItem)}
              </dd>

              <dt className="text-[var(--nv-text-muted)]">Location:</dt>
              <dd className="col-span-2 text-[var(--nv-text)]">{currentFolderName}</dd>

              <dt className="text-[var(--nv-text-muted)]">Size:</dt>
              <dd className="col-span-2 text-[var(--nv-text)]">
                {propertiesItem.itemType === 'folder'
                  ? 'Folder'
                  : `${formatFileSize(propertiesItem.size)} (${propertiesItem.size.toLocaleString()} bytes)`}
              </dd>

              <dt className="text-[var(--nv-text-muted)]">Created:</dt>
              <dd className="col-span-2 text-[var(--nv-text)]">
                {formatExplorerDate(propertiesItem.createdAt)}
              </dd>

              <dt className="text-[var(--nv-text-muted)]">Modified:</dt>
              <dd className="col-span-2 text-[var(--nv-text)]">
                {formatExplorerDate(propertiesItem.updatedAt)}
              </dd>

              <dt className="text-[var(--nv-text-muted)]">Starred:</dt>
              <dd className="col-span-2 text-[var(--nv-text)]">
                {propertiesItem.isFavorite ? 'Yes' : 'No'}
              </dd>
            </dl>

            <div className="pt-3 border-t border-[var(--nv-border)] flex justify-end">
              <button
                onClick={() => setPropertiesItem(null)}
                className="px-4 py-1.5 rounded-lg bg-[#635BFF] text-white font-medium hover:bg-[#5249F5]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. BACKGROUND RIGHT-CLICK MENU */}
      {bgContextMenu && (
        <div
          style={{ left: bgContextMenu.x, top: bgContextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-lg shadow-[var(--nv-shadow-lg)] p-1 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <button
            onClick={() => {
              setBgContextMenu(null);
              onOpenCreateFolderModal();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-500" />
            <span>New Folder</span>
          </button>
          <button
            onClick={() => {
              setBgContextMenu(null);
              setShowNewTextModal(true);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <FilePlus className="w-3.5 h-3.5 text-slate-500" />
            <span>New Text Document</span>
          </button>
          <button
            onClick={() => {
              setBgContextMenu(null);
              onOpenUploadModal();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <UploadCloud className="w-3.5 h-3.5 text-[#635BFF]" />
            <span>Upload Files</span>
          </button>
          <button
            onClick={() => {
              setBgContextMenu(null);
              folderUploadInputRef.current?.click();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <FolderOpen className="w-3.5 h-3.5 text-sky-500" />
            <span>Upload Folder</span>
          </button>
          <div className="border-t border-[var(--nv-border)] my-1" />
          <button
            disabled={!clipboard || isPasting}
            onClick={() => {
              setBgContextMenu(null);
              handlePaste();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)] disabled:opacity-40"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Paste</span>
          </button>
          <button
            onClick={() => {
              setBgContextMenu(null);
              setSelectedKeys(paginatedItems.map(itemKey));
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <Check className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Select All</span>
          </button>
          <button
            onClick={() => {
              setBgContextMenu(null);
              if (onRefresh) onRefresh();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[var(--nv-surface-2)]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
            <span>Refresh</span>
          </button>
        </div>
      )}

      {/* 9. NEW TEXT DOCUMENT MODAL */}
      {showNewTextModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowNewTextModal(false)}
        >
          <form
            onSubmit={handleCreateTextFile}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-xl w-full max-w-sm p-5 space-y-4 shadow-[var(--nv-shadow-lg)]"
          >
            <h3 className="text-sm font-semibold text-[var(--nv-text)]">New Text Document</h3>
            <input
              type="text"
              autoFocus
              required
              value={newTextName}
              onChange={(e) => setNewTextName(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-lg text-xs text-[var(--nv-text)] focus:outline-none focus:border-[#635BFF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewTextModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-[var(--nv-text-muted)] hover:bg-[var(--nv-surface-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#635BFF] text-white hover:bg-[#5249F5]"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 10. MOVE TO / COPY TO FOLDER PICKER */}
      <FolderPickerModal
        isOpen={Boolean(pickerModal)}
        mode={pickerModal?.mode || 'move'}
        itemCount={pickerModal?.items.length || 0}
        excludeFolderIds={
          pickerModal?.items.filter((i) => i.itemType === 'folder').map((i) => i.id) || []
        }
        onClose={() => setPickerModal(null)}
        onConfirm={async (targetFolderId) => {
          if (!pickerModal) return;
          const fileIds = pickerModal.items.filter((i) => i.itemType === 'file').map((i) => i.id);
          const folderIds = pickerModal.items.filter((i) => i.itemType === 'folder').map((i) => i.id);
          if (pickerModal.mode === 'move') {
            const res = await fetch('/api/drive', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'MOVE_ITEMS',
                fileIds,
                folderIds,
                targetFolderId,
              }),
            });
            if (res.ok) {
              setUndoStack((prev) => [
                ...prev,
                { type: 'move', fileIds, folderIds, fromFolderId: currentFolderId, toFolderId: targetFolderId },
              ]);
            }
          } else {
            await fetch('/api/drive', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'COPY_ITEMS',
                fileIds,
                folderIds,
                targetFolderId,
              }),
            });
          }
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
};
