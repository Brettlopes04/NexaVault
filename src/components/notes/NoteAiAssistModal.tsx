'use client';

import React, { useState } from 'react';
import {
  X,
  Sparkles,
  ArrowRight,
  Check,
  Copy,
  RotateCcw,
  Edit3,
  Shield,
  Loader2,
  FileText,
  List,
  CheckSquare,
  Globe,
  Sliders,
  Type,
  BookOpen,
  HelpCircle,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { NoteAiAction, NoteTone } from '@/lib/services/ai/noteAiService';

interface NoteAiAssistModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedText: string;
  noteTitle: string;
  onApplyTransformation: (replacementText: string, action: NoteAiAction) => void;
}

const AI_ACTIONS: Array<{ id: NoteAiAction; label: string; icon: any; category: 'write' | 'structure' | 'extract' | 'study' }> = [
  // Writing
  { id: 'summarize', label: 'Summarize', icon: FileText, category: 'write' },
  { id: 'rewrite', label: 'Rewrite', icon: Edit3, category: 'write' },
  { id: 'improve_clarity', label: 'Improve Clarity', icon: Sparkles, category: 'write' },
  { id: 'expand', label: 'Expand', icon: Sliders, category: 'write' },
  { id: 'shorten', label: 'Shorten', icon: ArrowRight, category: 'write' },
  { id: 'correct_spelling_grammar', label: 'Fix Spelling & Grammar', icon: Check, category: 'write' },
  { id: 'change_tone', label: 'Change Tone', icon: Type, category: 'write' },
  { id: 'translate', label: 'Translate', icon: Globe, category: 'write' },

  // Structure
  { id: 'generate_outline', label: 'Generate Outline', icon: List, category: 'structure' },
  { id: 'convert_to_bullets', label: 'Convert to Bullets', icon: List, category: 'structure' },
  { id: 'convert_to_checklist', label: 'Convert to Checklist', icon: CheckSquare, category: 'structure' },
  { id: 'suggest_title', label: 'Suggest Titles', icon: Type, category: 'structure' },

  // Extract & Study
  { id: 'extract_action_items', label: 'Extract Action Items', icon: CheckSquare, category: 'extract' },
  { id: 'generate_study_guide', label: 'Study Guide', icon: BookOpen, category: 'study' },
  { id: 'generate_questions', label: 'Generate Questions', icon: HelpCircle, category: 'study' },
];

const TONES: Array<{ id: NoteTone; label: string }> = [
  { id: 'professional', label: 'Professional' },
  { id: 'executive', label: 'Executive' },
  { id: 'academic', label: 'Academic' },
  { id: 'friendly', label: 'Friendly' },
  { id: 'casual', label: 'Casual' },
];

const LANGUAGES = ['Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Japanese', 'Chinese'];

