'use client';

import React, { useState } from 'react';
import {
  Home,
  Folder,
  Image as ImageIcon,
  BookOpen,
  Clock,
  Star,
  Share2,
  Trash2,
  ShieldAlert,
  LogOut,
  Cloud,
  KeyRound,
  CreditCard,
  UserCheck,
  FileText,
  Code2,
  ShieldCheck,
  Lock,
  Brain,
  ScanText,
  FolderKanban,
  LifeBuoy,
  X,
  FileEdit,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { clsx } from 'clsx';
import { NexaVaultLogo } from '@/components/brand/NexaVaultLogo';

export type NavTab =
  | 'home'
  | 'files'
  | 'notes'
  | 'photos'
  | 'albums'
  | 'recent'
  | 'favorites'
  | 'shared'
  | 'trash'
  | 'admin'
  | 'vault-all'
  | 'vault-logins'
  | 'vault-cards'
  | 'vault-identities'
  | 'vault-notes'
  | 'vault-authenticator'
  | 'vault-secrets'
  | 'vault-security'
  | 'ai-brain'
  | 'doc-intelligence'
  | 'smart-organizer'
  | 'recovery';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  user: any;
  onOpenUploadModal: () => void;
  onOpenCreateFolderModal: () => void;
  onOpenCreateVaultItemModal?: () => void;
  onLogout: () => void;
  vaultUnlocked?: boolean;
  onOpenSyncModal?: () => void;
  onOpenAccountSettings?: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  user,
  onLogout,
  vaultUnlocked = false,
  onOpenAccountSettings,
  isOpenMobile = false,
  onCloseMobile,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const handleNavTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  const usedBytes = Math.max(0, Number(user?.usedStorageBytes) || 0);
  const quotaBytes = Math.max(1, Number(user?.storageQuotaBytes) || 10995116277760); // 10 TB
  const usedPercentage = Math.min(100, Math.max(0, Math.round((usedBytes / quotaBytes) * 100)));

  const formatSize = (bytes: number) => {
    const val = Math.max(0, Number(bytes) || 0);
    if (val === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(val) / Math.log(k)));
    return parseFloat((val / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const mainNavItems = [
    { id: 'home', label: 'Overview', icon: Home },
    { id: 'files', label: 'My Files', icon: Folder },
    { id: 'photos', label: 'Photos & Media', icon: ImageIcon },
    { id: 'albums', label: 'Albums', icon: BookOpen },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'favorites', label: 'Starred', icon: Star },
    { id: 'shared', label: 'Shared With Me', icon: Share2 },
  ];

  const productivityItems = [
    { id: 'notes', label: 'Notes', icon: FileEdit },
    { id: 'ai-brain', label: 'AI Brain', icon: Brain },
    { id: 'doc-intelligence', label: 'Doc Intelligence', icon: ScanText },
    { id: 'smart-organizer', label: 'Smart Organizer', icon: FolderKanban },
  ];

  const vaultNavItems = [
    { id: 'vault-security', label: 'Security Center', icon: ShieldCheck },
    { id: 'vault-all', label: 'All Vault Items', icon: KeyRound },
    { id: 'vault-logins', label: 'Passwords', icon: Lock },
    { id: 'vault-cards', label: 'Payment Cards', icon: CreditCard },
    { id: 'vault-identities', label: 'Identities', icon: UserCheck },
    { id: 'vault-notes', label: 'Secure Notes', icon: FileText },
    { id: 'vault-authenticator', label: 'Authenticator', icon: Clock },
    { id: 'vault-secrets', label: 'Developer Secrets', icon: Code2 },
  ];

  const renderNavButton = (
    id: string,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    badge?: React.ReactNode
  ) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        onClick={() => handleNavTab(id as NavTab)}
        title={isCollapsed ? label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={clsx(
          'w-full flex items-center gap-3 rounded-xl text-[13px] font-medium transition-all duration-150 group relative',
          isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2',
          isActive
            ? 'bg-[var(--nv-accent-soft)] text-[var(--nv-accent-text)] font-semibold'
            : 'text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] hover:text-[var(--nv-text)]'
        )}
      >
        <Icon
          className={clsx(
            'w-[17px] h-[17px] shrink-0 transition-colors',
            isActive
              ? 'text-[#635BFF]'
              : 'text-[var(--nv-text-muted)] group-hover:text-[var(--nv-text)]'
          )}
        />
        {!isCollapsed && <span className="truncate flex-1 text-left">{label}</span>}
        {!isCollapsed && badge}
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden animate-in fade-in duration-150"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={clsx(
          'fixed inset-y-0 left-0 z-50 md:relative flex flex-col h-full shrink-0 select-none',
          'bg-[var(--nv-surface)] border-r border-[var(--nv-border)] transition-all duration-200 ease-out',
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
          isCollapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {/* 1. Brand Header */}
        <div
          className={clsx(
            'h-16 px-4 flex items-center border-b border-[var(--nv-border)] shrink-0',
            isCollapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <NexaVaultLogo size="sm" showWordmark={!isCollapsed} subtitle={!isCollapsed ? 'Digital Vault' : undefined} />

          {/* Desktop Collapse Button */}
          {!isCollapsed && (
            <button
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden md:flex p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}

          {/* Mobile Close Button */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              aria-label="Close navigation sidebar"
              className="md:hidden p-1.5 text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] rounded-lg hover:bg-[var(--nv-surface-2)] transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {isCollapsed && (
          <div className="hidden md:flex justify-center py-2 border-b border-[var(--nv-border)]">
            <button
              onClick={() => setIsCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)] transition"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 2. Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5 min-h-0">
          {/* MAIN */}
          <div className="space-y-0.5">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nv-text-muted)] tracking-wider uppercase">
                Workspace
              </div>
            )}
            {mainNavItems.map((item) => renderNavButton(item.id, item.label, item.icon))}
          </div>

          {/* PRODUCTIVITY & AI */}
          <div className="space-y-0.5 pt-2 border-t border-[var(--nv-border)]">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nv-text-muted)] tracking-wider uppercase">
                Productivity & AI
              </div>
            )}
            {productivityItems.map((item) => renderNavButton(item.id, item.label, item.icon))}
          </div>

          {/* SECUREVAULT */}
          <div className="space-y-0.5 pt-2 border-t border-[var(--nv-border)]">
            {!isCollapsed && (
              <div className="px-3 pb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--nv-text-muted)] tracking-wider uppercase">
                <span>SecureVault</span>
                <span
                  className={clsx(
                    'w-2 h-2 rounded-full',
                    vaultUnlocked ? 'bg-[#12B76A]' : 'bg-[var(--nv-text-muted)]/40'
                  )}
                  title={vaultUnlocked ? 'Vault Unlocked' : 'Vault Locked'}
                />
              </div>
            )}
            {vaultNavItems.map((item) => renderNavButton(item.id, item.label, item.icon))}
          </div>

          {/* MANAGEMENT */}
          <div className="space-y-0.5 pt-2 border-t border-[var(--nv-border)]">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--nv-text-muted)] tracking-wider uppercase">
                Management
              </div>
            )}
            {renderNavButton('recovery', 'Activity & Recovery', LifeBuoy)}
            {renderNavButton('trash', 'Trash', Trash2)}
            {user?.role === 'ADMIN' && renderNavButton('admin', 'Admin Console', ShieldAlert)}
            {onOpenAccountSettings && (
              <button
                onClick={() => {
                  onOpenAccountSettings();
                  if (onCloseMobile) onCloseMobile();
                }}
                title={isCollapsed ? 'Settings' : undefined}
                className={clsx(
                  'w-full flex items-center gap-3 rounded-xl text-[13px] font-medium transition-all duration-150 group',
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2',
                  'text-[var(--nv-text-secondary)] hover:bg-[var(--nv-surface-2)] hover:text-[var(--nv-text)]'
                )}
              >
                <Settings className="w-[17px] h-[17px] shrink-0 text-[var(--nv-text-muted)] group-hover:text-[var(--nv-text)]" />
                {!isCollapsed && <span className="truncate flex-1 text-left">Settings</span>}
              </button>
            )}
          </div>
        </nav>

        {/* 3. Storage Quota & User Card */}
        <div className="p-3 space-y-2.5 border-t border-[var(--nv-border)] bg-[var(--nv-surface)] shrink-0">
          {!isCollapsed && (
            <div className="bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl p-3 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[var(--nv-text-secondary)] font-medium flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#635BFF]" />
                  <span>Storage</span>
                </span>
                <span className="text-[var(--nv-accent-text)] font-semibold text-[11px]">{usedPercentage}%</span>
              </div>

              <div className="w-full bg-[var(--nv-border)] rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-[#635BFF] h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(2, usedPercentage)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--nv-text-muted)]">
                <span>{formatSize(usedBytes)} used</span>
                <span>{formatSize(quotaBytes)}</span>
              </div>
            </div>
          )}

          <div
            className={clsx(
              'flex items-center bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl p-2',
              isCollapsed ? 'justify-center' : 'justify-between gap-2'
            )}
          >
            <button
              onClick={onOpenAccountSettings}
              className="flex items-center gap-2.5 overflow-hidden flex-1 text-left hover:opacity-85 transition"
              title="Account Settings"
            >
              <div className="w-7 h-7 rounded-full bg-[#635BFF] text-white font-semibold flex items-center justify-center text-xs shrink-0">
                {user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
              </div>
              {!isCollapsed && (
                <div className="truncate">
                  <p className="text-xs font-semibold text-[var(--nv-text)] truncate leading-tight">
                    {user?.name || 'User'}
                  </p>
                  <p className="text-[11px] text-[var(--nv-text-muted)] truncate leading-tight">
                    {user?.email}
                  </p>
                </div>
              )}
            </button>
            {!isCollapsed && (
              <button
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-[#F04438] hover:bg-[#F04438]/10 transition shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
