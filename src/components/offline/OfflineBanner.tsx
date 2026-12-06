'use client';

import React, { useState } from 'react';
import { WifiOff, X, RefreshCw, Layers } from 'lucide-react';
import { useOfflineSync } from '@/lib/offline/useOfflineSync';

interface OfflineBannerProps {
  onOpenSyncModal: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ onOpenSyncModal }) => {
  const { isOnline, pendingCount, syncNow, status } = useOfflineSync();
  const [dismissed, setDismissed] = useState(false);

  if (isOnline || dismissed) return null;

  return (
    <div className="bg-gradient-to-r from-amber-600/90 to-amber-700/90 text-amber-50 px-4 py-2 text-xs flex items-center justify-between shadow-md border-b border-amber-500/40 z-20 shrink-0">
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 text-amber-200 animate-pulse" />
        <span className="font-semibold">
          You are currently offline.
        </span>
        <span className="hidden sm:inline text-amber-200">
          Viewing previously cached files. {pendingCount > 0 ? `${pendingCount} changes queued for sync.` : 'All changes will sync automatically upon reconnection.'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onOpenSyncModal}
          className="px-2.5 py-1 bg-amber-800/80 hover:bg-amber-900 rounded-lg text-amber-100 font-semibold text-[11px] transition flex items-center gap-1.5"
        >
          <Layers className="w-3 h-3" />
          <span>Sync Center</span>
        </button>

        <button
          onClick={() => setDismissed(true)}
          className="p-1 hover:bg-amber-800/60 rounded text-amber-200 hover:text-white transition"
          title="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
