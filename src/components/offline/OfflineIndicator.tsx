'use client';

import React from 'react';
import { Wifi, WifiOff, RefreshCw, AlertCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { useOfflineSync } from '@/lib/offline/useOfflineSync';

interface OfflineIndicatorProps {
  onOpenSyncModal: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ onOpenSyncModal }) => {
  const { isOnline, status, pendingCount, conflictCount } = useOfflineSync();

  return (
    <button
      onClick={onOpenSyncModal}
      className={clsx(
        'px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm',
        conflictCount > 0
          ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
          : status === 'SYNCING'
          ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/20'
          : isOnline
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
          : 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20 animate-pulse'
      )}
      title="Click to open Offline & Sync Center"
    >
      {conflictCount > 0 ? (
        <>
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 animate-bounce" />
          <span className="hidden sm:inline">{conflictCount} Conflict{conflictCount > 1 ? 's' : ''}</span>
        </>
      ) : status === 'SYNCING' ? (
        <>
          <RefreshCw className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
          <span className="hidden sm:inline">Syncing...</span>
        </>
      ) : isOnline ? (
        <>
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
          <Wifi className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Online</span>
        </>
      ) : (
        <>
          <span className="w-2 h-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400/50 animate-ping" />
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline {pendingCount > 0 ? `(${pendingCount})` : ''}</span>
        </>
      )}
    </button>
  );
};
