'use client';

import React, { useState, useEffect } from 'react';
import { NoteTemplateDefinition, UniversalNoteSchema, NotePageStyle } from '@/types/notes';
import { X, Plus, Copy, Trash2, Edit3, Check, Sparkles, FileText, Calendar, Briefcase, GraduationCap, BookOpen, Search, ShoppingCart, Compass, Feather, Clock, CheckSquare, Grid, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NoteTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTemplate: (template: NoteTemplateDefinition) => void;
}

const CATEGORY_TABS = ['All', 'Productivity', 'Personal', 'Academic', 'Paper Styles', 'Custom'] as const;

export const NoteTemplatesModal: React.FC<NoteTemplatesModalProps> = ({
  isOpen,
  onClose,
  onApplyTemplate,
}) => {
  const [templates, setTemplates] = useState<NoteTemplateDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Custom template creation/edit state
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCategory, setCustomCategory] = useState('Custom');
  const [customBody, setCustomBody] = useState('');
  const [customPaper, setCustomPaper] = useState<'plain' | 'lined' | 'grid' | 'dotted'>('plain');

  const loadTemplates = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/notes/templates');
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } catch (err) {
      console.error('Failed to load templates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTemplates();
      setIsCreatingCustom(false);
    }
  }, [isOpen]);

  const handleDuplicate = async (templateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch('/api/notes/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'duplicate', templateId }),
      });
      if (res.ok) {
        loadTemplates();
      }
    } catch (err) {
      console.error('Failed to duplicate template:', err);
    }
  };

  const handleDeleteCustom = async (templateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this custom template?')) return;
    try {
      const res = await fetch(`/api/notes/templates?id=${templateId}`, { method: 'DELETE' });
      if (res.ok) {
        loadTemplates();
      }
    } catch (err) {
      console.error('Failed to delete template:', err);
    }
  };

  const handleSaveCustomTemplate = async () => {
    if (!customName.trim()) return;
    try {
      const newContent: UniversalNoteSchema = {
        schemaVersion: 2,
        bodyHtml: `<h2>${customName}</h2>${customBody ? `<p>${customBody.replace(/\n/g, '<br/>')}</p>` : '<p>Custom template content...</p>'}`,
        plainText: customBody || customName,
        themeColor: 'purple',
        style: { paperBackground: customPaper },
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      };

      const res = await fetch('/api/notes/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customName,
          description: customDesc,
          category: customCategory,
          content: newContent,
          style: { paperBackground: customPaper },
        }),
      });

      if (res.ok) {
        setIsCreatingCustom(false);
        setCustomName('');
        setCustomDesc('');
        setCustomBody('');
        loadTemplates();
      }
    } catch (err) {
      console.error('Failed to save custom template:', err);
    }
  };

  if (!isOpen) return null;

  const filteredTemplates = templates.filter((t) => {
    const matchesCategory = activeCategory === 'All' || t.category === activeCategory;
    const matchesSearch =
      !searchQuery.trim() ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const getTemplateIcon = (name: string, category: string) => {
    const n = name.toLowerCase();
    if (n.includes('meeting')) return <Clock className="w-5 h-5 text-indigo-400" />;
    if (n.includes('journal')) return <Calendar className="w-5 h-5 text-amber-400" />;
    if (n.includes('project')) return <Briefcase className="w-5 h-5 text-emerald-400" />;
    if (n.includes('lecture')) return <GraduationCap className="w-5 h-5 text-purple-400" />;
    if (n.includes('study')) return <BookOpen className="w-5 h-5 text-blue-400" />;
    if (n.includes('research')) return <Search className="w-5 h-5 text-teal-400" />;
    if (n.includes('shopping')) return <ShoppingCart className="w-5 h-5 text-rose-400" />;
    if (n.includes('travel')) return <Compass className="w-5 h-5 text-cyan-400" />;
    if (n.includes('reflection')) return <Feather className="w-5 h-5 text-pink-400" />;
    if (n.includes('checklist')) return <CheckSquare className="w-5 h-5 text-emerald-400" />;
    if (n.includes('grid')) return <Grid className="w-5 h-5 text-sky-400" />;
    if (n.includes('dotted')) return <MoreHorizontal className="w-5 h-5 text-violet-400" />;
    return <FileText className="w-5 h-5 text-slate-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white tracking-tight">Note Templates &amp; Layouts</h2>
            <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700">
              {templates.length} available
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isCreatingCustom && (
              <button
                type="button"
                onClick={() => setIsCreatingCustom(true)}
                className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 rounded-xl text-xs font-semibold border border-indigo-500/30 flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Custom Template</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Create Custom Template View */}
        {isCreatingCustom ? (
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm">Create Reusable Custom Template</h3>
              <button
                onClick={() => setIsCreatingCustom(false)}
                className="text-xs text-slate-400 hover:text-slate-200 underline"
              >
                Back to Templates
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Template Name *</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Sprint Retrospective, Client Intake..."
                  className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Category</label>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="Productivity">Productivity</option>
                  <option value="Personal">Personal</option>
                  <option value="Academic">Academic</option>
                  <option value="Paper Styles">Paper Styles</option>
                  <option value="Custom">Custom</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1">Description</label>
              <input
                type="text"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="Brief summary of when to use this template..."
                className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1">Paper Background Style</label>
              <div className="flex gap-2">
                {(['plain', 'lined', 'grid', 'dotted'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCustomPaper(p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border capitalize transition ${
                      customPaper === p
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1">Default Template Body</label>
              <textarea
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
                rows={5}
                placeholder="Enter boilerplate sections, headings, or prompts..."
                className="w-full p-3 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500 font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setIsCreatingCustom(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveCustomTemplate}
                disabled={!customName.trim()}
              >
                Save Custom Template
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Category Filter & Search Bar */}
            <div className="px-6 py-3 border-b border-slate-800/80 bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3 py-1 rounded-xl text-xs font-medium transition shrink-0 ${
                      activeCategory === cat
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-48">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-800/80 border border-slate-700/80 rounded-xl text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-indigo-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              </div>
            </div>

            {/* Template Cards Grid */}
            <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {loading ? (
                <div className="col-span-full py-12 text-center text-slate-500 text-xs">
                  Loading templates...
                </div>
              ) : filteredTemplates.length === 0 ? (
                <div className="col-span-full py-12 text-center text-slate-500 text-xs">
                  No templates found matching your search.
                </div>
              ) : (
                filteredTemplates.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => onApplyTemplate(t)}
                    className="p-4 rounded-2xl bg-slate-800/50 hover:bg-slate-800/90 border border-slate-700/60 hover:border-indigo-500/50 transition duration-150 flex flex-col justify-between cursor-pointer group shadow-sm hover:shadow-indigo-500/10"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="p-2 rounded-xl bg-slate-900 border border-slate-800 group-hover:scale-105 transition">
                          {getTemplateIcon(t.name, t.category)}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => handleDuplicate(t.id, e)}
                            className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-700/50 transition"
                            title="Duplicate template"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {t.isCustom && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteCustom(t.id, e)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-rose-500/10 transition"
                              title="Delete custom template"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <h4 className="font-bold text-sm text-white group-hover:text-indigo-300 transition">
                        {t.name}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {t.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-700/40 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 font-mono">
                        {t.category}
                      </span>
                      <span className="text-indigo-400 group-hover:translate-x-0.5 transition font-medium">
                        Use Template &rarr;
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
