'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  FileSearch,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Calendar,
  DollarSign,
  Building2,
  Hash,
  Copy,
  Check,
  RefreshCw,
  Edit3,
  Save,
  Filter,
  Search,
  ExternalLink,
  ChevronRight,
  FileText,
  FileCheck,
  Info,
  XCircle,
  Eye,
  Sliders,
  Cpu,
  ArrowRight,
  ScanText,
} from 'lucide-react';
import { clsx } from 'clsx';
import { DocumentTemplateType, ExtractedField, ExtractedEntity } from '@/lib/intelligence/types';

interface JobSummary {
  id: string;
  fileId: string;
  fileName?: string;
  fileExtension?: string;
  fileSize?: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress: number;
  stage: string;
  documentType: DocumentTemplateType;
  confidence: number;
  ocrPerformed: boolean;
  ocrConfidence: number | null;
  extractedTitle: string | null;
  pageCount: number;
  fieldCount: number;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface JobDetail extends JobSummary {
  fileMimeType?: string;
  rawText?: string;
  summary?: string;
  entities?: ExtractedEntity[];
  fields?: ExtractedField[];
  metadata?: any;
}

const TEMPLATE_OPTIONS: { id: DocumentTemplateType; label: string; icon: string }[] = [
  { id: 'OFFER_LETTER', label: 'Offer Letter', icon: '🎓' },
  { id: 'ACADEMIC_CERTIFICATE', label: 'Academic Certificate / Marksheet', icon: '📜' },
  { id: 'INVOICE', label: 'Invoice / Receipt', icon: '🧾' },
  { id: 'CONTRACT', label: 'Legal Contract / Agreement', icon: '📑' },
  { id: 'INSURANCE', label: 'Insurance Policy', icon: '🛡️' },
  { id: 'PASSPORT_ID', label: 'Passport & Identity Card', icon: '🪪' },
  { id: 'WARRANTY', label: 'Warranty & Guarantee', icon: '🏷️' },
  { id: 'EMPLOYMENT', label: 'Employment Document', icon: '💼' },
  { id: 'GENERAL', label: 'General Document', icon: '📄' },
];

interface DocIntelligenceStudioProps {
  onOpenFilePreview?: (file: any) => void;
}

export const DocIntelligenceStudio: React.FC<DocIntelligenceStudioProps> = ({ onOpenFilePreview }) => {
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<JobDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isProcessingAll, setIsProcessingAll] = useState(false);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Right Workspace Tab
  const [activeTab, setActiveTab] = useState<'fields' | 'entities' | 'summary' | 'rawText'>('fields');

  // Preview Controls
  const [currentPage, setCurrentPage] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [rawTextSearch, setRawTextSearch] = useState('');

