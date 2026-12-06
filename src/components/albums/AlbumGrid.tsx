'use client';

import React from 'react';
import { BookOpen, Plus, Trash2, Image as ImageIcon } from 'lucide-react';

interface AlbumGridProps {
  albums: Array<any>;
  onOpenCreateAlbumModal: () => void;
  onSelectAlbum: (album: any) => void;
  onDeleteAlbum: (albumId: string) => void;
}

export const AlbumGrid: React.FC<AlbumGridProps> = ({
  albums,
  onOpenCreateAlbumModal,
  onSelectAlbum,
  onDeleteAlbum,
}) => {
  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white">Photo Albums</h2>
          <p className="text-xs text-slate-400">Organize memories into custom collections</p>
        </div>
        <button
          onClick={onOpenCreateAlbumModal}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl flex items-center gap-2 transition shadow-lg shadow-indigo-600/30 text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>New Album</span>
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
          <div className="w-20 h-20 rounded-3xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-center text-indigo-400">
            <BookOpen className="w-10 h-10" />
          </div>
          <h3 className="text-xl font-bold text-white">No albums created</h3>
          <p className="text-sm text-slate-400 max-w-sm">
            Group photos and videos into custom albums like Vacations, Birthdays, or College.
          </p>
          <button
            onClick={onOpenCreateAlbumModal}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl flex items-center gap-2 transition shadow-lg shadow-indigo-600/30 text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Album</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {albums.map((album) => (
            <div
              key={album.id}
              onClick={() => onSelectAlbum(album)}
              className="group bg-slate-800/40 border border-slate-700/50 hover:border-indigo-500/50 rounded-2xl overflow-hidden cursor-pointer transition duration-200 shadow-sm hover:shadow-indigo-500/10 flex flex-col"
            >
              {/* Cover Photo Frame */}
              <div className="h-44 bg-slate-900 flex items-center justify-center relative overflow-hidden">
                {album.coverPhoto ? (
                  <img
                    src={`/api/files/${album.coverPhoto.id}/preview?type=thumb`}
                    alt={album.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <ImageIcon className="w-12 h-12 text-slate-700" />
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAlbum(album.id);
                  }}
                  className="absolute top-2.5 right-2.5 p-1.5 bg-slate-950/70 hover:bg-rose-600 text-slate-300 hover:text-white rounded-lg opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Title & Count */}
              <div className="p-4 flex flex-col justify-between flex-1 bg-slate-800/80">
                <h3 className="font-semibold text-sm text-slate-200 group-hover:text-indigo-400 transition truncate">
                  {album.name}
                </h3>
                <p className="text-xs text-slate-400 mt-1">{album.itemCount} items</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
