'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  deriveMasterKey,
  generateVaultKey,
  wrapVaultKey,
  unwrapVaultKey,
  encryptVaultPayload,
  decryptVaultPayload,
  generateRandomBytes,
  bufferToBase64,
  base64ToBuffer,
  generateRecoveryKey,
} from '@/lib/crypto/vaultCrypto';

export type VaultCategory = 'ALL' | 'LOGIN' | 'CARD' | 'IDENTITY' | 'NOTE' | 'AUTHENTICATOR' | 'SECRET';

export interface DecryptedVaultItem {
  id: string;
  category: VaultCategory;
  title: string;
  isFavorite: boolean;
  folderId: string | null;
  folderName: string | null;
  linkedFileId: string | null;
  linkedFile?: {
    id: string;
    name: string;
    extension: string;
    mimeType: string;
    size: number;
  } | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  data: Record<string, any>;
  rawEncryptedData: string;
  rawIv: string;
}

export interface VaultFolder {
  id: string;
  name: string;
  color: string;
  itemCount: number;
}

interface VaultContextType {
  isInitialized: boolean;
  isUnlocked: boolean;
  isLoading: boolean;
  error: string | null;
  vaultKey: CryptoKey | null;
  items: DecryptedVaultItem[];
  folders: VaultFolder[];
  activeCategory: VaultCategory;
  activeFolderId: string | null;
  searchFilter: string;
  setupVault: (masterPassword: string) => Promise<{ recoveryKey: string }>;
  unlockVault: (masterPassword: string) => Promise<boolean>;
  unlockWithRecoveryKey: (recoveryKey: string, newMasterPassword?: string) => Promise<boolean>;
  lockVault: () => void;
  createVaultItem: (
    category: VaultCategory,
    title: string,
    data: Record<string, any>,
    folderId?: string | null,
    linkedFileId?: string | null
  ) => Promise<boolean>;
  updateVaultItem: (
    id: string,
    updates: {
      category?: VaultCategory;
      title?: string;
      data?: Record<string, any>;
      isFavorite?: boolean;
      folderId?: string | null;
      linkedFileId?: string | null;
    }
  ) => Promise<boolean>;
  deleteVaultItem: (id: string, permanent?: boolean) => Promise<boolean>;
  restoreVaultItem: (id: string) => Promise<boolean>;
  toggleFavorite: (id: string, currentVal: boolean) => Promise<boolean>;
  createFolder: (name: string, color?: string) => Promise<boolean>;
  deleteFolder: (id: string) => Promise<boolean>;
  refreshVault: () => Promise<void>;
  setActiveCategory: (cat: VaultCategory) => void;
  setActiveFolderId: (id: string | null) => void;
  setSearchFilter: (query: string) => void;
  logAuditEvent: (eventType: string, details?: string) => Promise<void>;
}

