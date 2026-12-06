'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  Menu,
  Plus,
  UploadCloud,
  FolderPlus,
  FileEdit,
  KeyRound,
  Sun,
  Moon,
  HelpCircle,
  Settings,
  LogOut,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { OfflineIndicator } from '@/components/offline/OfflineIndicator';
import { useTheme } from '@/components/theme/ThemeProvider';
import { NavTab } from './Sidebar';

const TAB_LABELS: Record<NavTab, string> = {
  home: 'Overview',
  files: 'My Files',
  notes: 'Notes',
  photos: 'Photos & Media',
  albums: 'Albums',
  recent: 'Recent',
  favorites: 'Starred',
  shared: 'Shared With Me',
  trash: 'Trash',
  admin: 'Admin Console',
  'vault-all': 'SecureVault — All Items',
  'vault-logins': 'SecureVault — Passwords',
  'vault-cards': 'SecureVault — Payment Cards',
  'vault-identities': 'SecureVault — Identities',
  'vault-notes': 'SecureVault — Secure Notes',
  'vault-authenticator': 'SecureVault — Authenticator',
  'vault-secrets': 'SecureVault — Developer Secrets',
  'vault-security': 'SecureVault — Security Center',
  'ai-brain': 'AI Brain',
  'doc-intelligence': 'Document Intelligence',
  'smart-organizer': 'Smart Organizer',
  recovery: 'Activity & Recovery',
};