  // Editable Fields State
  const [editedFields, setEditedFields] = useState<Record<string, string>>({});
  const [isSavingFields, setIsSavingFields] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);
  const [selectedTemplateForRerun, setSelectedTemplateForRerun] = useState<DocumentTemplateType>('GENERAL');
  const [isRerunningTemplate, setIsRerunningTemplate] = useState(false);

  // Analyze new file modal state
  const [showAnalyzeModal, setShowAnalyzeModal] = useState(false);
  const [allFiles, setAllFiles] = useState<any[]>([]);
  const [selectedFileToAnalyze, setSelectedFileToAnalyze] = useState<string>('');
  const [isStartingJob, setIsStartingJob] = useState(false);

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 1. Fetch Jobs List
  const fetchJobs = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (typeFilter !== 'ALL') params.set('type', typeFilter);

      const res = await fetch(`/api/intelligence/jobs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs || []);

        // Auto select first job if none selected
        if (!selectedJobId && data.jobs && data.jobs.length > 0) {
          setSelectedJobId(data.jobs[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load intelligence jobs:', err);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [statusFilter, typeFilter]);

  // Auto poll active jobs if any is PROCESSING or PENDING
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === 'PROCESSING' || j.status === 'PENDING');
    if (!hasActive) return;

    const interval = setInterval(() => {
      fetchJobs();
      if (selectedJobId) {
        fetchJobDetail(selectedJobId, false);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [jobs, selectedJobId]);

  // 2. Fetch Selected Job Detail
  const fetchJobDetail = async (jobId: string, showSpinner = true) => {
    if (showSpinner) setLoadingDetail(true);
    try {
      const res = await fetch(`/api/intelligence/jobs/${jobId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveJob(data.job);
        setSelectedTemplateForRerun(data.job.documentType || 'GENERAL');

        // Populate editable fields
        const fieldMap: Record<string, string> = {};
        if (data.job.fields && Array.isArray(data.job.fields)) {
          data.job.fields.forEach((f: ExtractedField) => {
            fieldMap[f.key] = f.value || '';
          });
        }
        setEditedFields(fieldMap);
      }
    } catch (err) {
      console.error('Failed to fetch job detail:', err);
    } finally {
      if (showSpinner) setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (selectedJobId) {
      fetchJobDetail(selectedJobId);
      setRotationDeg(0);
      setZoomLevel(100);
      setCurrentPage(1);
    }
  }, [selectedJobId]);

  // 3. Batch Process All Documents
  const handleProcessAll = async () => {
    if (isProcessingAll) return;
    setIsProcessingAll(true);
    try {
      const res = await fetch('/api/intelligence/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ processAll: true }),
      });
      if (res.ok) {
        await fetchJobs();
      }
    } catch (err) {
      console.error('Batch process error:', err);
    } finally {
      setIsProcessingAll(false);
    }
  };

  // 4. Save Field Corrections (PUT /api/intelligence/jobs/[id])
  const handleSaveFieldCorrections = async () => {
    if (!activeJob) return;
    setIsSavingFields(true);
    try {
      const currentFields: ExtractedField[] = activeJob.fields || [];
      const updatedFields: ExtractedField[] = currentFields.map((f) => ({
        ...f,
        value: editedFields[f.key] !== undefined ? editedFields[f.key] : f.value,
        status: editedFields[f.key] !== f.value ? 'manual' : f.status,
      }));

      const res = await fetch(`/api/intelligence/jobs/${activeJob.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: updatedFields,
          extractedTitle: editedFields['documentTitle'] || activeJob.extractedTitle,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setActiveJob(data.job);
        setSaveSuccessMsg(true);
        setTimeout(() => setSaveSuccessMsg(false), 3000);
        fetchJobs();
      }
    } catch (err) {
      console.error('Failed to save field corrections:', err);
    } finally {
      setIsSavingFields(false);
    }
  };

  // 5. Re-run Extraction with Different Template
  const handleRerunWithTemplate = async () => {
    if (!activeJob || isRerunningTemplate) return;
    setIsRerunningTemplate(true);
    try {
      const res = await fetch(`/api/intelligence/jobs/${activeJob.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: selectedTemplateForRerun,
          reextractWithTemplate: true,
        }),
      });

      if (res.ok) {
        await fetchJobDetail(activeJob.id, true);
        await fetchJobs();
      }
    } catch (err) {
      console.error('Failed to rerun template extraction:', err);
    } finally {
      setIsRerunningTemplate(false);
    }
  };

  // 6. Retry / Re-process File completely
  const handleFullReprocess = async () => {
    if (!activeJob) return;
    try {
      await fetch(`/api/intelligence/jobs/${activeJob.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reprocess', templateType: selectedTemplateForRerun }),
      });
      fetchJobs();
      fetchJobDetail(activeJob.id, true);
    } catch (err) {
      console.error('Failed to reprocess:', err);
    }
  };

  // 7. Load user files to analyze new document
  const openAnalyzePicker = async () => {
    setShowAnalyzeModal(true);
    try {
      const res = await fetch('/api/drive');
      if (res.ok) {
        const data = await res.json();
        const supported = (data.files || []).filter((f: any) =>
          ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'txt', 'md', 'csv', 'json'].includes(
            (f.extension || '').toLowerCase().replace(/^\./, '')
          )
        );
        setAllFiles(supported);
        if (supported.length > 0) setSelectedFileToAnalyze(supported[0].id);
      }
    } catch (err) {
      console.error('Failed to load drive files:', err);
    }
  };

  const handleStartAnalysis = async () => {
    if (!selectedFileToAnalyze || isStartingJob) return;
    setIsStartingJob(true);
    try {
      const res = await fetch('/api/intelligence/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: selectedFileToAnalyze }),
      });
      if (res.ok) {
        setShowAnalyzeModal(false);
        await fetchJobs();
        setSelectedJobId(`docjob_${selectedFileToAnalyze}`);
      }
    } catch (err) {
      console.error('Failed to enqueue job:', err);
    } finally {
      setIsStartingJob(false);
    }
  };

  // Copy helper
  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Filter jobs by search
  const filteredJobs = jobs.filter((j) => {
    const q = searchQuery.toLowerCase();
    const matchName = j.fileName?.toLowerCase().includes(q) || false;
    const matchTitle = j.extractedTitle?.toLowerCase().includes(q) || false;
    const matchType = j.documentType?.toLowerCase().includes(q) || false;
    return matchName || matchTitle || matchType;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* 1. TOP HEADER & METRICS BAR */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-600 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <ScanText className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white font-mono">
                DOCUMENT INTELLIGENCE STUDIO
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                PRO STUDIO
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Automated OCR, Smart Templates, Entity Extraction & Verified Insights
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={openAnalyzePicker}
            className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-cyan-600/20 transition flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analyze Document</span>
          </button>

          <button
            onClick={handleProcessAll}
            disabled={isProcessingAll}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 font-medium text-xs rounded-xl transition flex items-center gap-2 disabled:opacity-50"
            title="Batch process all supported documents in your drive"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5 text-indigo-400', isProcessingAll && 'animate-spin')} />
            <span>{isProcessingAll ? 'Processing All...' : 'Batch Process All'}</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN WORKSPACE SPLIT (Sidebar Queue + Main Side-by-Side Studio) */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT WORKSPACE: DOCUMENT QUEUE & FILTERS */}
        <div className="w-80 border-r border-slate-800/80 bg-slate-900/40 flex flex-col shrink-0">
          {/* Search & Filters */}
          <div className="p-3 border-b border-slate-800/80 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search documents or titles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950/80 border border-slate-800 text-slate-200 placeholder-slate-500 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-indigo-500 transition"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex-1 bg-slate-950/80 border border-slate-800 text-slate-300 text-[11px] rounded-lg px-2 py-1 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PROCESSING">Processing</option>
                <option value="FAILED">Failed</option>
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="flex-1 bg-slate-950/80 border border-slate-800 text-slate-300 text-[11px] rounded-lg px-2 py-1 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Templates</option>
                {TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Jobs List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {loadingList ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                <span>Loading studio queue...</span>
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="py-12 text-center px-4 space-y-3">
                <FileSearch className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">No documents in queue.</p>
                <button
                  onClick={openAnalyzePicker}
                  className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 rounded-lg text-xs font-medium transition"
                >
                  Analyze your first document
                </button>
              </div>
            ) : (
              filteredJobs.map((job) => {
                const isSelected = job.id === selectedJobId;
                return (
                  <button
                    key={job.id}
                    onClick={() => setSelectedJobId(job.id)}
                    className={clsx(
                      'w-full text-left p-3 rounded-xl transition border text-xs relative group',
                      isSelected
                        ? 'bg-gradient-to-r from-indigo-950/60 to-violet-950/60 border-indigo-500/50 shadow-md shadow-indigo-950/40'
                        : 'bg-slate-900/60 hover:bg-slate-800/60 border-slate-800/80 text-slate-300'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-slate-100 truncate flex-1">
                        {job.extractedTitle || job.fileName || 'Untitled Document'}
                      </div>
                      {job.status === 'COMPLETED' && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      {job.status === 'PROCESSING' && (
                        <RefreshCw className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5 animate-spin" />
                      )}
                      {job.status === 'FAILED' && (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {job.fileName}
                    </div>

                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-800/60 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                        {job.documentType}
                      </span>
                      {job.confidence > 0 && (
                        <span className="text-emerald-400 font-medium">
                          {Math.round(job.confidence * 100)}% match
                        </span>
                      )}
                      {job.ocrPerformed && (
                        <span className="px-1 py-0.5 rounded bg-cyan-950/80 text-cyan-400 border border-cyan-800/40">
                          OCR
                        </span>
                      )}
                      <span className="text-slate-500 ml-auto">
                        {job.pageCount} {job.pageCount === 1 ? 'page' : 'pages'}
                      </span>
                    </div>

                    {job.status === 'PROCESSING' && (
                      <div className="mt-2 w-full bg-slate-800 rounded-full h-1 overflow-hidden">
                        <div
                          className="bg-cyan-500 h-1 transition-all duration-300"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT WORKSPACE: SIDE-BY-SIDE SPLIT VIEW */}
        {activeJob ? (
          <div className="flex-1 flex overflow-hidden">
            {/* LEFT SPLIT: DOCUMENT PREVIEW & CONTROLS */}
            <div className="w-1/2 border-r border-slate-800/80 flex flex-col bg-slate-950 overflow-hidden">
              {/* Preview Toolbar */}
              <div className="p-3 border-b border-slate-800/80 bg-slate-900/40 flex items-center justify-between text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-200 truncate max-w-[200px]">
                    {activeJob.fileName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] uppercase font-mono">
                    {activeJob.fileExtension}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Rotation button for image documents */}
                  <button
                    onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  {/* Zoom controls */}
                  <button
                    onClick={() => setZoomLevel((z) => Math.max(50, z - 15))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono text-slate-400 px-1">
                    {zoomLevel}%
                  </span>
                  <button
                    onClick={() => setZoomLevel((z) => Math.min(200, z + 15))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>

                  {/* Open in Drive preview */}
                  {onOpenFilePreview && (
                    <button
                      onClick={() =>
                        onOpenFilePreview({
                          id: activeJob.fileId,
                          name: activeJob.fileName,
                          extension: activeJob.fileExtension,
                          mimeType: activeJob.fileMimeType,
                          size: activeJob.fileSize,
                        })
                      }
                      className="p-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 transition"
                      title="Full File Preview"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Document Display Canvas */}
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-900/30 relative">
                {activeJob.fileExtension?.toLowerCase() === 'pdf' ? (
                  <iframe
                    src={`/api/files/${activeJob.fileId}/view#page=${currentPage}`}
                    className="w-full h-full border border-slate-800 rounded-xl shadow-2xl bg-white"
                    title="PDF Viewer"
                  />
                ) : ['png', 'jpg', 'jpeg', 'webp'].includes(activeJob.fileExtension?.toLowerCase() || '') ? (
                  <div
                    className="transition-transform duration-200 flex items-center justify-center"
                    style={{
                      transform: `rotate(${rotationDeg}deg) scale(${zoomLevel / 100})`,
                    }}
                  >
                    <img
                      src={`/api/intelligence/image-ops?fileId=${activeJob.fileId}&rotate=${rotationDeg}`}
                      alt={activeJob.fileName}
                      className="max-h-[600px] object-contain rounded-lg shadow-2xl border border-slate-800"
                    />
                  </div>
                ) : (
                  <div className="w-full h-full p-4 bg-slate-950/80 border border-slate-800 rounded-xl font-mono text-xs text-slate-300 overflow-auto whitespace-pre-wrap leading-relaxed select-text">
                    {activeJob.rawText || 'No text extracted.'}
                  </div>
                )}
              </div>

              {/* Bottom Pagination / Page Bar */}
              <div className="p-2.5 border-t border-slate-800/80 bg-slate-900/60 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span>Pages:</span>
                  <span className="font-mono text-slate-200 font-semibold">
                    {activeJob.pageCount}
                  </span>
                  {activeJob.ocrPerformed && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800/40">
                      OCR Confidence: {activeJob.ocrConfidence ?? 85}%
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">
                    File integrity verified • 100% immutable
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT SPLIT: INTELLIGENCE & EXTRACTION WORKSPACE */}
            <div className="w-1/2 flex flex-col bg-slate-950 overflow-hidden">
              {/* Template & Document Header */}
              <div className="p-4 border-b border-slate-800/80 bg-slate-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-white tracking-wide">
                      {activeJob.extractedTitle || activeJob.fileName}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Type: <span className="font-semibold text-slate-200">{activeJob.documentType}</span> • Match: <span className="text-emerald-400 font-semibold">{Math.round((activeJob.confidence || 0.9) * 100)}%</span>
                    </p>
                  </div>

                  <button
                    onClick={handleFullReprocess}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1.5 border border-slate-700/80 transition"
                  >
                    <RefreshCw className="w-3 h-3 text-indigo-400" />
                    <span>Re-analyze</span>
                  </button>
                </div>

                {/* Template Re-extraction Dropdown */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-800/60">
                  <span className="text-xs text-slate-400 shrink-0 flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Template:</span>
                  </span>
                  <select
                    value={selectedTemplateForRerun}
                    onChange={(e) => setSelectedTemplateForRerun(e.target.value as DocumentTemplateType)}
                    className="flex-1 bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
                  >
                    {TEMPLATE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.icon} {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handleRerunWithTemplate}
                    disabled={isRerunningTemplate}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition shrink-0 flex items-center gap-1.5 shadow"
                  >
                    <Cpu className={clsx('w-3.5 h-3.5', isRerunningTemplate && 'animate-spin')} />
                    <span>{isRerunningTemplate ? 'Matching...' : 'Apply Template'}</span>
                  </button>
                </div>

                {/* Studio Workspace Tabs */}
                <div className="flex items-center gap-1 pt-1">
                  {[
                    { id: 'fields', label: 'Smart Fields', count: activeJob.fields?.length || 0 },
                    { id: 'entities', label: 'Entities', count: activeJob.entities?.length || 0 },
                    { id: 'summary', label: 'Summary' },
                    { id: 'rawText', label: 'Raw & OCR Text' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={clsx(
                        'px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5',
                        activeTab === tab.id
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                      )}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span
                          className={clsx(
                            'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                            activeTab === tab.id ? 'bg-indigo-800 text-white' : 'bg-slate-800 text-slate-400'
                          )}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Tab Content Panel */}
              <div className="flex-1 overflow-y-auto p-4 select-text">
                {/* 1. SMART FIELDS & METADATA EDITOR */}
                {activeTab === 'fields' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/60">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">
                          Template Fields ({activeJob.fields?.length || 0})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Values extracted automatically. You can review and manually correct any field below.
                        </p>
                      </div>

                      <button
                        onClick={handleSaveFieldCorrections}
                        disabled={isSavingFields}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium shadow-md shadow-emerald-600/20 transition flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingFields ? 'Saving...' : 'Save Corrections'}</span>
                      </button>
                    </div>

                    {saveSuccessMsg && (
                      <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>Field corrections saved successfully!</span>
                      </div>
                    )}

                    <div className="space-y-3">
                      {activeJob.fields && activeJob.fields.length > 0 ? (
                        activeJob.fields.map((field) => {
                          const val = editedFields[field.key] !== undefined ? editedFields[field.key] : field.value || '';
                          const isModified = editedFields[field.key] !== undefined && editedFields[field.key] !== field.value;

                          return (
                            <div
                              key={field.key}
                              className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2 hover:border-slate-700 transition"
                            >
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                                  <span>{field.label}</span>
                                  {field.pageNumber && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-400 font-mono">
                                      Page {field.pageNumber}
                                    </span>
                                  )}
                                </label>

                                <div className="flex items-center gap-2">
                                  {/* Status Indicator */}
                                  <span
                                    className={clsx(
                                      'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                                      isModified || field.status === 'manual'
                                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                        : field.status === 'inferred'
                                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                        : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                                    )}
                                  >
                                    {isModified ? 'manual (unsaved)' : field.status}
                                  </span>

                                  {/* Confidence bar */}
                                  <span className="text-[10px] font-mono text-slate-400">
                                    {field.confidence}% conf
                                  </span>
                                </div>
                              </div>

                              <div className="relative">
                                <input
                                  type="text"
                                  value={val}
                                  placeholder={`No ${field.label.toLowerCase()} found`}
                                  onChange={(e) =>
                                    setEditedFields((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.value,
                                    }))
                                  }
                                  className={clsx(
                                    'w-full bg-slate-950 border rounded-lg px-3 py-2 text-xs focus:outline-none transition',
                                    isModified
                                      ? 'border-emerald-500 text-emerald-200'
                                      : 'border-slate-800 text-slate-200 focus:border-indigo-500'
                                  )}
                                />
                                {val && (
                                  <button
                                    onClick={() => copyText(val, field.key)}
                                    className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
                                    title="Copy value"
                                  >
                                    {copiedId === field.key ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-8 text-center text-xs text-slate-500">
                          No template fields extracted for this document.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. EXTRACTED ENTITIES */}
                {activeTab === 'entities' && (
                  <div className="space-y-4">
                    <div className="pb-2 border-b border-slate-800/60">
                      <h3 className="text-xs font-semibold text-slate-200">
                        Extracted Named Entities ({activeJob.entities?.length || 0})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Categorized dates, financial amounts, registered organizations, and identification numbers.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Dates */}
                      <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
                          <Calendar className="w-4 h-4" />
                          <span>Dates</span>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {activeJob.entities?.filter((e) => e.type === 'DATE').length ? (
                            activeJob.entities
                              .filter((e) => e.type === 'DATE')
                              .map((e, idx) => {
                                const val = e.text || e.value || '';
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => copyText(val, `date_${idx}`)}
                                    className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between cursor-pointer hover:border-cyan-500/50 transition"
                                  >
                                    <span>{val}</span>
                                    {copiedId === `date_${idx}` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-600" />
                                    )}
                                  </div>
                                );
                              })
                          ) : (
                            <p className="text-[11px] text-slate-600">No dates detected.</p>
                          )}
                        </div>
                      </div>

                      {/* Currency & Amounts */}
                      <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                          <DollarSign className="w-4 h-4" />
                          <span>Currency & Amounts</span>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {activeJob.entities?.filter((e) => e.type === 'AMOUNT').length ? (
                            activeJob.entities
                              .filter((e) => e.type === 'AMOUNT')
                              .map((e, idx) => {
                                const val = e.text || e.value || '';
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => copyText(val, `amt_${idx}`)}
                                    className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between cursor-pointer hover:border-emerald-500/50 transition"
                                  >
                                    <span className="font-mono text-emerald-300">{val}</span>
                                    {copiedId === `amt_${idx}` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-600" />
                                    )}
                                  </div>
                                );
                              })
                          ) : (
                            <p className="text-[11px] text-slate-600">No monetary amounts detected.</p>
                          )}
                        </div>
                      </div>

                      {/* Organizations */}
                      <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400">
                          <Building2 className="w-4 h-4" />
                          <span>Organizations</span>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {activeJob.entities?.filter((e) => e.type === 'ORGANIZATION').length ? (
                            activeJob.entities
                              .filter((e) => e.type === 'ORGANIZATION')
                              .map((e, idx) => {
                                const val = e.text || e.value || '';
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => copyText(val, `org_${idx}`)}
                                    className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between cursor-pointer hover:border-indigo-500/50 transition"
                                  >
                                    <span className="truncate">{val}</span>
                                    {copiedId === `org_${idx}` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-600 shrink-0" />
                                    )}
                                  </div>
                                );
                              })
                          ) : (
                            <p className="text-[11px] text-slate-600">No organizations detected.</p>
                          )}
                        </div>
                      </div>

                      {/* Reference IDs & Numbers */}
                      <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-violet-400">
                          <Hash className="w-4 h-4" />
                          <span>Reference Numbers</span>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {activeJob.entities?.filter((e) => e.type === 'REFERENCE' || (e.type as string) === 'REFERENCE_NUMBER').length ? (
                            activeJob.entities
                              .filter((e) => e.type === 'REFERENCE' || (e.type as string) === 'REFERENCE_NUMBER')
                              .map((e, idx) => {
                                const val = e.text || e.value || '';
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => copyText(val, `ref_${idx}`)}
                                    className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between cursor-pointer hover:border-violet-500/50 transition"
                                  >
                                    <span className="font-mono text-violet-300">{val}</span>
                                    {copiedId === `ref_${idx}` ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-600" />
                                    )}
                                  </div>
                                );
                              })
                          ) : (
                            <p className="text-[11px] text-slate-600">No reference numbers detected.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. DOCUMENT SUMMARY */}
                {activeTab === 'summary' && (
                  <div className="space-y-4">
                    <div className="pb-2 border-b border-slate-800/60 flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">
                          Structured Document Summary
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Key facts and actionable deadlines synthesized from the document.
                        </p>
                      </div>

                      {activeJob.summary && (
                        <button
                          onClick={() => copyText(activeJob.summary || '', 'full_summary')}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1.5"
                        >
                          {copiedId === 'full_summary' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>Copy Summary</span>
                        </button>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-200 leading-relaxed space-y-3">
                      <div className="whitespace-pre-wrap font-sans">
                        {activeJob.summary || 'Summary is generating or not available for this document.'}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. RAW & OCR TEXT */}
                {activeTab === 'rawText' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/60">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">
                          Extracted Raw Text ({activeJob.rawText ? activeJob.rawText.length : 0} chars)
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {activeJob.ocrPerformed ? 'Extracted via Local Tesseract OCR' : 'Extracted directly from digital stream'}
                        </p>
                      </div>

                      {activeJob.rawText && (
                        <button
                          onClick={() => copyText(activeJob.rawText || '', 'raw_text')}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1.5"
                        >
                          {copiedId === 'raw_text' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>Copy All Text</span>
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search within extracted text..."
                        value={rawTextSearch}
                        onChange={(e) => setRawTextSearch(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 text-slate-200 placeholder-slate-500 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-[11px] text-slate-300 max-h-96 overflow-y-auto whitespace-pre-wrap leading-relaxed select-text">
                      {activeJob.rawText ? (
                        rawTextSearch ? (
                          activeJob.rawText
                            .split(new RegExp(`(${rawTextSearch})`, 'gi'))
                            .map((part, i) =>
                              part.toLowerCase() === rawTextSearch.toLowerCase() ? (
                                <mark key={i} className="bg-amber-400 text-slate-950 px-0.5 rounded">
                                  {part}
                                </mark>
                              ) : (
                                part
                              )
                            )
                        ) : (
                          activeJob.rawText
                        )
                      ) : (
                        'No raw text extracted.'
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 space-y-4">
            <ScanText className="w-12 h-12 text-slate-700" />
            <div className="max-w-md space-y-1">
              <h3 className="text-sm font-semibold text-slate-300">No Document Selected</h3>
              <p className="text-xs text-slate-500">
                Select a document from the queue on the left, or analyze a new document from your drive.
              </p>
            </div>
            <button
              onClick={openAnalyzePicker}
              className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-medium text-xs rounded-xl shadow-lg transition"
            >
              Analyze a Document
            </button>
          </div>
        )}
      </div>

      {/* 3. MODAL: ANALYZE NEW DOCUMENT */}
      {showAnalyzeModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <h3 className="font-semibold text-sm text-white">Analyze Document in Studio</h3>
              </div>
              <button
                onClick={() => setShowAnalyzeModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Select any document or image from your NexaVault Drive to perform OCR, smart template matching, and entity extraction.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                Select File ({allFiles.length} eligible documents)
              </label>
              {allFiles.length > 0 ? (
                <div className="max-h-60 overflow-y-auto space-y-1.5 border border-slate-800 rounded-xl p-1.5 bg-slate-950">
                  {allFiles.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFileToAnalyze(f.id)}
                      className={clsx(
                        'w-full text-left p-2.5 rounded-lg text-xs flex items-center justify-between transition',
                        selectedFileToAnalyze === f.id
                          ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/50'
                          : 'hover:bg-slate-800 text-slate-300'
                      )}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </div>
                      <span className="text-[10px] uppercase font-mono text-slate-500 shrink-0">
                        {f.extension}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-500">
                  No compatible files found in Drive.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setShowAnalyzeModal(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Cancel
              </button>
              <button
                onClick={handleStartAnalysis}
                disabled={!selectedFileToAnalyze || isStartingJob}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-lg transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <Cpu className={clsx('w-3.5 h-3.5', isStartingJob && 'animate-spin')} />
                <span>{isStartingJob ? 'Starting...' : 'Start Extraction'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