const VaultContext = createContext<VaultContextType | undefined>(undefined);

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // In-memory decrypted cryptographic key (NEVER exported or placed in local storage)
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);

  // Profile data from server
  const [profile, setProfile] = useState<any | null>(null);

  // Decrypted items cache
  const [items, setItems] = useState<DecryptedVaultItem[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);

  // Navigation filters
  const [activeCategory, setActiveCategory] = useState<VaultCategory>('ALL');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState<string>('');

  // Inactivity auto-lock timer ref
  const autoLockTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoLockMinutes = profile?.autoLockMinutes || 15;

  const resetAutoLock = useCallback(() => {
    if (autoLockTimerRef.current) clearTimeout(autoLockTimerRef.current);
    if (!vaultKey) return;

    autoLockTimerRef.current = setTimeout(() => {
      lockVault();
    }, autoLockMinutes * 60 * 1000);
  }, [vaultKey, autoLockMinutes]);

  // Setup user activity listeners to keep auto-lock refreshed
  useEffect(() => {
    if (!isUnlocked) return;

    const onUserActivity = () => resetAutoLock();
    window.addEventListener('mousemove', onUserActivity);
    window.addEventListener('keydown', onUserActivity);
    window.addEventListener('click', onUserActivity);

    resetAutoLock();

    return () => {
      window.removeEventListener('mousemove', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
      window.removeEventListener('click', onUserActivity);
      if (autoLockTimerRef.current) clearTimeout(autoLockTimerRef.current);
    };
  }, [isUnlocked, resetAutoLock]);

  // Load vault profile from server
  const fetchProfile = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch('/api/vault/profile');
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setIsInitialized(Boolean(data.profile?.isInitialized));
      }
    } catch (err: any) {
      console.error('Failed to fetch vault profile:', err);
      setError('Failed to connect to vault service.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Fetch folders
  const fetchFolders = useCallback(async () => {
    try {
      const res = await fetch('/api/vault/folders');
      if (res.ok) {
        const data = await res.json();
        setFolders(data.folders || []);
      }
    } catch (err) {
      console.error('Failed to fetch folders:', err);
    }
  }, []);

  // Fetch and decrypt items
  const fetchItems = useCallback(
    async (key: CryptoKey) => {
      try {
        const res = await fetch('/api/vault/items');
        if (!res.ok) return;
        const data = await res.json();
        const rawItems = data.items || [];

        const decryptedList: DecryptedVaultItem[] = [];

        for (const raw of rawItems) {
          try {
            const decryptedPayload = await decryptVaultPayload(raw.encryptedData, raw.iv, key);
            decryptedList.push({
              id: raw.id,
              category: raw.category as VaultCategory,
              title: raw.title,
              isFavorite: raw.isFavorite,
              folderId: raw.folderId,
              folderName: raw.folderName,
              linkedFileId: raw.linkedFileId,
              linkedFile: raw.linkedFile,
              deletedAt: raw.deletedAt,
              createdAt: raw.createdAt,
              updatedAt: raw.updatedAt,
              data: decryptedPayload,
              rawEncryptedData: raw.encryptedData,
              rawIv: raw.iv,
            });
          } catch (decErr) {
            console.error(`Failed to decrypt item ${raw.id}:`, decErr);
            // Item decrypt failed (e.g. corrupted ciphertext)
            decryptedList.push({
              id: raw.id,
              category: raw.category as VaultCategory,
              title: raw.title,
              isFavorite: raw.isFavorite,
              folderId: raw.folderId,
              folderName: raw.folderName,
              linkedFileId: raw.linkedFileId,
              linkedFile: raw.linkedFile,
              deletedAt: raw.deletedAt,
              createdAt: raw.createdAt,
              updatedAt: raw.updatedAt,
              data: { error: 'Decryption failed' },
              rawEncryptedData: raw.encryptedData,
              rawIv: raw.iv,
            });
          }
        }

        setItems(decryptedList);
      } catch (err) {
        console.error('Failed to load items:', err);
      }
    },
    []
  );

  // Security event logging helper
  const logAuditEvent = useCallback(async (eventType: string, details?: string) => {
    try {
      await fetch('/api/vault/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType, details }),
      });
    } catch {
      // Non-blocking
    }
  }, []);

  // 1. Initial Vault Setup (Master Password + Recovery Key generation)
  const setupVault = async (masterPassword: string): Promise<{ recoveryKey: string }> => {
    try {
      setIsLoading(true);
      setError(null);

      // Generate random salt for PBKDF2
      const salt = generateRandomBytes(16);
      const saltBase64 = bufferToBase64(salt);

      // Derive Master Key from password
      const masterKey = await deriveMasterKey(masterPassword, salt);

      // Generate random 256-bit Vault Key
      const newVaultKey = await generateVaultKey();

      // Wrap Vault Key with Master Key
      const { wrappedKey, iv: vaultKeyIv } = await wrapVaultKey(newVaultKey, masterKey);

      // Generate emergency recovery key (16 bytes hex formatted)
      const recoveryKey = generateRecoveryKey();
      const recoveryKeySalt = generateRandomBytes(16);
      const recoveryMasterKey = await deriveMasterKey(recoveryKey.replace(/-/g, ''), recoveryKeySalt);
      const { wrappedKey: recoveryWrappedKey, iv: recoveryIv } = await wrapVaultKey(
        newVaultKey,
        recoveryMasterKey
      );

      // Persist to server
      const res = await fetch('/api/vault/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salt: saltBase64,
          wrappedVaultKey: wrappedKey,
          vaultKeyIv,
          recoveryWrappedVaultKey: `${bufferToBase64(recoveryKeySalt)}:${recoveryWrappedKey}`,
          recoveryKeyIv: recoveryIv,
          autoLockMinutes: 15,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to save vault profile.');
      }

      const resData = await res.json();
      setProfile(resData.profile);
      setIsInitialized(true);
      setVaultKey(newVaultKey);
      setIsUnlocked(true);
      setItems([]);
      fetchFolders();

      await logAuditEvent('VAULT_INITIALIZED', 'Master password and recovery key generated');

      return { recoveryKey };
    } catch (err: any) {
      setError(err.message || 'Vault setup failed.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Unlock Vault with Master Password
  const unlockVault = async (masterPassword: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);

      if (!profile?.salt || !profile?.wrappedVaultKey || !profile?.vaultKeyIv) {
        throw new Error('Vault is not properly configured.');
      }

      const salt = base64ToBuffer(profile.salt);
      const masterKey = await deriveMasterKey(masterPassword, salt);

      try {
        const unwrapped = await unwrapVaultKey(
          profile.wrappedVaultKey,
          profile.vaultKeyIv,
          masterKey
        );
        setVaultKey(unwrapped);
        setIsUnlocked(true);
        await fetchItems(unwrapped);
        await fetchFolders();
        await logAuditEvent('VAULT_UNLOCKED', 'Unlocked via Master Password');
        return true;
      } catch {
        setError('Incorrect master password.');
        await logAuditEvent('VAULT_UNLOCK_FAILED', 'Invalid password attempt');
        return false;
      }
    } catch (err: any) {
      setError(err.message || 'Failed to unlock vault.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Unlock with Emergency Recovery Key
  const unlockWithRecoveryKey = async (
    recoveryKey: string,
    newMasterPassword?: string
  ): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);

      if (!profile?.recoveryWrappedVaultKey || !profile?.recoveryKeyIv) {
        throw new Error('No recovery key registered for this vault.');
      }

      const [recSaltBase64, recWrappedKey] = profile.recoveryWrappedVaultKey.split(':');
      const recSalt = base64ToBuffer(recSaltBase64);
      const cleanKey = recoveryKey.replace(/[\s-]/g, '').toUpperCase();
      const recMasterKey = await deriveMasterKey(cleanKey, recSalt);

      try {
        const unwrapped = await unwrapVaultKey(recWrappedKey, profile.recoveryKeyIv, recMasterKey);
        setVaultKey(unwrapped);
        setIsUnlocked(true);

        // If user also provided a new master password, re-wrap the vault key!
        if (newMasterPassword) {
          const newSalt = generateRandomBytes(16);
          const newMasterKey = await deriveMasterKey(newMasterPassword, newSalt);
          const { wrappedKey, iv: vaultKeyIv } = await wrapVaultKey(unwrapped, newMasterKey);

          await fetch('/api/vault/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              salt: bufferToBase64(newSalt),
              wrappedVaultKey: wrappedKey,
              vaultKeyIv,
            }),
          });
          await fetchProfile();
        }

        await fetchItems(unwrapped);
        await fetchFolders();
        await logAuditEvent('VAULT_RECOVERED', 'Unlocked using Recovery Key');
        return true;
      } catch {
        setError('Invalid recovery key.');
        return false;
      }
    } catch (err: any) {
      setError(err.message || 'Recovery failed.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Lock Vault (Zero-knowledge wipe)
  const lockVault = () => {
    setVaultKey(null);
    setIsUnlocked(false);
    setItems([]);
    if (autoLockTimerRef.current) clearTimeout(autoLockTimerRef.current);
    logAuditEvent('VAULT_LOCKED', 'Auto-locked or manual lock triggered');
  };

  // 5. Create Vault Item
  const createVaultItem = async (
    category: VaultCategory,
    title: string,
    data: Record<string, any>,
    folderId?: string | null,
    linkedFileId?: string | null
  ): Promise<boolean> => {
    if (!vaultKey) return false;
    try {
      const { encryptedData, iv } = await encryptVaultPayload(data, vaultKey);

      const res = await fetch('/api/vault/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          title,
          encryptedData,
          iv,
          folderId: folderId || null,
          linkedFileId: linkedFileId || null,
        }),
      });

      if (res.ok) {
        await fetchItems(vaultKey);
        await fetchFolders();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to create vault item:', err);
      return false;
    }
  };

  // 6. Update Vault Item
  const updateVaultItem = async (
    id: string,
    updates: {
      category?: VaultCategory;
      title?: string;
      data?: Record<string, any>;
      isFavorite?: boolean;
      folderId?: string | null;
      linkedFileId?: string | null;
    }
  ): Promise<boolean> => {
    if (!vaultKey) return false;
    try {
      const payload: any = { id };
      if (updates.category) payload.category = updates.category;
      if (updates.title) payload.title = updates.title;
      if (updates.isFavorite !== undefined) payload.isFavorite = updates.isFavorite;
      if (updates.folderId !== undefined) payload.folderId = updates.folderId;
      if (updates.linkedFileId !== undefined) payload.linkedFileId = updates.linkedFileId;

      if (updates.data) {
        const { encryptedData, iv } = await encryptVaultPayload(updates.data, vaultKey);
        payload.encryptedData = encryptedData;
        payload.iv = iv;
      }

      const res = await fetch('/api/vault/items', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        await fetchItems(vaultKey);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to update vault item:', err);
      return false;
    }
  };

  // 7. Delete Vault Item (soft delete or permanent)
  const deleteVaultItem = async (id: string, permanent: boolean = false): Promise<boolean> => {
    try {
      const res = await fetch(`/api/vault/items?id=${id}&permanent=${permanent}`, {
        method: 'DELETE',
      });
      if (res.ok && vaultKey) {
        await fetchItems(vaultKey);
        await fetchFolders();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to delete item:', err);
      return false;
    }
  };

  // 8. Restore Vault Item from trash
  const restoreVaultItem = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/vault/items?id=${id}&restore=true`, {
        method: 'DELETE',
      });
      if (res.ok && vaultKey) {
        await fetchItems(vaultKey);
        await fetchFolders();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to restore item:', err);
      return false;
    }
  };

  // 9. Toggle Favorite
  const toggleFavorite = async (id: string, currentVal: boolean): Promise<boolean> => {
    return await updateVaultItem(id, { isFavorite: !currentVal });
  };

  // 10. Folder Management
  const createFolder = async (name: string, color: string = '#3b82f6'): Promise<boolean> => {
    try {
      const res = await fetch('/api/vault/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, color }),
      });
      if (res.ok) {
        await fetchFolders();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to create folder:', err);
      return false;
    }
  };

  const deleteFolder = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/vault/folders?id=${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchFolders();
        if (vaultKey) await fetchItems(vaultKey);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to delete folder:', err);
      return false;
    }
  };

  const refreshVault = async () => {
    await fetchProfile();
    await fetchFolders();
    if (vaultKey) {
      await fetchItems(vaultKey);
    }
  };

  return (
    <VaultContext.Provider
      value={{
        isInitialized,
        isUnlocked,
        isLoading,
        error,
        vaultKey,
        items,
        folders,
        activeCategory,
        activeFolderId,
        searchFilter,
        setupVault,
        unlockVault,
        unlockWithRecoveryKey,
        lockVault,
        createVaultItem,
        updateVaultItem,
        deleteVaultItem,
        restoreVaultItem,
        toggleFavorite,
        createFolder,
        deleteFolder,
        refreshVault,
        setActiveCategory,
        setActiveFolderId,
        setSearchFilter,
        logAuditEvent,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
};

export const useVault = () => {
  const context = useContext(VaultContext);
  if (!context) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return context;
};
