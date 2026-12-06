'use client';

import React, { useState } from 'react';
import { FileText, Copy, Check, ArrowRight, X, Sparkles, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NoteOcrModalProps {
  isOpen: boolean;
  onClose: () => void;
  recognizedText: string;
  confidence: number;
  previewImage?: string;
  onInsertText: (text: string) => void;
  onReplaceStrokes: (text: string) => void;
}

export const NoteOcrModal: React.FC<NoteOcrModalProps> = ({
  isOpen,
  onClose,
  recognizedText: initialText,
  confidence,
  previewImage,
  onInsertText,
  onReplaceStrokes,
}) => {
  const [editedText, setEditedText] = useState(initialText);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    setEditedText(initialText);
  }, [initialText]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(editedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Recognized Handwriting</h3>
              <p className="text-xs text-slate-400">Review and edit recognized text before insertion</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-semibold border ${
                confidence >= 75
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : confidence >= 40
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              {confidence}% Confidence
            </span>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Thumbnail Preview of Handwriting */}
        {previewImage && (
          <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800 flex flex-col items-center justify-center">
            <span className="text-[10px] text-slate-500 uppercase font-mono tracking-wider mb-1">
              Source Strokes Preview
            </span>
            <img
              src={previewImage}
              alt="Source handwriting"
              className="max-h-28 object-contain rounded-lg"
            />
          </div>
        )}

        {/* Editable Recognized Textarea */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <label className="font-medium">Recognized Text</label>
            <button
              type="button"
              onClick={handleCopy}
              className="text-slate-400 hover:text-white flex items-center gap-1 transition text-xs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>
          <textarea
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
            placeholder="No recognized text detected. You can type here directly..."
            rows={5}
            className="w-full px-4 py-3 bg-slate-800/80 border border-slate-700/80 rounded-2xl text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition leading-relaxed font-sans"
          />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onInsertText(editedText);
              onClose();
            }}
            disabled={!editedText.trim()}
          >
            Insert into Note
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onReplaceStrokes(editedText);
              onClose();
            }}
            disabled={!editedText.trim()}
            leftIcon={<ArrowRight className="w-4 h-4" />}
          >
            Replace Drawing
          </Button>
        </div>
      </div>
    </div>
  );
};