interface NavbarProps {
  activeTab?: NavTab;
  user?: any;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  viewMode: 'grid' | 'list';
  setViewMode: (v: 'grid' | 'list') => void;
  categoryFilter: string;
  setCategoryFilter: (c: string) => void;
  onSearchSubmit: () => void;
  onOpenSyncModal?: () => void;
  onToggleMobileMenu?: () => void;
  onOpenUploadModal?: () => void;
  onOpenCreateFolderModal?: () => void;
  onOpenNewNote?: () => void;
  onOpenCreateVaultItemModal?: () => void;
  onOpenAccountSettings?: () => void;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab = 'home',
  user,
  searchQuery,
  setSearchQuery,
  viewMode,
  setViewMode,
  categoryFilter,
  setCategoryFilter,
  onSearchSubmit,
  onOpenSyncModal,
  onToggleMobileMenu,
  onOpenUploadModal,
  onOpenCreateFolderModal,
  onOpenNewNote,
  onOpenCreateVaultItemModal,
  onOpenAccountSettings,
  onLogout,
}) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showHelpPopover, setShowHelpPopover] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Global Cmd/Ctrl + K keyboard shortcut for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Search debouncing
  useEffect(() => {
    if (!searchQuery.trim()) return;
    const timer = setTimeout(() => {
      onSearchSubmit();
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, categoryFilter, onSearchSubmit]);

  const categories = [
    { id: 'all', label: 'All' },
    { id: 'images', label: 'Photos' },
    { id: 'videos', label: 'Videos' },
    { id: 'documents', label: 'Docs' },
    { id: 'audio', label: 'Audio' },
    { id: 'archives', label: 'Zip' },
  ];

  const showFileFilters =
    activeTab === 'home' ||
    activeTab === 'files' ||
    activeTab === 'recent' ||
    activeTab === 'favorites';

  return (
    <header className="h-16 border-b border-[var(--nv-border)] bg-[var(--nv-surface)]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 shrink-0">
      {/* Left: Mobile menu + Section Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] rounded-xl hover:bg-[var(--nv-surface-2)] transition"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="hidden sm:flex items-center gap-2 text-sm">
          <span className="text-[var(--nv-text-muted)] font-medium">NexaVault</span>
          <span className="text-[var(--nv-border-strong)]">/</span>
          <span className="font-semibold text-[var(--nv-text)] truncate max-w-[180px]">
            {TAB_LABELS[activeTab] || 'Overview'}
          </span>
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="flex-1 max-w-xl relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--nv-text-muted)] absolute left-3.5 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit()}
            placeholder="Search files, notes, folders..."
            aria-label="Global search"
            className="w-full pl-10 pr-16 py-2 bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl text-sm text-[var(--nv-text)] placeholder-[var(--nv-text-muted)] focus:outline-none focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/15 transition"
          />
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 p-0.5 rounded text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden md:inline-flex items-center gap-0.5 absolute right-3 px-1.5 py-0.5 text-[10px] font-mono text-[var(--nv-text-muted)] bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-md">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {/* Right: Category Filter, Quick Create, Sync, Theme, Help, Profile */}
      <div className="flex items-center gap-2">
        {showFileFilters && (
          <div className="hidden xl:flex items-center gap-1 bg-[var(--nv-surface-2)] p-1 border border-[var(--nv-border)] rounded-xl text-xs">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                className={clsx(
                  'px-2.5 py-1 rounded-lg font-medium transition-all',
                  categoryFilter === cat.id
                    ? 'bg-[#635BFF] text-white shadow-xs'
                    : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Quick Create */}
        <div className="relative">
          <button
            onClick={() => {
              setShowCreateMenu((v) => !v);
              setShowUserMenu(false);
              setShowHelpPopover(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#635BFF] hover:bg-[#5249F5] text-white text-xs font-semibold shadow-sm shadow-[#635BFF]/20 transition active:scale-[0.98]"
            aria-label="Quick create"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Create</span>
          </button>

          {showCreateMenu && (
            <div className="absolute right-0 mt-2 w-52 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl shadow-[var(--nv-shadow-lg)] p-1.5 z-40 space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
              {onOpenUploadModal && (
                <button
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenUploadModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
                >
                  <UploadCloud className="w-4 h-4 text-[#635BFF]" />
                  <span>Upload Files</span>
                </button>
              )}
              {onOpenCreateFolderModal && (
                <button
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenCreateFolderModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
                >
                  <FolderPlus className="w-4 h-4 text-amber-500" />
                  <span>Create Folder</span>
                </button>
              )}
              {onOpenNewNote && (
                <button
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenNewNote();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
                >
                  <FileEdit className="w-4 h-4 text-emerald-500" />
                  <span>New Note</span>
                </button>
              )}
              {onOpenCreateVaultItemModal && (
                <button
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenCreateVaultItemModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition border-t border-[var(--nv-border)] mt-1 pt-2"
                >
                  <KeyRound className="w-4 h-4 text-cyan-500" />
                  <span>Add Vault Secret</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Grid/List Toggle */}
        {showFileFilters && (
          <div className="hidden sm:flex items-center bg-[var(--nv-surface-2)] p-1 border border-[var(--nv-border)] rounded-xl">
            <button
              onClick={() => setViewMode('grid')}
              title="Grid View"
              aria-label="Grid View"
              className={clsx(
                'p-1.5 rounded-lg transition',
                viewMode === 'grid'
                  ? 'bg-[var(--nv-surface)] text-[var(--nv-text)] shadow-xs'
                  : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="List View"
              aria-label="List View"
              className={clsx(
                'p-1.5 rounded-lg transition',
                viewMode === 'list'
                  ? 'bg-[var(--nv-surface)] text-[var(--nv-text)] shadow-xs'
                  : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
              )}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Offline & Sync Indicator */}
        <OfflineIndicator onOpenSyncModal={onOpenSyncModal || (() => {})} />

        {/* Theme Switcher */}
        <button
          onClick={toggleTheme}
          title={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle color theme"
          className="p-2 rounded-xl border border-[var(--nv-border)] bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] transition"
        >
          {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Help & Shortcuts */}
        <div className="relative hidden md:block">
          <button
            onClick={() => {
              setShowHelpPopover((v) => !v);
              setShowCreateMenu(false);
              setShowUserMenu(false);
            }}
            title="Keyboard shortcuts & help"
            aria-label="Keyboard shortcuts and help"
            className="p-2 rounded-xl border border-[var(--nv-border)] bg-[var(--nv-surface-2)] text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] transition"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          {showHelpPopover && (
            <div className="absolute right-0 mt-2 w-64 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl shadow-[var(--nv-shadow-lg)] p-4 z-40 space-y-2.5 text-xs">
              <p className="font-semibold text-[var(--nv-text)]">Quick Shortcuts</p>
              <div className="flex justify-between text-[var(--nv-text-muted)]">
                <span>Focus search</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--nv-surface-2)] border border-[var(--nv-border)] font-mono text-[10px]">
                  Ctrl / ⌘ + K
                </kbd>
              </div>
              <div className="flex justify-between text-[var(--nv-text-muted)]">
                <span>Toggle theme</span>
                <span className="text-[11px]">Header Sun/Moon</span>
              </div>
              <p className="pt-2 border-t border-[var(--nv-border)] text-[11px] text-[var(--nv-text-muted)]">
                All SecureVault secrets are AES-256-GCM encrypted in your browser.
              </p>
            </div>
          )}
        </div>

        {/* User Avatar Menu */}
        {user && (
          <div className="relative">
            <button
              onClick={() => {
                setShowUserMenu((v) => !v);
                setShowCreateMenu(false);
                setShowHelpPopover(false);
              }}
              aria-label="User menu"
              className="w-8 h-8 rounded-full bg-[#635BFF] text-white font-semibold text-xs flex items-center justify-center ring-2 ring-[var(--nv-border)] hover:ring-[#635BFF]/60 transition"
            >
              {user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl shadow-[var(--nv-shadow-lg)] p-2 z-40 space-y-1">
                <div className="px-3 py-2 border-b border-[var(--nv-border)]">
                  <p className="text-xs font-semibold text-[var(--nv-text)] truncate">{user.name || 'User'}</p>
                  <p className="text-[11px] text-[var(--nv-text-muted)] truncate">{user.email}</p>
                </div>
                {onOpenAccountSettings && (
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onOpenAccountSettings();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
                  >
                    <Settings className="w-3.5 h-3.5 text-[var(--nv-text-muted)]" />
                    <span>Account Settings</span>
                  </button>
                )}
                {onLogout && (
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#F04438] hover:bg-[#F04438]/10 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
