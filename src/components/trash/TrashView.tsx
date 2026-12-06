'use client';

import React from 'react';
import { Trash2, RefreshCw, AlertCircle, FileText, Folder } from 'lucide-react';

interface TrashViewProps {
  trashItems: Array<any>;
  onRestore: (trashRecordId: string) => void;
  onDeleteForever: (trashRecordId: string) => void;
  onEmptyTrash: () => void;
}

export const TrashView: React.FC<TrashViewProps> = ({
  trashItems,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}) => {
  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white">Trash</h2>
          <p className="text-xs text-slate-400">Items in trash are automatically purged after 30 days</p>
        </div>
        {trashItems.length > 0 && (
          <button
            onClick={onEmptyTrash}
            className="px-4 py-2 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Empty Trash</span>
          </button>
        )}
      </div>

      {trashItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
          <div className="w-20 h-20 rounded-3xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-center text-slate-500">
            <Trash2 className="w-10 h-10" />
          </div>
          <h3 className="text-xl font-bold text-white">Trash is empty</h3>
          <p className="text-sm text-slate-400 max-w-sm">Items you delete will move here before permanent purge.</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800">
          {trashItems.map((rec) => (
            <div key={rec.id} className="p-4 flex items-center justify-between hover:bg-slate-800/50 transition">
              <div className="flex items-center gap-3.5 overflow-hidden">
                {rec.type === 'file' ? (
                  <FileText className="w-6 h-6 text-indigo-400 shrink-0" />
                ) : (
                  <Folder className="w-6 h-6 text-violet-400 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-200 truncate">{rec.item?.name}</p>
                  <p className="text-xs text-slate-400">
                    Deleted on {new Date(rec.deletedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => onRestore(rec.id)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-indigo-400 font-medium rounded-xl text-xs flex items-center gap-1 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
                <button
                  onClick={() => onDeleteForever(rec.id)}
                  className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-xl text-xs font-medium flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Forever</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