export const NoteAiAssistModal: React.FC<NoteAiAssistModalProps> = ({
  isOpen,
  onClose,
  selectedText,
  noteTitle,
  onApplyTransformation,
}) => {
  const [activeAction, setActiveAction] = useState<NoteAiAction>('summarize');
  const [selectedTone, setSelectedTone] = useState<NoteTone>('professional');
  const [selectedLanguage, setSelectedLanguage] = useState('Spanish');
  const [isLoading, setIsLoading] = useState(false);
  const [suggestedText, setSuggestedText] = useState<string | null>(null);
  const [providerName, setProviderName] = useState<string | null>(null);
  const [isEditingSuggestion, setIsEditingSuggestion] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const runAiTransformation = async (actionToRun: NoteAiAction = activeAction) => {
    setIsLoading(true);
    setErrorMessage(null);
    setSuggestedText(null);
    setIsEditingSuggestion(false);

    try {
      const res = await fetch('/api/notes/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: selectedText,
          action: actionToRun,
          tone: selectedTone,
          targetLanguage: selectedLanguage,
          noteTitle,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'AI assistance failed.');
      }

      setSuggestedText(data.suggestedText);
      setEditedText(data.suggestedText);
      setProviderName(data.provider);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to process AI request.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = () => {
    const textToCopy = isEditingSuggestion ? editedText : suggestedText;
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApply = () => {
    const finalText = isEditingSuggestion ? editedText : suggestedText;
    if (!finalText) return;
    onApplyTransformation(finalText, activeAction);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* 1. Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>AI Note Assist</span>
                <span className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 px-2 py-0.5 rounded-full font-mono">
                  {providerName || 'Universal Model'}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Transform, summarize, structure, or translate note content with privacy boundaries
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Privacy Disclosure Banner */}
        <div className="px-6 py-2 bg-slate-950/60 border-b border-slate-800/80 flex items-center gap-2 text-[11px] text-slate-400">
          <Shield className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
          <span>
            <strong>Privacy Protected:</strong> Only the current selection is analyzed. Credentials, passwords, and SecureVault secrets are strictly filtered.
          </span>
        </div>

        {/* 3. Action Toolbar Strip */}
        <div className="px-6 py-3 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 overflow-x-auto">
          {/* Action Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            {AI_ACTIONS.map((act) => {
              const isSelected = activeAction === act.id;
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  onClick={() => {
                    setActiveAction(act.id);
                    runAiTransformation(act.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition flex-shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-slate-800/60 hover:bg-slate-800 text-slate-300 border border-slate-700/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>

          {/* Conditional Sub-selectors: Tone or Language */}
          <div className="flex items-center gap-2">
            {activeAction === 'change_tone' && (
              <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
                <span className="text-[10px] text-slate-400 font-bold px-1.5">Tone:</span>
                {TONES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setSelectedTone(t.id);
                      runAiTransformation(activeAction);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition ${
                      selectedTone === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {activeAction === 'translate' && (
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={selectedLanguage}
                  onChange={(e) => {
                    setSelectedLanguage(e.target.value);
                    runAiTransformation(activeAction);
                  }}
                  className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1 text-slate-200 text-xs outline-none"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* 4. Side-by-Side Comparison Workspace */}
        <div className="p-6 flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Original Text */}
          <div className="flex flex-col bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800/80 pb-2">
              <span className="font-bold uppercase tracking-wider text-slate-300">Original Content</span>
              <span className="font-mono text-[10px] text-slate-500">{selectedText.length} characters</span>
            </div>
            <div className="flex-1 overflow-y-auto text-xs text-slate-300 leading-relaxed font-sans whitespace-pre-wrap max-h-80 select-text">
              {selectedText || <span className="text-slate-600 italic">No text selected. Using whole note content.</span>}
            </div>
          </div>

          {/* Right: Suggested AI Transformation */}
          <div className="flex flex-col bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-1.5 text-indigo-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span className="font-bold uppercase tracking-wider">Suggested Transformation</span>
              </div>
              <div className="flex items-center gap-2">
                {suggestedText && (
                  <button
                    onClick={() => setIsEditingSuggestion(!isEditingSuggestion)}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg border transition ${
                      isEditingSuggestion
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'text-slate-400 hover:text-white border-slate-700'
                    }`}
                  >
                    {isEditingSuggestion ? 'Done Editing' : 'Edit Before Apply'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-80 select-text">
              {isLoading ? (
                <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                  <span className="text-xs font-medium">Generating intelligent transformation...</span>
                </div>
              ) : errorMessage ? (
                <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-bold text-rose-200">
                    <AlertCircle className="w-4 h-4" />
                    <span>Transformation Error</span>
                  </div>
                  <p>{errorMessage}</p>
                </div>
              ) : isEditingSuggestion ? (
                <textarea
                  rows={10}
                  value={editedText}
                  onChange={(e) => setEditedText(e.target.value)}
                  className="w-full h-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white leading-relaxed outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              ) : suggestedText ? (
                <div className="text-xs text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                  {suggestedText}
                </div>
              ) : (
                <div className="py-20 text-center text-slate-500 text-xs space-y-2">
                  <Sparkles className="w-8 h-8 mx-auto text-slate-700" />
                  <p>Choose an action from the toolbar above to generate AI suggestions.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 5. Footer Controls */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => runAiTransformation(activeAction)}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Regenerate</span>
            </button>
            <button
              onClick={handleCopy}
              disabled={!suggestedText}
              className="px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              Reject & Close
            </button>
            <button
              onClick={handleApply}
              disabled={!suggestedText || isLoading}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Accept & Apply</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
