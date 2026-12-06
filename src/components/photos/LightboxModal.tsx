'use client';

import React from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Star,
  Trash2,
  Info,
  Camera,
  Calendar,
  MapPin,
  Maximize2,
  BookPlus,
} from 'lucide-react';
import { clsx } from 'clsx';

interface LightboxModalProps {
  item: any | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: (item: any) => void;
  onShare: (item: any) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (item: any) => void;
  onAddToAlbum?: (item: any) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  item,
  onClose,
  onPrev,
  onNext,
  onDownload,
  onShare,
  onToggleFavorite,
  onDelete,
  onAddToAlbum,
}) => {
  const [showInfo, setShowInfo] = React.useState(false);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onPrev, onNext]);

  if (!item) return null;

  const isVideo = item.isVideo;
  const meta = item.photoMetadata || {};

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex flex-col justify-between animate-in fade-in duration-200 select-none">
      {/* Top Floating Control Bar */}
      <div className="p-4 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 z-20">
        <div className="flex items-center gap-3 overflow-hidden">
          <p className="text-sm font-semibold text-white truncate">{item.name}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onToggleFavorite(item.id)}
            className="p-2 text-slate-400 hover:text-amber-400 rounded-xl hover:bg-slate-800"
          >
            <Star className={clsx('w-5 h-5', item.isFavorite && 'text-amber-400 fill-amber-400')} />
          </button>
          {onAddToAlbum && (
            <button
              onClick={() => onAddToAlbum(item)}
              title="Add to Album"
              className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800"
            >
              <BookPlus className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => onShare(item)}
            className="p-2 text-slate-400 hover:text-indigo-400 rounded-xl hover:bg-slate-800"
          >
            <Share2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => onDownload(item)}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
          >
            <Download className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowInfo(!showInfo)}
            className={clsx(
              'p-2 rounded-xl hover:bg-slate-800 transition',
              showInfo ? 'text-indigo-400 bg-indigo-600/20' : 'text-slate-400 hover:text-white'
            )}
          >
            <Info className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              onDelete(item);
              onClose();
            }}
            title="Delete photo"
            className="p-2 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-slate-800 transition"
          >
            <Trash2 className="w-5 h-5" />
          </button>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 ml-2">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Viewport & Optional EXIF Drawer */}
      <div className="flex-1 flex items-center justify-between relative overflow-hidden">
        {/* Previous Button */}
        <button
          onClick={onPrev}
          className="absolute left-4 z-20 p-3 bg-slate-900/70 border border-slate-700/60 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 shadow-xl transition"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* Media Container */}
        <div className="flex-1 h-full flex items-center justify-center p-6">
          {isVideo ? (
            <video
              controls
              autoPlay
              src={`/api/files/${item.id}/download`}
              poster={`/api/files/${item.id}/preview?type=preview`}
              className="max-w-full max-h-full rounded-2xl shadow-2xl"
            />
          ) : (
            <img
              src={`/api/files/${item.id}/preview?type=preview`}
              alt={item.name}
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
            />
          )}
        </div>

        {/* Next Button */}
        <button
          onClick={onNext}
          className="absolute right-4 z-20 p-3 bg-slate-900/70 border border-slate-700/60 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 shadow-xl transition"
        >
          <ChevronRight className="w-6 h-6" />
        </button>

        {/* EXIF Information Sidebar */}
        {showInfo && (
          <aside className="w-80 h-full bg-slate-900 border-l border-slate-800 p-6 space-y-6 overflow-y-auto animate-in slide-in-from-right duration-200 z-20">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Photo Details</h3>

            <div className="space-y-4 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400 font-medium">Captured</p>
                  <p className="text-white font-semibold">
                    {new Date(item.capturedAt || item.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              {(meta.cameraMake || meta.cameraModel) && (
                <div className="flex items-start gap-3">
                  <Camera className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400 font-medium">Camera</p>
                    <p className="text-white font-semibold">
                      {meta.cameraMake} {meta.cameraModel}
                    </p>
                  </div>
                </div>
              )}

              {(meta.width || meta.height) && (
                <div className="flex items-start gap-3">
                  <Maximize2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400 font-medium">Dimensions</p>
                    <p className="text-white font-semibold">
                      {meta.width} × {meta.height} px
                    </p>
                  </div>
                </div>
              )}

              {meta.latitude && meta.longitude && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-400 font-medium">Location GPS</p>
                    <p className="text-white font-semibold font-mono">
                      {meta.latitude.toFixed(4)}, {meta.longitude.toFixed(4)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
