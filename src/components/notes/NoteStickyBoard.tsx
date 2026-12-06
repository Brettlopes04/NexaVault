'use client';

import React, { useState, useEffect, useRef } from 'react';
import { NoteStickyData, NoteItemData } from '@/types/notes';
import { Plus, Pin, Minimize2, Maximize2, Trash2, ArrowUpRight, Palette, Sparkles, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NoteStickyBoardProps {
  onOpenConvertedNote?: (note: NoteItemData) => void;
}

const STICKY_COLORS = [
  { name: 'Yellow', value: '#fef08a', text: '#713f12', border: '#fde047' },
  { name: 'Mint', value: '#bbf7d0', text: '#14532d', border: '#86efac' },
  { name: 'Lavender', value: '#e9d5ff', text: '#581c87', border: '#d8b4fe' },
  { name: 'Coral', value: '#fed7aa', text: '#7c2d12', border: '#fdba74' },
  { name: 'Sky', value: '#bae6fd', text: '#0c4a6e', border: '#7dd3fc' },
  { name: 'Rose', value: '#fbcfe8', text: '#831843', border: '#f472b6' },
  { name: 'Dark Slate', value: '#1e293b', text: '#f1f5f9', border: '#475569' },
];

export const NoteStickyBoard: React.FC<NoteStickyBoardProps> = ({ onOpenConvertedNote }) => {
  const [stickies, setStickies] = useState<NoteStickyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeColor, setActiveColor] = useState('#fef08a');

  // Dragging state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ offsetX: number; offsetY: number }>({ offsetX: 0, offsetY: 0 });
  const boardRef = useRef<HTMLDivElement | null>(null);

  const loadStickies = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/notes/sticky');
      if (res.ok) {
        const data = await res.json();
        setStickies(data.stickies || []);
      }
    } catch (err) {
      console.error('Failed to load sticky notes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStickies();
  }, []);

  const handleCreateSticky = async () => {
    try {
      const defaultX = 40 + (stickies.length % 6) * 40;
      const defaultY = 40 + Math.floor(stickies.length / 6) * 40;

      const res = await fetch('/api/notes/sticky', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Quick sticky note idea...',
          color: activeColor,
          posX: defaultX,
          posY: defaultY,
          width: 230,
          height: 220,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setStickies((prev) => [data.sticky, ...prev]);
      }
    } catch (err) {
      console.error('Failed to create sticky note:', err);
    }
  };

  const handleUpdateSticky = async (id: string, updates: Partial<NoteStickyData>) => {
    setStickies((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    );

    try {
      await fetch('/api/notes/sticky', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      });
    } catch (err) {
      console.error('Failed to update sticky note:', err);
    }
  };

  const handleDeleteSticky = async (id: string) => {
    setStickies((prev) => prev.filter((s) => s.id !== id));
    try {
      await fetch(`/api/notes/sticky?id=${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Failed to delete sticky note:', err);
    }
  };

  const handleConvertToNote = async (stickyId: string) => {
    try {
      const res = await fetch('/api/notes/sticky', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'convert_to_note', stickyId }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.note && onOpenConvertedNote) {
          onOpenConvertedNote(data.note);
        } else {
          alert('Sticky note successfully converted to full note!');
        }
      }
    } catch (err) {
      console.error('Failed to convert sticky note:', err);
    }
  };

  // Drag handlers
  const handleMouseDown = (e: React.MouseEvent, id: string, posX: number, posY: number) => {
    if ((e.target as HTMLElement).tagName === 'TEXTAREA' || (e.target as HTMLElement).tagName === 'BUTTON') {
      return;
    }
    setDraggingId(id);
    dragOffsetRef.current = {
      offsetX: e.clientX - posX,
      offsetY: e.clientY - posY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingId || !boardRef.current) return;
    const boardRect = boardRef.current.getBoundingClientRect();
    const newX = Math.max(10, Math.min(boardRect.width - 240, e.clientX - dragOffsetRef.current.offsetX));
    const newY = Math.max(10, Math.min(boardRect.height - 180, e.clientY - dragOffsetRef.current.offsetY));

    setStickies((prev) =>
      prev.map((s) => (s.id === draggingId ? { ...s, posX: newX, posY: newY } : s))
    );
  };

  const handleMouseUp = () => {
    if (!draggingId) return;
    const current = stickies.find((s) => s.id === draggingId);
    if (current) {
      handleUpdateSticky(current.id, { posX: current.posX, posY: current.posY });
    }
    setDraggingId(null);
  };

  return (
    <div
      ref={boardRef}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      className="flex-1 relative h-full w-full bg-slate-950 overflow-auto select-none p-6"
      style={{
        backgroundImage: 'radial-gradient(#334155 1.5px, transparent 1.5px)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Top Floating Control Bar */}
      <div className="absolute top-4 left-6 right-6 z-20 flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Sticky Notes Corkboard</span>
              <span className="text-[10px] text-amber-300 font-mono bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-500/30">
                In-App Web Workspace (Non-OS Widget)
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Drag, resize, minimize, and convert ideas directly into full NexaVault documents.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Color Chooser */}
          <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
            {STICKY_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setActiveColor(c.value)}
                className="w-5 h-5 rounded-full border transition"
                style={{
                  backgroundColor: c.value,
                  borderColor: activeColor === c.value ? '#ffffff' : c.border,
                  transform: activeColor === c.value ? 'scale(1.2)' : 'scale(1)',
                }}
                title={c.name}
              />
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleCreateSticky}
            className="flex items-center gap-1.5 shadow-md shadow-amber-500/20 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold"
          >
            <Plus className="w-4 h-4" />
            <span>New Sticky</span>
          </Button>
        </div>
      </div>

      {/* Notice Banner */}
      <div className="mt-16 mb-4 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/40 border border-slate-800 text-[11px] text-slate-400 w-fit">
        <AlertCircle className="w-3.5 h-3.5 text-slate-500" />
        <span>Web-based corkboard notes are securely synced within your NexaVault sovereign account.</span>
      </div>

      {/* Sticky Cards Canvas */}
      <div className="relative min-h-[600px] w-full">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-xs">Loading sticky notes...</div>
        ) : stickies.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <p className="text-sm font-semibold text-slate-400">No sticky notes created yet.</p>
            <p className="text-xs text-slate-600">Click &quot;+ New Sticky&quot; above to capture a quick idea.</p>
          </div>
        ) : (
          stickies.map((s) => {
            const colorCfg = STICKY_COLORS.find((c) => c.value === s.color) || STICKY_COLORS[0];
            const isDark = s.color === '#1e293b';

            return (
              <div
                key={s.id}
                onMouseDown={(e) => handleMouseDown(e, s.id, s.posX, s.posY)}
                style={{
                  position: 'absolute',
                  left: `${s.posX}px`,
                  top: `${s.posY}px`,
                  width: `${s.width || 230}px`,
                  height: s.isMinimized ? '44px' : `${s.height || 220}px`,
                  backgroundColor: s.color,
                  borderColor: colorCfg.border,
                  zIndex: s.isPinned ? 15 : 10,
                }}
                className={`rounded-2xl border shadow-xl flex flex-col overflow-hidden transition-all duration-75 cursor-grab active:cursor-grabbing group ${
                  draggingId === s.id ? 'scale-105 shadow-2xl opacity-90' : ''
                }`}
              >
                {/* Header Bar */}
                <div
                  className="px-3 py-2 flex items-center justify-between shrink-0 border-b"
                  style={{
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.4)' : 'rgba(0, 0, 0, 0.06)',
                    borderColor: isDark ? '#334155' : 'rgba(0, 0, 0, 0.08)',
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleUpdateSticky(s.id, { isPinned: !s.isPinned })}
                      className={`p-1 rounded transition ${
                        s.isPinned
                          ? 'text-amber-600 bg-amber-400/30'
                          : isDark
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                      title={s.isPinned ? 'Unpin sticky' : 'Pin to top'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <span
                      className="text-[11px] font-bold font-mono tracking-tight truncate max-w-[90px]"
                      style={{ color: colorCfg.text }}
                    >
                      {s.isMinimized ? (s.text.split('\n')[0] || 'Sticky') : 'Sticky Note'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* Convert to full note */}
                    <button
                      type="button"
                      onClick={() => handleConvertToNote(s.id)}
                      className={`p-1 rounded transition ${
                        isDark ? 'text-slate-400 hover:text-indigo-400' : 'text-slate-600 hover:text-slate-950'
                      }`}
                      title="Convert to full NexaVault Note"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {/* Minimize / Expand */}
                    <button
                      type="button"
                      onClick={() => handleUpdateSticky(s.id, { isMinimized: !s.isMinimized })}
                      className={`p-1 rounded transition ${
                        isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                      }`}
                      title={s.isMinimized ? 'Expand' : 'Minimize'}
                    >
                      {s.isMinimized ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDeleteSticky(s.id)}
                      className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-500/10 transition"
                      title="Delete sticky note"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Body Area */}
                {!s.isMinimized && (
                  <div className="flex-1 p-2.5 flex flex-col">
                    <textarea
                      value={s.text}
                      onChange={(e) =>
                        setStickies((prev) =>
                          prev.map((item) => (item.id === s.id ? { ...item, text: e.target.value } : item))
                        )
                      }
                      onBlur={(e) => handleUpdateSticky(s.id, { text: e.target.value })}
                      placeholder="Write your note..."
                      style={{ color: colorCfg.text }}
                      className="w-full flex-1 bg-transparent border-none outline-none resize-none text-xs font-medium leading-relaxed placeholder-slate-500 select-text"
                    />

                    {/* Color palette strip at bottom */}
                    <div className="pt-1 border-t flex items-center justify-between opacity-0 group-hover:opacity-100 transition duration-150">
                      <div className="flex items-center gap-1">
                        {STICKY_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => handleUpdateSticky(s.id, { color: c.value })}
                            className="w-3.5 h-3.5 rounded-full border border-black/10 transition hover:scale-110"
                            style={{ backgroundColor: c.value }}
                          />
                        ))}
                      </div>

                      <span className="text-[9px] text-slate-500 font-mono">
                        {new Date(s.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
