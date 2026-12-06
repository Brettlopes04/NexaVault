'use client';

import React from 'react';
import { NotePageStyle } from '@/types/notes';
import { Palette, X, Layout, AlignLeft, Type, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NotePageStyleModalProps {
  isOpen: boolean;
  onClose: () => void;
  style: NotePageStyle;
  onChangeStyle: (newStyle: NotePageStyle) => void;
}

const PAPER_COLORS = [
  { name: 'Default Dark', value: '#0f172a' },
  { name: 'Slate Blue', value: '#1e293b' },
  { name: 'Warm Cream', value: '#1a1915' },
  { name: 'Mint Tint', value: '#062e24' },
  { name: 'Midnight', value: '#020617' },
  { name: 'Royal Purple', value: '#2e1065' },
];

export const NotePageStyleModal: React.FC<NotePageStyleModalProps> = ({
  isOpen,
  onClose,
  style,
  onChangeStyle,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-indigo-400" />
            <h3 className="text-base font-bold text-white tracking-tight">Page Style &amp; Background</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Paper Background Pattern */}
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-2">Paper Background Texture</label>
          <div className="grid grid-cols-4 gap-2">
            {(['plain', 'lined', 'grid', 'dotted'] as const).map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => onChangeStyle({ ...style, paperBackground: bg })}
                className={`py-2 px-3 rounded-xl border text-xs font-medium capitalize flex flex-col items-center gap-1 transition ${
                  style.paperBackground === bg
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <span>{bg}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Paper Background Color */}
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-2">Paper Tone</label>
          <div className="flex items-center gap-2 flex-wrap">
            {PAPER_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => onChangeStyle({ ...style, paperColor: c.value })}
                className="w-7 h-7 rounded-full border transition flex items-center justify-center"
                style={{
                  backgroundColor: c.value,
                  borderColor: style.paperColor === c.value ? '#ffffff' : '#475569',
                  transform: style.paperColor === c.value ? 'scale(1.15)' : 'scale(1)',
                }}
                title={c.name}
              />
            ))}
          </div>
        </div>

        {/* Margins */}
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-2 flex items-center gap-1.5">
            <Layout className="w-3.5 h-3.5 text-slate-400" />
            <span>Page Margins</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['compact', 'normal', 'wide'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeStyle({ ...style, margins: m })}
                className={`py-1.5 rounded-xl border text-xs font-medium capitalize transition ${
                  style.margins === m
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Typography: Font Size & Spacing */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-2 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-slate-400" />
              <span>Font Size</span>
            </label>
            <select
              value={style.fontSize || 'base'}
              onChange={(e) => onChangeStyle({ ...style, fontSize: e.target.value as any })}
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="sm">Small</option>
              <option value="base">Normal (Base)</option>
              <option value="lg">Large</option>
              <option value="xl">Extra Large</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-2 flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-slate-400" />
              <span>Line Spacing</span>
            </label>
            <select
              value={style.lineSpacing || 'normal'}
              onChange={(e) => onChangeStyle({ ...style, lineSpacing: e.target.value as any })}
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="normal">Normal</option>
              <option value="relaxed">Relaxed</option>
              <option value="loose">Loose</option>
            </select>
          </div>
        </div>

        {/* Thumbnail Appearance Mode */}
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-2 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
            <span>Card Thumbnail Mode</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['preview', 'snippet', 'minimal'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeStyle({ ...style, thumbnailMode: mode })}
                className={`py-1.5 rounded-xl border text-xs font-medium capitalize transition ${
                  style.thumbnailMode === mode
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
