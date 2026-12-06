'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Folder,
  ShieldCheck,
  FileEdit,
  Brain,
  Share2,
  LifeBuoy,
  UploadCloud,
  Lock,
  Unlock,
  HardDrive,
  Clock,
  Star,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  ArrowUpRight,
  Download,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { clsx } from 'clsx';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { NavTab } from '@/components/layout/Sidebar';

interface HomeDashboardProps {
  user: any;
  folders: any[];
  files: any[];
  viewMode: 'grid' | 'list';
  vaultUnlocked: boolean;
  vaultItemCount: number;
  onNavigateTab: (tab: NavTab) => void;
  onOpenUnlockModal: () => void;
  onOpenUploadModal: () => void;
  onOpenFilePreview: (file: any) => void;
  onDownloadFile: (file: any) => void;
  onToggleFavorite: (type: 'file' | 'folder', id: string) => void;
  onDeleteItem: (type: 'file' | 'folder', item: any) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  folders,
  files,
  viewMode,
  vaultUnlocked,
  vaultItemCount,
  onNavigateTab,
  onOpenUnlockModal,
  onOpenUploadModal,
  onOpenFilePreview,
  onDownloadFile,
  onToggleFavorite,
  onDeleteItem,
}) => {
  const [notesCount, setNotesCount] = useState<number | null>(null);
  const [recentNotes, setRecentNotes] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [localDateStr, setLocalDateStr] = useState<string>('');
  const [greeting, setGreeting] = useState<string>('Welcome back');

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 17) setGreeting('Good afternoon');
    else setGreeting('Good evening');

    setLocalDateStr(
      now.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    );
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/notes?limit=5')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data.notes) ? data.notes : [];
        setNotesCount(typeof data.total === 'number' ? data.total : list.length);
        setRecentNotes(list.slice(0, 4));
      })
      .catch(() => {});

    fetch('/api/security/audit?limit=6')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const logs = Array.isArray(data.logs) ? data.logs : Array.isArray(data.events) ? data.events : [];
        setAuditEvents(logs.slice(0, 6));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const firstName = useMemo(() => {
    const raw = user?.name?.trim() || user?.email?.split('@')[0] || 'there';
    return raw.split(/\s+/)[0];
  }, [user]);

  const formatSize = (bytes: number) => {
    const val = Math.max(0, Number(bytes) || 0);
    if (val === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(val) / Math.log(k)));
    return `${parseFloat((val / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const usedBytes = Math.max(0, Number(user?.usedStorageBytes) || 0);
  const quotaBytes = Math.max(1, Number(user?.storageQuotaBytes) || 10995116277760);
  const availableBytes = Math.max(0, quotaBytes - usedBytes);
  const usedPct = Math.min(100, Math.max(0, Math.round((usedBytes / quotaBytes) * 100)));

  const categoryBreakdown = useMemo(() => {
    const counts = { images: 0, documents: 0, videos: 0, audio: 0, other: 0 };
    for (const f of files) {
      const mime = (f.mimeType || '').toLowerCase();
      if (mime.startsWith('image/')) counts.images++;
      else if (mime.startsWith('video/')) counts.videos++;
      else if (mime.startsWith('audio/')) counts.audio++;
      else if (
        mime.includes('pdf') ||
        mime.includes('document') ||
        mime.includes('text') ||
        mime.includes('sheet') ||
        mime.includes('word')
      )
        counts.documents++;
      else counts.other++;
    }
    return counts;
  }, [files]);

  const getFileIcon = (mime: string) => {
    const m = (mime || '').toLowerCase();
    if (m.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-sky-500" />;
    if (m.startsWith('video/')) return <Film className="w-4 h-4 text-violet-500" />;
    if (m.startsWith('audio/')) return <Music className="w-4 h-4 text-emerald-500" />;
    if (m.includes('zip') || m.includes('archive')) return <Archive className="w-4 h-4 text-amber-500" />;
    return <FileText className="w-4 h-4 text-[#635BFF]" />;
  };

  const quickAccessCards = [
    {
      id: 'files' as NavTab,
      title: 'My Files',
      description: 'Browse folders, upload documents, and preview media.',
      stat: `${folders.length} folders · ${files.length} files`,
      icon: Folder,
      accent: 'text-[#635BFF] bg-[var(--nv-accent-soft)]',
      onClick: () => onNavigateTab('files'),
    },
    {
      id: 'vault-all' as NavTab,
      title: 'SecureVault',
      description: 'Zero-knowledge passwords, cards, and developer secrets.',
      stat: vaultUnlocked ? `Unlocked · ${vaultItemCount} items` : 'Locked · AES-256-GCM',
      icon: vaultUnlocked ? Unlock : ShieldCheck,
      accent: vaultUnlocked
        ? 'text-[#12B76A] bg-[#12B76A]/10'
        : 'text-amber-500 bg-amber-500/10',
      onClick: () => (vaultUnlocked ? onNavigateTab('vault-all') : onOpenUnlockModal()),
    },
    {
      id: 'notes' as NavTab,
      title: 'Notes',
      description: 'Rich text, checklists, handwriting, and PDF annotations.',
      stat: notesCount !== null ? `${notesCount} notes` : 'Workspace ready',
      icon: FileEdit,
      accent: 'text-sky-500 bg-sky-500/10',
      onClick: () => onNavigateTab('notes'),
    },
    {
      id: 'ai-brain' as NavTab,
      title: 'AI Brain',
      description: 'Ask questions and summarize across permitted files.',
      stat: 'Private RAG assistant',
      icon: Brain,
      accent: 'text-violet-500 bg-violet-500/10',
      onClick: () => onNavigateTab('ai-brain'),
    },
    {
      id: 'shared' as NavTab,
      title: 'Shared Files',
      description: 'Manage shared links, invitations, and permissions.',
      stat: 'Controlled access',
      icon: Share2,
      accent: 'text-emerald-500 bg-emerald-500/10',
      onClick: () => onNavigateTab('shared'),
    },
    {
      id: 'recovery' as NavTab,
      title: 'Activity & Recovery',
      description: 'Version history, backups, and security audit trail.',
      stat: auditEvents.length > 0 ? `${auditEvents.length} recent events` : 'Audit ready',
      icon: LifeBuoy,
      accent: 'text-rose-500 bg-rose-500/10',
      onClick: () => onNavigateTab('recovery'),
    },
  ];

  const recentFiles = files.slice(0, 8);

  return (
    <div className="p-5 sm:p-8 space-y-8 max-w-7xl mx-auto">
      {/* 1. Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[var(--nv-border)]">
        <div className="space-y-1">
          {localDateStr && (
            <p className="text-xs font-medium text-[var(--nv-text-muted)] uppercase tracking-wider">
              {localDateStr}
            </p>
          )}
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--nv-text)]">
            {greeting}, {firstName}
          </h1>
          <p className="text-sm text-[var(--nv-text-muted)]">
            Your digital life, beautifully organized and securely protected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            leftIcon={<UploadCloud className="w-4 h-4 text-[#635BFF]" />}
            onClick={onOpenUploadModal}
          >
            Upload File
          </Button>
          <Button
            variant="secondary"
            leftIcon={<FileEdit className="w-4 h-4 text-sky-500" />}
            onClick={() => onNavigateTab('notes')}
          >
            Open Notes
          </Button>
          <Button
            variant="primary"
            leftIcon={vaultUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            onClick={() => (vaultUnlocked ? onNavigateTab('vault-all') : onOpenUnlockModal())}
          >
            {vaultUnlocked ? 'Open SecureVault' : 'Unlock SecureVault'}
          </Button>
        </div>
      </div>

      {/* 2. Quick Access Grid */}
      <section aria-labelledby="quick-access-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="quick-access-heading" className="text-sm font-semibold text-[var(--nv-text)]">
            Quick Access
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickAccessCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.id}
                interactive
                onClick={card.onClick}
                className="flex flex-col justify-between gap-4 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', card.accent)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--nv-text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[var(--nv-text)]">{card.title}</h3>
                  <p className="text-xs text-[var(--nv-text-muted)] leading-relaxed">{card.description}</p>
                </div>

                <div className="pt-2 border-t border-[var(--nv-border)] flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--nv-text-secondary)]">{card.stat}</span>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Storage Overview & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Storage Overview (2 cols) */}
        <Card className="lg:col-span-2 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--nv-accent-soft)] text-[#635BFF] flex items-center justify-center">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--nv-text)]">Storage Overview</h2>
                <p className="text-xs text-[var(--nv-text-muted)]">Real-time vault allocation</p>
              </div>
            </div>
            <Badge variant="primary">{usedPct}% used</Badge>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--nv-text)]">{formatSize(usedBytes)}</span>
              <span className="text-xs text-[var(--nv-text-muted)]">of {formatSize(quotaBytes)}</span>
            </div>
            <div className="w-full h-2.5 bg-[var(--nv-surface-2)] rounded-full overflow-hidden border border-[var(--nv-border)]">
              <div
                className="h-full bg-[#635BFF] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(2, usedPct)}%` }}
              />
            </div>
            <p className="text-xs text-[var(--nv-text-muted)]">
              {formatSize(availableBytes)} available
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--nv-border)] grid grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--nv-surface-2)]">
              <span className="text-[var(--nv-text-muted)]">Documents</span>
              <span className="font-semibold text-[var(--nv-text)]">{categoryBreakdown.documents}</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--nv-surface-2)]">
              <span className="text-[var(--nv-text-muted)]">Images</span>
              <span className="font-semibold text-[var(--nv-text)]">{categoryBreakdown.images}</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--nv-surface-2)]">
              <span className="text-[var(--nv-text-muted)]">Videos</span>
              <span className="font-semibold text-[var(--nv-text)]">{categoryBreakdown.videos}</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--nv-surface-2)]">
              <span className="text-[var(--nv-text-muted)]">Audio & Other</span>
              <span className="font-semibold text-[var(--nv-text)]">
                {categoryBreakdown.audio + categoryBreakdown.other}
              </span>
            </div>
          </div>
        </Card>

        {/* Recent Activity (3 cols) */}
        <Card className="lg:col-span-3 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--nv-surface-2)] text-[var(--nv-text-secondary)] flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--nv-text)]">Recent Activity</h2>
                <p className="text-xs text-[var(--nv-text-muted)]">Latest workspace and security events</p>
              </div>
            </div>
            <button
              onClick={() => onNavigateTab('recovery')}
              className="text-xs font-medium text-[#635BFF] hover:underline"
            >
              View all
            </button>
          </div>

          {auditEvents.length > 0 ? (
            <div className="divide-y divide-[var(--nv-border)]">
              {auditEvents.map((ev: any, idx: number) => (
                <div key={ev.id || idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--nv-text)] truncate">
                      {ev.eventType?.replace(/_/g, ' ') || 'Security Event'}
                    </p>
                    <p className="text-[11px] text-[var(--nv-text-muted)] truncate">
                      {ev.details || 'Verified account action'}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--nv-text-muted)] shrink-0">
                    {ev.createdAt ? new Date(ev.createdAt).toLocaleDateString() : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : recentNotes.length > 0 ? (
            <div className="divide-y divide-[var(--nv-border)]">
              {recentNotes.map((note: any) => (
                <div
                  key={note.id}
                  onClick={() => onNavigateTab('notes')}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-[var(--nv-surface-2)]/60 px-2 rounded-lg transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileEdit className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="font-medium text-[var(--nv-text)] truncate">
                      {note.title || 'Untitled Note'}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--nv-text-muted)] shrink-0">
                    Updated {new Date(note.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-[var(--nv-text-muted)]">
              No recent activity recorded yet. Upload a file or create a note to get started.
            </div>
          )}
        </Card>
      </div>

      {/* 4. Recently Accessed Files */}
      <section aria-labelledby="recent-files-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-files-heading" className="text-sm font-semibold text-[var(--nv-text)]">
            Recently Accessed Files
          </h2>
          {files.length > 0 && (
            <button
              onClick={() => onNavigateTab('files')}
              className="text-xs font-medium text-[#635BFF] hover:underline"
            >
              Open My Files →
            </button>
          )}
        </div>

        {recentFiles.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="Your digital space is ready."
            description="Start by uploading your first document, creating a note, or setting up your SecureVault."
            actionLabel="Upload First File"
            actionIcon={<UploadCloud className="w-4 h-4" />}
            onAction={onOpenUploadModal}
            secondaryActionLabel="Create a Note"
            onSecondaryAction={() => onNavigateTab('notes')}
          />
        ) : viewMode === 'list' ? (
          <Card padding="none" className="overflow-hidden">
            <div className="divide-y divide-[var(--nv-border)]">
              {recentFiles.map((file) => (
                <div
                  key={file.id}
                  onClick={() => onOpenFilePreview(file)}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--nv-surface-hover)] cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[var(--nv-surface-2)] flex items-center justify-center shrink-0">
                      {getFileIcon(file.mimeType)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--nv-text)] truncate">{file.name}</p>
                      <p className="text-xs text-[var(--nv-text-muted)]">
                        {formatSize(file.size)} · {new Date(file.updatedAt || file.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onToggleFavorite('file', file.id)}
                      title="Star file"
                      className="p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-amber-500 hover:bg-[var(--nv-surface-2)] transition"
                    >
                      <Star className={clsx('w-4 h-4', file.isFavorite && 'fill-amber-400 text-amber-400')} />
                    </button>
                    <button
                      onClick={() => onDownloadFile(file)}
                      title="Download"
                      className="p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-[#635BFF] hover:bg-[var(--nv-surface-2)] transition"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteItem('file', file)}
                      title="Delete"
                      className="p-1.5 rounded-lg text-[var(--nv-text-muted)] hover:text-[#F04438] hover:bg-[#F04438]/10 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentFiles.map((file) => (
              <Card
                key={file.id}
                interactive
                padding="sm"
                onClick={() => onOpenFilePreview(file)}
                className="flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-[var(--nv-surface-2)] flex items-center justify-center shrink-0">
                    {getFileIcon(file.mimeType)}
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onToggleFavorite('file', file.id)}
                      title="Star file"
                      className="p-1 rounded-lg text-[var(--nv-text-muted)] hover:text-amber-500 transition"
                    >
                      <Star className={clsx('w-3.5 h-3.5', file.isFavorite && 'fill-amber-400 text-amber-400')} />
                    </button>
                    <button
                      onClick={() => onDownloadFile(file)}
                      title="Download"
                      className="p-1 rounded-lg text-[var(--nv-text-muted)] hover:text-[#635BFF] transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteItem('file', file)}
                      title="Delete"
                      className="p-1 rounded-lg text-[var(--nv-text-muted)] hover:text-[#F04438] transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--nv-text)] truncate">{file.name}</p>
                  <p className="text-xs text-[var(--nv-text-muted)] mt-0.5">
                    {formatSize(file.size)} · {new Date(file.updatedAt || file.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
