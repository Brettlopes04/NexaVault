'use client';

import React, { useMemo, useState } from 'react';
import { Image as ImageIcon, Film, Calendar, Plus, Play, Star } from 'lucide-react';
import { clsx } from 'clsx';
import { PhotoTimelineGroup } from '@/lib/services/photoService';

interface PhotoTimelineProps {
  timeline: PhotoTimelineGroup[];
  onOpenLightbox: (item: any) => void;
  onOpenUploadModal: () => void;
}

export const PhotoTimeline: React.FC<PhotoTimelineProps> = ({
  timeline,
  onOpenLightbox,
  onOpenUploadModal,
}) => {
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photos' | 'videos'>('all');
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  const filteredTimeline = useMemo(() => {
    if (mediaFilter === 'all') return timeline;
    return timeline
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          mediaFilter === 'videos' ? Boolean(item.isVideo) : !item.isVideo
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [timeline, mediaFilter]);

  const totalItems = useMemo(
    () => timeline.reduce((acc, g) => acc + g.items.length, 0),
    [timeline]
  );

  if (timeline.length === 0) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-8 space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-[var(--nv-accent-soft)] border border-[#635BFF]/20 flex items-center justify-center text-[#635BFF]">
          <ImageIcon className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-semibold text-[var(--nv-text)]">No photos or videos yet</h2>
        <p className="text-sm text-[var(--nv-text-muted)] max-w-sm">
          Upload your photos and videos to organize them in a clean chronological media gallery.
        </p>
        <button
          onClick={onOpenUploadModal}
          className="px-4 py-2.5 bg-[#635BFF] hover:bg-[#5249F5] text-white text-sm font-semibold rounded-xl flex items-center gap-2 shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>Upload Photos &amp; Videos</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Gallery Header & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--nv-border)]">
        <div>
          <h1 className="text-lg font-semibold text-[var(--nv-text)]">Photos &amp; Media</h1>
          <p className="text-xs text-[var(--nv-text-muted)]">{totalItems} media items in your library</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-[var(--nv-surface-2)] border border-[var(--nv-border)] rounded-xl p-1 text-xs">
            {(
              [
                ['all', 'All Media'],
                ['photos', 'Photos'],
                ['videos', 'Videos'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setMediaFilter(id)}
                className={clsx(
                  'px-3 py-1 rounded-lg font-medium transition',
                  mediaFilter === id
                    ? 'bg-[#635BFF] text-white shadow-xs'
                    : 'text-[var(--nv-text-muted)] hover:text-[var(--nv-text)]'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={onOpenUploadModal}
            className="px-3.5 py-2 bg-[#635BFF] hover:bg-[#5249F5] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Media</span>
          </button>
        </div>
      </div>

      {filteredTimeline.length === 0 ? (
        <div className="py-16 text-center text-sm text-[var(--nv-text-muted)]">
          No {mediaFilter} found in your library.
        </div>
      ) : (
        <div className="space-y-8">
          {filteredTimeline.map((group) => (
            <section key={group.dateKey} className="space-y-3">
              {/* Clean Sticky Date Header (top-0 inside <main> so it never overlaps items below!) */}
              <div className="sticky top-0 z-10 bg-[var(--nv-bg)]/95 backdrop-blur-md py-2 border-b border-[var(--nv-border)] flex items-center gap-2 text-xs font-semibold text-[var(--nv-text)]">
                <Calendar className="w-4 h-4 text-[#635BFF] shrink-0" />
                <span>{group.title}</span>
                <span className="text-[11px] font-normal text-[var(--nv-text-muted)]">
                  ({group.items.length})
                </span>
              </div>

              {/* Media Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {group.items.map((item) => {
                  const isBroken = brokenIds[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => onOpenLightbox(item)}
                      className="group flex flex-col bg-[var(--nv-surface)] border border-[var(--nv-border)] hover:border-[#635BFF]/60 rounded-xl overflow-hidden cursor-pointer shadow-[var(--nv-shadow-sm)] hover:shadow-[var(--nv-shadow-md)] transition-all duration-150"
                    >
                      <div className="relative aspect-square bg-[var(--nv-surface-2)] overflow-hidden flex items-center justify-center">
                        {item.isVideo ? (
                          <>
                            <video
                              src={`/api/files/${item.id}/preview#t=0.5`}
                              preload="metadata"
                              muted
                              playsInline
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition">
                              <div className="w-10 h-10 rounded-full bg-black/65 border border-white/25 flex items-center justify-center text-white shadow-lg">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </div>
                            </div>
                            <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-black/70 backdrop-blur-xs rounded-md text-[10px] font-medium text-white flex items-center gap-1">
                              <Film className="w-3 h-3 text-violet-300" />
                              <span>Video</span>
                            </div>
                          </>
                        ) : isBroken ? (
                          <div className="flex flex-col items-center justify-center gap-1.5 text-[var(--nv-text-muted)] p-3">
                            <ImageIcon className="w-7 h-7 opacity-50" />
                            <span className="text-[10px] truncate max-w-full">{item.extension?.toUpperCase() || 'IMAGE'}</span>
                          </div>
                        ) : (
                          <img
                            src={`/api/files/${item.id}/preview?type=thumb`}
                            alt={item.name}
                            loading="lazy"
                            onError={() =>
                              setBrokenIds((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}

                        {item.isFavorite && (
                          <div className="absolute top-2 left-2 p-1 rounded-full bg-black/55">
                            <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                          </div>
                        )}
                      </div>

                      {/* Clean Non-Overlapping Footer Caption */}
                      <div className="px-2.5 py-2 border-t border-[var(--nv-border)] bg-[var(--nv-surface)]">
                        <p className="text-xs font-medium text-[var(--nv-text)] truncate" title={item.name}>
                          {item.name}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
