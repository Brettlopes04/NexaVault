'use client';

import React from 'react';
import { Sidebar, NavTab } from '@/components/layout/Sidebar';
import { Navbar } from '@/components/layout/Navbar';
import { UploadManager, UploadTaskItem } from '@/components/layout/UploadManager';
import { UploadController, runResumableUpload } from '@/lib/upload/resumableUploader';
import { FileExplorer } from '@/components/drive/FileExplorer';
import { FilePreviewModal } from '@/components/drive/FilePreviewModal';
import { PhotoTimeline } from '@/components/photos/PhotoTimeline';
import { LightboxModal } from '@/components/photos/LightboxModal';
import { AlbumGrid } from '@/components/albums/AlbumGrid';
import { ShareModal } from '@/components/share/ShareModal';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { TrashView } from '@/components/trash/TrashView';
import { AuthModal } from '@/components/auth/AuthModal';
import { EmailVerificationBanner } from '@/components/auth/EmailVerificationBanner';
import { AccountSettingsModal } from '@/components/auth/AccountSettingsModal';
import { ResetPasswordModal } from '@/components/auth/ResetPasswordModal';
import {
  VaultProvider,
  useVault,
  VaultCategory,
  DecryptedVaultItem,
} from '@/components/vault/VaultContext';
import { VaultUnlockModal } from '@/components/vault/VaultUnlockModal';
import { VaultItemModal } from '@/components/vault/VaultItemModal';
import { VaultItemList } from '@/components/vault/VaultItemList';
import { SecurityCenter } from '@/components/vault/SecurityCenter';
import { BrainView } from '@/components/brain/BrainView';
import { DocIntelligenceStudio } from '@/components/intelligence/DocIntelligenceStudio';
import { SmartOrganizerDashboard } from '@/components/organizer/SmartOrganizerDashboard';
import { RecoveryCenter } from '@/components/recovery/RecoveryCenter';
import { SharingHub } from '@/components/share/SharingHub';
import { OfflineBanner } from '@/components/offline/OfflineBanner';
import { OfflineSyncModal } from '@/components/offline/OfflineSyncModal';
import { SyncManager } from '@/lib/offline/syncManager';
import { OfflineSecurity } from '@/lib/offline/offlineSecurity';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';
import { NotesWorkspace } from '@/components/notes/NotesWorkspace';
import { HomeDashboard } from '@/components/dashboard/HomeDashboard';
import {
  Plus,
  FolderPlus,
  UploadCloud,
  Shield,
  Lock,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface ClientHomeProps {
  initialUser: any | null;
}

function ClientHomeContent({ initialUser }: ClientHomeProps) {
  const [user, setUser] = React.useState<any | null>(initialUser);
  const [activeTab, setActiveTab] = React.useState<NavTab>('home');
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);

  // Vault context integration
  const { isInitialized, isUnlocked, lockVault, items: vaultItems } = useVault();
  const [showUnlockModal, setShowUnlockModal] = React.useState(false);
  const [showVaultItemModal, setShowVaultItemModal] = React.useState(false);
  const [activeVaultEditItem, setActiveVaultEditItem] = React.useState<DecryptedVaultItem | null>(
    null
  );
  const [vaultItemDefaultCat, setVaultItemDefaultCat] = React.useState<VaultCategory>('LOGIN');

  // Drive state
  const [currentFolderId, setCurrentFolderId] = React.useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = React.useState<any[]>([]);
  const [folders, setFolders] = React.useState<any[]>([]);
  const [files, setFiles] = React.useState<any[]>([]);

  // Photos state
  const [photoTimeline, setPhotoTimeline] = React.useState<any[]>([]);

  // Albums state
  const [albums, setAlbums] = React.useState<any[]>([]);

  // Trash state
  const [trashItems, setTrashItems] = React.useState<any[]>([]);

  // Modals & Active Items
  const [activeFilePreview, setActiveFilePreview] = React.useState<any | null>(null);
  const [activeLightboxItem, setActiveLightboxItem] = React.useState<any | null>(null);
  const [activeShareItem, setActiveShareItem] = React.useState<any | null>(null);
  const [pdfToAnnotateInNotes, setPdfToAnnotateInNotes] = React.useState<any | null>(null);
  const [showCreateFolderModal, setShowCreateFolderModal] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState('');
  const [showCreateAlbumModal, setShowCreateAlbumModal] = React.useState(false);
  const [newAlbumName, setNewAlbumName] = React.useState('');
  const [showSyncModal, setShowSyncModal] = React.useState(false);
  const [showAccountSettingsModal, setShowAccountSettingsModal] = React.useState(false);
  const [resetToken, setResetToken] = React.useState<string | null>(null);

  // Toast feedback
  const { toast, success, error: toastError, info } = useToast();

  // Check URL parameters for reset token, oauth results, and email verification
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token') || params.get('reset_token');
      if (token) {
        setResetToken(token);
      }
      if (params.get('verified') === 'true') {
        success('Email verified successfully! Your account is now fully confirmed.');
        fetch('/api/auth/me')
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.user) setUser(data.user);
          })
          .catch(() => {});
      } else if (params.get('verified') === 'false') {
        toastError('Email verification link is invalid or has expired.');
      }
      if (params.get('oauth_error')) {
        toastError(decodeURIComponent(params.get('oauth_error')!));
      }
      if (params.get('oauth_linked') === 'true') {
        success('Google account connected successfully!');
      }
      if (window.location.search) {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }
  }, [success, toastError]);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = React.useState<{
    type: 'file' | 'folder';
    id: string;
    name: string;
    size?: number;
  } | null>(null);
  const [isDeletingItem, setIsDeletingItem] = React.useState(false);

  // Upload Manager state
  const [uploads, setUploads] = React.useState<UploadTaskItem[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const uploadControllerRefs = React.useRef<Record<string, UploadController>>({});
  const uploadFileRefs = React.useRef<Record<string, { file: File; filenameOverride?: string; folderId: string | null }>>({});
  const [duplicateConflict, setDuplicateConflict] = React.useState<{
    file: File;
    existingFile: any;
    resolve: (choice: 'keep' | 'replace' | 'skip' | 'cancel') => void;
  } | null>(null);

  // If user state is not set initially, try checking /api/auth/me in background without blocking UI
  React.useEffect(() => {
    if (!initialUser) {
      fetch('/api/auth/me')
        .then((res) => (res.ok ? res.json() : { user: null }))
        .then((data) => {
          if (data?.user) setUser(data.user);
        })
        .catch(() => {});
    }
  }, [initialUser]);

  // Fetch Drive contents
  const loadDriveContents = React.useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/drive?folderId=${currentFolderId || ''}`);
      if (res.ok) {
        const data = await res.json();
        setFolders(data.folders || []);
        setFiles(data.files || []);
        setBreadcrumbs(data.breadcrumbs || []);
      }
    } catch (err) {
      console.error('Failed to load drive contents:', err);
    }
  }, [user, currentFolderId]);

  // Fetch Photos timeline
  const loadPhotoTimeline = React.useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/photos');
      if (res.ok) {
        const data = await res.json();
        setPhotoTimeline(data.timeline || []);
      }
    } catch (err) {
      console.error('Failed to load photos:', err);
    }
  }, [user]);

  // Fetch Albums
  const loadAlbums = React.useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/albums');
      if (res.ok) {
        const data = await res.json();
        setAlbums(data.albums || []);
      }
    } catch (err) {
      console.error('Failed to load albums:', err);
    }
  }, [user]);

  // Fetch Trash
  const loadTrash = React.useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/trash');
      if (res.ok) {
        const data = await res.json();
        setTrashItems(data.trash || []);
      }
    } catch (err) {
      console.error('Failed to load trash:', err);
    }
  }, [user]);

  // Fetch search results
  const executeSearch = async () => {
    if (!user) return;
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(searchQuery)}&category=${categoryFilter}`
      );
      if (res.ok) {
        const data = await res.json();
        setFolders(data.folders || []);
        setFiles(data.files || []);
        setActiveTab('files');
      }
    } catch (err) {
      console.error(err);
    }
  };

  React.useEffect(() => {
    if (!user) return;
    if (
      activeTab === 'files' ||
      activeTab === 'home' ||
      activeTab === 'favorites' ||
      activeTab === 'recent'
    ) {
      loadDriveContents();
    }
    if (activeTab === 'photos') loadPhotoTimeline();
    if (activeTab === 'albums') loadAlbums();
    if (activeTab === 'trash') loadTrash();
  }, [user, activeTab, currentFolderId, loadDriveContents, loadPhotoTimeline, loadAlbums, loadTrash]);

  // Resumable chunked / multipart upload engine with real progress, speed, ETA & accurate error classification
  const uploadSingleFile = React.useCallback(
    async (taskId: string, file: File, filenameOverride?: string, targetFolderOverride?: string | null) => {
      const targetName = filenameOverride || file.name;
      const folderId = targetFolderOverride !== undefined ? targetFolderOverride : currentFolderId;
      uploadFileRefs.current[taskId] = { file, filenameOverride, folderId };

      // Storage quota pre-check
      const usedBytes = Math.max(0, Number(user?.usedStorageBytes) || 0);
      const quotaBytes = Math.max(1, Number(user?.storageQuotaBytes) || 10995116277760);
      if (usedBytes + file.size > quotaBytes) {
        setUploads((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'error',
                  error: 'Insufficient storage quota. Free up space or upgrade your storage plan.',
                  errorCode: 'QUOTA_EXCEEDED',
                }
              : t
          )
        );
        toastError(`Not enough storage space for "${targetName}".`);
        return;
      }

      const controller = new UploadController();
      uploadControllerRefs.current[taskId] = controller;

      const result = await runResumableUpload({
        file,
        targetName,
        folderId,
        controller,
        onUpdate: (snap) => {
          setUploads((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    uploadedBytes: snap.uploadedBytes,
                    progress: snap.progress,
                    speedBps: snap.speedBps,
                    etaSeconds: snap.etaSeconds,
                    status: snap.status,
                    error: snap.error,
                    errorCode: snap.errorCode,
                  }
                : t
            )
          );
        },
      });

      delete uploadControllerRefs.current[taskId];

      if (result.ok) {
        loadDriveContents();
        loadPhotoTimeline();
        fetch('/api/auth/me')
          .then((r) => r.json())
          .then((d) => d.user && setUser(d.user))
          .catch(() => {});
      } else if (result.offlineQueued) {
        await SyncManager.enqueue('UPLOAD_FILE', { folderId }, file, targetName);
      }
    },
    [currentFolderId, loadDriveContents, loadPhotoTimeline, toastError, user]
  );

  // Auto-resume interrupted network/offline uploads when connectivity returns
  React.useEffect(() => {
    const handleOnline = () => {
      setUploads((prev) => {
        const toResume = prev.filter(
          (u) =>
            u.status === 'error' &&
            (u.errorCode === 'OFFLINE' || u.errorCode === 'NETWORK_INTERRUPTED') &&
            uploadFileRefs.current[u.id]
        );
        for (const task of toResume) {
          const ref = uploadFileRefs.current[task.id];
          if (ref) {
            uploadSingleFile(task.id, ref.file, ref.filenameOverride, ref.folderId);
          }
        }
        return prev.map((u) =>
          u.status === 'error' && (u.errorCode === 'OFFLINE' || u.errorCode === 'NETWORK_INTERRUPTED')
            ? { ...u, status: 'uploading', error: undefined }
            : u
        );
      });
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [uploadSingleFile]);

  // Upload handler with duplicate filename detection
  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const filesToUpload = Array.from(fileList);

    for (const file of filesToUpload) {
      let targetName = file.name;
      const existing = files.find((f) => f.name.toLowerCase() === targetName.toLowerCase());

      if (existing) {
        const choice = await new Promise<'keep' | 'replace' | 'skip' | 'cancel'>((resolve) => {
          setDuplicateConflict({ file, existingFile: existing, resolve });
        });
        setDuplicateConflict(null);

        if (choice === 'cancel') break;
        if (choice === 'skip') continue;
        if (choice === 'replace') {
          await fetch(`/api/files/${existing.id}`, { method: 'DELETE' }).catch(() => {});
        } else if (choice === 'keep') {
          const dot = targetName.lastIndexOf('.');
          const suffix = ` (${Date.now().toString().slice(-4)})`;
          targetName =
            dot > 0 ? `${targetName.slice(0, dot)}${suffix}${targetName.slice(dot)}` : `${targetName}${suffix}`;
        }
      }

      const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newTask: UploadTaskItem = {
        id: taskId,
        filename: targetName,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        uploadedBytes: 0,
        progress: 0,
        status: 'uploading',
      };

      setUploads((prev) => [...prev, newTask]);
      void uploadSingleFile(taskId, file, targetName);
    }
  };

  // Folder creation
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_FOLDER',
          name: newFolderName,
          parentId: currentFolderId,
        }),
      });
      if (res.ok) {
        setNewFolderName('');
        setShowCreateFolderModal(false);
        loadDriveContents();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Album creation
  const handleCreateAlbum = async () => {
    if (!newAlbumName.trim()) return;
    try {
      const res = await fetch('/api/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_ALBUM',
          name: newAlbumName,
        }),
      });
      if (res.ok) {
        setNewAlbumName('');
        setShowCreateAlbumModal(false);
        loadAlbums();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownloadFile = async (file: any) => {
    if (!file?.id) return;
    try {
      info(`Starting download for ${file.name || 'file'}...`);
      const res = await fetch(`/api/files/${file.id}/download`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Download failed with status ${res.status}`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = file.name || 'download';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      success(`Downloaded ${file.name || 'file'} successfully`);
    } catch (err: any) {
      console.error('Download error:', err);
      toastError(err.message || 'Failed to download file');
      // Direct anchor navigation fallback
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = `/api/files/${file.id}/download`;
      a.download = file.name || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleToggleFavorite = async (type: 'file' | 'folder', id: string) => {
    await fetch('/api/drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'TOGGLE_FAVORITE', type, id }),
    });
    loadDriveContents();
  };

  const handleDeleteItem = (type: 'file' | 'folder', itemOrId: any) => {
    if (!itemOrId) return;
    if (typeof itemOrId === 'object' && itemOrId !== null) {
      setDeleteTarget({
        type,
        id: itemOrId.id,
        name: itemOrId.name || (type === 'folder' ? 'Folder' : 'File'),
        size: itemOrId.size,
      });
    } else {
      const found =
        type === 'folder'
          ? folders.find((f) => f.id === itemOrId)
          : files.find((f) => f.id === itemOrId);
      setDeleteTarget({
        type,
        id: itemOrId,
        name: found?.name || (type === 'folder' ? 'Folder' : 'File'),
        size: found?.size,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeletingItem(true);
    try {
      if (deleteTarget.type === 'file') {
        const res = await fetch(`/api/files/${deleteTarget.id}`, { method: 'DELETE' });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Failed to delete file');
        }
        success(`Moved "${deleteTarget.name}" to Trash`);
      } else if (deleteTarget.type === 'folder') {
        const res = await fetch('/api/drive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DELETE_FOLDER', folderId: deleteTarget.id }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Failed to delete folder');
        }
        success(`Moved folder "${deleteTarget.name}" to Trash`);
      }
      setDeleteTarget(null);
      await loadDriveContents();
    } catch (err: any) {
      console.error('Delete error:', err);
      toastError(err.message || 'Failed to delete item');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleLogout = async () => {
    await OfflineSecurity.purgeAllOfflineData().catch(() => {});
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  // Check if activeTab is a vault tab
  const isVaultTab = activeTab.startsWith('vault-');

  // Map activeTab to category
  const getVaultCategoryFromTab = (tab: NavTab): VaultCategory => {
    switch (tab) {
      case 'vault-logins':
        return 'LOGIN';
      case 'vault-cards':
        return 'CARD';
      case 'vault-identities':
        return 'IDENTITY';
      case 'vault-notes':
        return 'NOTE';
      case 'vault-authenticator':
        return 'AUTHENTICATOR';
      case 'vault-secrets':
        return 'SECRET';
      default:
        return 'ALL';
    }
  };

  // If user is not logged in, immediately show the login / register modal!
  if (!user) {
    return (
      <>
        <AuthModal onLoginSuccess={(u) => setUser(u)} />
        {resetToken && (
          <ResetPasswordModal
            isOpen={Boolean(resetToken)}
            token={resetToken}
            onClose={() => setResetToken(null)}
            onSuccess={() => {
              setResetToken(null);
              success('Password successfully reset! You can now sign in.');
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="nv-theme-scope h-screen h-[100dvh] bg-[var(--nv-bg)] text-[var(--nv-text)] flex overflow-hidden">
      {/* Hidden File Input for Header/Sidebar Upload Button */}
      <input
        type="file"
        multiple
        ref={fileInputRef}
        className="hidden"
        onChange={(e) => e.target.files && handleUploadFiles(e.target.files)}
      />

      {/* Left Navigation Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onOpenUploadModal={() => fileInputRef.current?.click()}
        onOpenCreateFolderModal={() => setShowCreateFolderModal(true)}
        onOpenCreateVaultItemModal={() => {
          if (!isUnlocked) {
            setShowUnlockModal(true);
          } else {
            setActiveVaultEditItem(null);
            setVaultItemDefaultCat('LOGIN');
            setShowVaultItemModal(true);
          }
        }}
        onLogout={handleLogout}
        vaultUnlocked={isUnlocked}
        onOpenSyncModal={() => setShowSyncModal(true)}
        onOpenAccountSettings={() => setShowAccountSettingsModal(true)}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <OfflineBanner onOpenSyncModal={() => setShowSyncModal(true)} />
        {user && !user.emailVerified && <EmailVerificationBanner email={user.email} />}
        <Navbar
          activeTab={activeTab}
          user={user}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          viewMode={viewMode}
          setViewMode={setViewMode}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          onSearchSubmit={executeSearch}
          onOpenSyncModal={() => setShowSyncModal(true)}
          onToggleMobileMenu={() => setIsMobileSidebarOpen((prev) => !prev)}
          onOpenUploadModal={() => fileInputRef.current?.click()}
          onOpenCreateFolderModal={() => setShowCreateFolderModal(true)}
          onOpenNewNote={() => setActiveTab('notes')}
          onOpenCreateVaultItemModal={() => {
            if (!isUnlocked) {
              setShowUnlockModal(true);
            } else {
              setActiveVaultEditItem(null);
              setVaultItemDefaultCat('LOGIN');
              setShowVaultItemModal(true);
            }
          }}
          onOpenAccountSettings={() => setShowAccountSettingsModal(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 overflow-y-auto">
          {/* HOME DASHBOARD */}
          {activeTab === 'home' && (
            <HomeDashboard
              user={user}
              folders={folders}
              files={files}
              viewMode={viewMode}
              vaultUnlocked={isUnlocked}
              vaultItemCount={vaultItems.length}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenUnlockModal={() => setShowUnlockModal(true)}
              onOpenUploadModal={() => fileInputRef.current?.click()}
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              onDownloadFile={handleDownloadFile}
              onToggleFavorite={handleToggleFavorite}
              onDeleteItem={handleDeleteItem}
            />
          )}

          {/* MY FILES VIEW */}
          {activeTab === 'files' && (
            <FileExplorer
              currentFolderId={currentFolderId}
              breadcrumbs={breadcrumbs}
              folders={folders}
              files={files}
              viewMode={viewMode}
              onNavigateFolder={(id) => setCurrentFolderId(id)}
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              onDownloadFile={handleDownloadFile}
              onToggleFavorite={handleToggleFavorite}
              onRenameItem={() => loadDriveContents()}
              onShareItem={(_t, item) => setActiveShareItem(item)}
              onDeleteItem={handleDeleteItem}
              onDropUploadFiles={handleUploadFiles}
              onOpenUploadModal={() => fileInputRef.current?.click()}
              onOpenCreateFolderModal={() => setShowCreateFolderModal(true)}
              onRefresh={loadDriveContents}
              onOpenNewNote={() => setActiveTab('notes')}
            />
          )}

          {/* NOTES WORKSPACE VIEW */}
          {activeTab === 'notes' && (
            <NotesWorkspace
              initialPdfToAnnotate={pdfToAnnotateInNotes}
              onClearInitialPdf={() => setPdfToAnnotateInNotes(null)}
            />
          )}

          {/* PHOTOS TIMELINE VIEW */}
          {activeTab === 'photos' && (
            <PhotoTimeline
              timeline={photoTimeline}
              onOpenLightbox={(item) => setActiveLightboxItem(item)}
              onOpenUploadModal={() => fileInputRef.current?.click()}
            />
          )}

          {/* ALBUMS VIEW */}
          {activeTab === 'albums' && (
            <AlbumGrid
              albums={albums}
              onOpenCreateAlbumModal={() => setShowCreateAlbumModal(true)}
              onSelectAlbum={() => {}}
              onDeleteAlbum={async (id) => {
                await fetch('/api/albums', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'DELETE_ALBUM', albumId: id }),
                });
                loadAlbums();
              }}
            />
          )}

          {/* RECENT VIEW */}
          {activeTab === 'recent' && (
            <FileExplorer
              currentFolderId={null}
              breadcrumbs={[{ id: 'recent', name: 'Recent Uploads' }]}
              folders={[]}
              files={files}
              viewMode={viewMode}
              onNavigateFolder={() => {}}
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              onDownloadFile={handleDownloadFile}
              onToggleFavorite={handleToggleFavorite}
              onRenameItem={() => loadDriveContents()}
              onShareItem={(_t, item) => setActiveShareItem(item)}
              onDeleteItem={handleDeleteItem}
              onDropUploadFiles={handleUploadFiles}
              onOpenUploadModal={() => fileInputRef.current?.click()}
              onOpenCreateFolderModal={() => setShowCreateFolderModal(true)}
              onRefresh={loadDriveContents}
              onOpenNewNote={() => setActiveTab('notes')}
            />
          )}

          {/* FAVORITES VIEW */}
          {activeTab === 'favorites' && (
            <FileExplorer
              currentFolderId={null}
              breadcrumbs={[{ id: 'favorites', name: 'Favorite Items' }]}
              folders={folders.filter((f) => f.isFavorite)}
              files={files.filter((f) => f.isFavorite)}
              viewMode={viewMode}
              onNavigateFolder={() => {}}
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              onDownloadFile={handleDownloadFile}
              onToggleFavorite={handleToggleFavorite}
              onRenameItem={() => loadDriveContents()}
              onShareItem={(_t, item) => setActiveShareItem(item)}
              onDeleteItem={handleDeleteItem}
              onDropUploadFiles={handleUploadFiles}
              onOpenUploadModal={() => fileInputRef.current?.click()}
              onOpenCreateFolderModal={() => setShowCreateFolderModal(true)}
              onRefresh={loadDriveContents}
              onOpenNewNote={() => setActiveTab('notes')}
            />
          )}

          {/* RECOVERY CENTER & TRASH VIEW */}
          {(activeTab === 'recovery' || activeTab === 'trash') && (
            <RecoveryCenter
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              folders={folders}
            />
          )}

          {/* SECURE SHARING & COLLABORATION VIEW */}
          {activeTab === 'shared' && <SharingHub />}

          {/* ADMIN VIEW */}
          {activeTab === 'admin' && <AdminDashboard />}

          {/* AI BRAIN VIEW */}
          {activeTab === 'ai-brain' && (
            <BrainView
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
              folders={folders}
            />
          )}

          {/* DOCUMENT INTELLIGENCE STUDIO VIEW */}
          {activeTab === 'doc-intelligence' && (
            <DocIntelligenceStudio
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
            />
          )}

          {/* SMART VAULT ORGANIZER VIEW */}
          {activeTab === 'smart-organizer' && (
            <SmartOrganizerDashboard
              onOpenFilePreview={(f) => setActiveFilePreview(f)}
            />
          )}

          {/* SECUREVAULT VIEWS */}
          {isVaultTab && (
            <>
              {activeTab === 'vault-security' ? (
                /* SECURITY & PRIVACY CENTER VIEW */
                <SecurityCenter
                  onOpenEditItem={(item) => {
                    setActiveVaultEditItem(item);
                    setShowVaultItemModal(true);
                  }}
                  onNavigateTab={(tab) => setActiveTab(tab as any)}
                />
              ) : !isUnlocked ? (
                /* LOCKED HERO BANNER */
                <div className="flex flex-col items-center justify-center min-h-[70vh] p-6 text-center select-none">
                  <div className="w-20 h-20 rounded-3xl bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-5 shadow-2xl shadow-indigo-600/20">
                    <Lock className="w-10 h-10" />
                  </div>
                  <h2 className="text-2xl font-bold font-mono text-white mb-2">
                    SecureVault is Locked
                  </h2>
                  <p className="text-sm text-slate-400 max-w-md mb-6 leading-relaxed">
                    Your credentials, payment cards, authenticator codes, and secrets are encrypted
                    with AES-256-GCM. Decrypt them in memory using your zero-knowledge Master Password.
                  </p>
                  <button
                    onClick={() => setShowUnlockModal(true)}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition flex items-center gap-2"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{isInitialized ? 'Unlock SecureVault' : 'Set Up SecureVault'}</span>
                  </button>
                </div>
              ) : (
                /* VAULT ITEM LIST / CATEGORY VIEW */
                <VaultItemList
                  currentCategory={getVaultCategoryFromTab(activeTab)}
                  onOpenCreateItemModal={(cat) => {
                    setActiveVaultEditItem(null);
                    setVaultItemDefaultCat(cat || 'LOGIN');
                    setShowVaultItemModal(true);
                  }}
                  onOpenEditItemModal={(item) => {
                    setActiveVaultEditItem(item);
                    setShowVaultItemModal(true);
                  }}
                  onOpenFileAttachment={(file) => {
                    setActiveFilePreview(file);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating Upload Manager */}
      <UploadManager
        uploads={uploads}
        onPauseUpload={(id) => {
          uploadControllerRefs.current[id]?.pause();
        }}
        onResumeUpload={(id) => {
          const ref = uploadFileRefs.current[id];
          if (ref) {
            setUploads((prev) =>
              prev.map((u) => (u.id === id ? { ...u, status: 'uploading', error: undefined } : u))
            );
            uploadSingleFile(id, ref.file, ref.filenameOverride, ref.folderId);
          }
        }}
        onCancelUpload={(id) => {
          const ctrl = uploadControllerRefs.current[id];
          if (ctrl) {
            void ctrl.cancel();
          } else {
            setUploads((prev) => prev.filter((u) => u.id !== id));
          }
        }}
        onRetryUpload={(id) => {
          const ref = uploadFileRefs.current[id];
          if (ref) {
            setUploads((prev) =>
              prev.map((u) => (u.id === id ? { ...u, status: 'uploading', progress: 0, error: undefined } : u))
            );
            uploadSingleFile(id, ref.file, ref.filenameOverride, ref.folderId);
          }
        }}
        onRemoveUpload={(id) => {
          delete uploadFileRefs.current[id];
          setUploads((prev) => prev.filter((u) => u.id !== id));
        }}
        onClearCompleted={() =>
          setUploads((prev) =>
            prev.filter((u) => u.status === 'uploading' || u.status === 'queued' || u.status === 'processing' || u.status === 'paused')
          )
        }
      />

      {/* Duplicate File Conflict Modal */}
      {duplicateConflict && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-[var(--nv-shadow-lg)]">
            <h3 className="text-base font-semibold text-[var(--nv-text)]">File already exists</h3>
            <p className="text-xs text-[var(--nv-text-muted)] leading-relaxed">
              A file named <span className="font-semibold text-[var(--nv-text)]">{duplicateConflict.file.name}</span> already exists in this folder. How would you like to proceed?
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                onClick={() => duplicateConflict.resolve('cancel')}
                className="px-3 py-1.5 rounded-lg text-xs text-[var(--nv-text-muted)] hover:bg-[var(--nv-surface-2)]"
              >
                Cancel
              </button>
              <button
                onClick={() => duplicateConflict.resolve('skip')}
                className="px-3 py-1.5 rounded-lg text-xs border border-[var(--nv-border)] text-[var(--nv-text)] hover:bg-[var(--nv-surface-2)]"
              >
                Skip
              </button>
              <button
                onClick={() => duplicateConflict.resolve('replace')}
                className="px-3 py-1.5 rounded-lg text-xs bg-amber-600 text-white hover:bg-amber-500 font-medium"
              >
                Replace Existing
              </button>
              <button
                onClick={() => duplicateConflict.resolve('keep')}
                className="px-3.5 py-1.5 rounded-lg text-xs bg-[#635BFF] text-white hover:bg-[#5249F5] font-semibold"
              >
                Keep Both
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {activeFilePreview && (
        <FilePreviewModal
          file={activeFilePreview}
          onClose={() => setActiveFilePreview(null)}
          onDownload={handleDownloadFile}
          onShare={(f) => setActiveShareItem(f)}
          onToggleFavorite={(id) => handleToggleFavorite('file', id)}
          onDelete={(item) => handleDeleteItem('file', item)}
          onOpenInDocStudio={() => setActiveTab('doc-intelligence')}
          onAnnotateInNotes={(file) => {
            setPdfToAnnotateInNotes(file);
            setActiveTab('notes');
          }}
          onRefreshDrive={() => loadDriveContents()}
        />
      )}

      {activeLightboxItem && (
        <LightboxModal
          item={activeLightboxItem}
          onClose={() => setActiveLightboxItem(null)}
          onPrev={() => {
            const allMedia = photoTimeline.flatMap((g) => g.items || []);
            const idx = allMedia.findIndex((m) => m.id === activeLightboxItem.id);
            if (idx > 0) setActiveLightboxItem(allMedia[idx - 1]);
          }}
          onNext={() => {
            const allMedia = photoTimeline.flatMap((g) => g.items || []);
            const idx = allMedia.findIndex((m) => m.id === activeLightboxItem.id);
            if (idx !== -1 && idx < allMedia.length - 1) setActiveLightboxItem(allMedia[idx + 1]);
          }}
          onDownload={handleDownloadFile}
          onShare={(f) => setActiveShareItem(f)}
          onToggleFavorite={(id) => handleToggleFavorite('file', id)}
          onDelete={(item) => handleDeleteItem('file', item)}
        />
      )}

      {activeShareItem && (
        <ShareModal item={activeShareItem} onClose={() => setActiveShareItem(null)} />
      )}

      {/* Create Folder Modal */}
      {showCreateFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-lg text-white">Create New Folder</h3>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
              placeholder="Folder Name"
              className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowCreateFolderModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateFolder}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30"
              >
                Create Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Album Modal */}
      {showCreateAlbumModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-lg text-white">Create New Photo Album</h3>
            <input
              type="text"
              autoFocus
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateAlbum()}
              placeholder="Album Title (e.g. Vacations 2026)"
              className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowCreateAlbumModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateAlbum}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30"
              >
                Create Album
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECUREVAULT MODALS */}
      <VaultUnlockModal isOpen={showUnlockModal} onClose={() => setShowUnlockModal(false)} />

      <VaultItemModal
        isOpen={showVaultItemModal}
        onClose={() => {
          setShowVaultItemModal(false);
          setActiveVaultEditItem(null);
        }}
        initialItem={activeVaultEditItem}
        defaultCategory={vaultItemDefaultCat}
      />

      {/* OFFLINE & SYNC MANAGER MODAL */}
      <OfflineSyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        onOpenFilePreview={(f) => setActiveFilePreview(f)}
      />

      {/* CONFIRM DELETE MODAL */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'folder' ? 'Delete Folder?' : 'Delete File?'}
        itemName={deleteTarget?.name}
        itemType={deleteTarget?.type || 'file'}
        itemSize={deleteTarget?.size}
        isDeleting={isDeletingItem}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* ACCOUNT SETTINGS MODAL */}
      <AccountSettingsModal
        isOpen={showAccountSettingsModal}
        onClose={() => setShowAccountSettingsModal(false)}
        currentUser={user}
        onUserUpdated={() => {
          fetch('/api/auth/me')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.user) setUser(d.user);
            })
            .catch(() => {});
        }}
      />

      {/* PASSWORD RESET MODAL */}
      {resetToken && (
        <ResetPasswordModal
          isOpen={Boolean(resetToken)}
          token={resetToken}
          onClose={() => setResetToken(null)}
          onSuccess={() => {
            setResetToken(null);
            success('Password reset successfully!');
          }}
        />
      )}
    </div>
  );
}

export function ClientHome(props: ClientHomeProps) {
  return (
    <ToastProvider>
      <VaultProvider>
        <ClientHomeContent {...props} />
      </VaultProvider>
    </ToastProvider>
  );
}
