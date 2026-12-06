'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  BookmarkCheck,
  Search,
  Download,
  Share2,
  Trash2,
  Undo2,
  Redo2,
  Highlighter,
  PenTool,
  Eraser,
  Type,
  MessageSquare,
  Square,
  Circle,
  ArrowRight,
  Minus,
  Sparkles,
  BookOpen,
  Printer,
  Save,
  Check,
  AlertCircle,
  HelpCircle,
  List,
  Eye,
  FileDown,
  Layers,
  ChevronDown,
  Lock,
  Loader2,
  Palette,
  CheckCircle2,
} from 'lucide-react';
import { NotePdfAnnotation, NotePdfComment, NoteFlashcard } from '@/types/notes';

interface NotePdfStudioProps {
  fileId?: string;
  fileUrl?: string;
  fileName?: string;
  fileData?: ArrayBuffer;
  initialAnnotations?: NotePdfAnnotation[];
  initialBookmarks?: number[];
  initialPageNotes?: Record<number, string>;
  initialFlashcards?: NoteFlashcard[];
  onSaveAnnotations?: (data: {
    annotations: NotePdfAnnotation[];
    bookmarks: number[];
    pageNotes: Record<number, string>;
    flashcards: NoteFlashcard[];
    currentPage: number;
    rotation: number;
  }) => void;
  onClose?: () => void;
  isStandaloneModal?: boolean;
}

type AnnotationTool =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'text'
  | 'comment'
  | 'underline'
  | 'strikethrough'
  | 'rectangle'
  | 'circle'
  | 'arrow'
  | 'line';

const COLOR_PALETTE = [
  { name: 'Yellow', hex: '#FACC15', bg: 'bg-yellow-400' },
  { name: 'Emerald', hex: '#10B981', bg: 'bg-emerald-500' },
  { name: 'Sky', hex: '#0EA5E9', bg: 'bg-sky-500' },
  { name: 'Purple', hex: '#8B5CF6', bg: 'bg-purple-500' },
  { name: 'Rose', hex: '#F43F5E', bg: 'bg-rose-500' },
  { name: 'Amber', hex: '#F59E0B', bg: 'bg-amber-500' },
  { name: 'Dark', hex: '#0F172A', bg: 'bg-slate-900' },
  { name: 'White', hex: '#FFFFFF', bg: 'bg-white' },
];

const STROKE_WIDTHS = [
  { label: 'Fine', value: 2 },
  { label: 'Medium', value: 4 },
  { label: 'Bold', value: 8 },
  { label: 'Marker', value: 16 },
];

export function NotePdfStudio({
  fileId,
  fileUrl,
  fileName = 'Document.pdf',
  fileData,
  initialAnnotations = [],
  initialBookmarks = [],
  initialPageNotes = {},
  initialFlashcards = [],
  onSaveAnnotations,
  onClose,
  isStandaloneModal = false,
}: NotePdfStudioProps) {
  // PDF state
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(0); // 0-based
  const [zoom, setZoom] = useState<number>(1.2);
  const [rotation, setRotation] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Security & Password
  const [isPasswordProtected, setIsPasswordProtected] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Tool & Canvas State
  const [activeTool, setActiveTool] = useState<AnnotationTool>('select');
  const [selectedColor, setSelectedColor] = useState<string>('#FACC15');
  const [selectedStrokeWidth, setSelectedStrokeWidth] = useState<number>(4);
  const [annotations, setAnnotations] = useState<NotePdfAnnotation[]>(initialAnnotations);
  const [historyUndo, setHistoryUndo] = useState<NotePdfAnnotation[][]>([]);
  const [historyRedo, setHistoryRedo] = useState<NotePdfAnnotation[][]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  // Active Drawing State
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [activeStrokePoints, setActiveStrokePoints] = useState<Array<{ x: number; y: number; pressure?: number }>>([]);
  const [activeShapeStart, setActiveShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [activeShapeCurrent, setActiveShapeCurrent] = useState<{ x: number; y: number } | null>(null);

  // Text tool inline editor
  const [inlineTextEditor, setInlineTextEditor] = useState<{
    id?: string;
    x: number; // normalized
    y: number; // normalized
    text: string;
    fontSize: number;
    color: string;
  } | null>(null);

  // Comment Thread Modal / Popover
  const [activeCommentModal, setActiveCommentModal] = useState<{
    annotationId: string;
    text: string;
    author: string;
    comments: NotePdfComment[];
    newReply: string;
    pageIndex: number;
  } | null>(null);

  // Study Tools State
  const [bookmarks, setBookmarks] = useState<number[]>(initialBookmarks);
  const [pageNotes, setPageNotes] = useState<Record<number, string>>(initialPageNotes);
  const [flashcards, setFlashcards] = useState<NoteFlashcard[]>(initialFlashcards);
  const [activeSidePanel, setActiveSidePanel] = useState<'thumbnails' | 'study' | null>('thumbnails');
  const [studyTab, setStudyTab] = useState<'annotations' | 'comments' | 'notes' | 'bookmarks' | 'flashcards' | 'ai'>('annotations');
  const [studyModeTheme, setStudyModeTheme] = useState<'none' | 'dark' | 'light' | 'sepia'>('none');
  const [highlightColorFilter, setHighlightColorFilter] = useState<string | null>(null);

  // Flashcard Review Mode
  const [flashcardReviewIndex, setFlashcardReviewIndex] = useState<number>(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState<boolean>(false);
  const [isReviewingFlashcards, setIsReviewingFlashcards] = useState<boolean>(false);

  // AI Study Assistant State
  const [aiGenerating, setAiGenerating] = useState<boolean>(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiTakeaways, setAiTakeaways] = useState<string[]>([]);
  const [aiQuestions, setAiQuestions] = useState<Array<{ question: string; expectedAnswer?: string }>>([]);

  // Search in Document
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMatches, setSearchMatches] = useState<Array<{ pageIndex: number; text: string }>>([]);
  const [activeMatchIndex, setActiveMatchIndex] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // Export & Notification State
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pageRangeModalOpen, setPageRangeModalOpen] = useState<boolean>(false);
  const [pageRangeInput, setPageRangeInput] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const pageTextCache = useRef<Record<number, string>>({});

  // 1. Initialize and Load PDF
  useEffect(() => {
    let isMounted = true;

    async function loadPdfDocument() {
      try {
        setLoading(true);
        setErrorMessage(null);

        // Dynamically load pdfjs-dist
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        let source: any = null;
        if (fileData) {
          source = { data: fileData };
        } else if (fileUrl) {
          source = { url: fileUrl };
        } else if (fileId) {
          source = { url: `/api/files/${fileId}/preview` };
        } else {
          throw new Error('No PDF source provided');
        }

        if (passwordInput) {
          source.password = passwordInput;
        }

        const loadingTask = pdfjsLib.getDocument(source);
        const doc = await loadingTask.promise;

        if (!isMounted) return;

        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setCurrentPage(0);
        setIsPasswordProtected(false);
        setPasswordError(null);
      } catch (err: any) {
        if (!isMounted) return;
        if (err.name === 'PasswordException' || err.message?.includes('password')) {
          setIsPasswordProtected(true);
          setPasswordError('This PDF document is encrypted. Please enter the password.');
        } else {
          console.error('PDF load error:', err);
          setErrorMessage(err.message || 'Failed to load PDF document.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadPdfDocument();

    return () => {
      isMounted = false;
    };
  }, [fileId, fileUrl, fileData, passwordInput]);

  // 2. Render Active Page onto Canvas
  const renderCurrentPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current) return;

    try {
      const page = await pdfDoc.getPage(currentPage + 1);
      const viewport = page.getViewport({ scale: zoom, rotation });

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // High-DPI support
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = viewport.width * pixelRatio;
      canvas.height = viewport.height * pixelRatio;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      ctx.save();
      ctx.scale(pixelRatio, pixelRatio);

      const renderContext = {
        canvasContext: ctx,
        viewport,
      };

      await page.render(renderContext).promise;
      ctx.restore();

      // Cache extracted text for search and AI study tools
      if (!pageTextCache.current[currentPage]) {
        const textContent = await page.getTextContent();
        const extracted = textContent.items.map((i: any) => i.str).join(' ');
        pageTextCache.current[currentPage] = extracted;
      }
    } catch (err) {
      console.error('Page render error:', err);
    }
  }, [pdfDoc, currentPage, zoom, rotation]);

  useEffect(() => {
    renderCurrentPage();
  }, [renderCurrentPage]);

  // 3. Autosave / Sync Annotations back to Note
  useEffect(() => {
    if (onSaveAnnotations) {
      onSaveAnnotations({
        annotations,
        bookmarks,
        pageNotes,
        flashcards,
        currentPage,
        rotation,
      });
    }
  }, [annotations, bookmarks, pageNotes, flashcards, currentPage, rotation, onSaveAnnotations]);

  // Push to Undo Stack
  const pushUndo = (newAnns: NotePdfAnnotation[]) => {
    setHistoryUndo((prev) => [...prev.slice(-30), annotations]);
    setHistoryRedo([]);
    setAnnotations(newAnns);
  };

  const handleUndo = () => {
    if (historyUndo.length === 0) return;
    const prev = historyUndo[historyUndo.length - 1];
    setHistoryRedo((r) => [...r, annotations]);
    setHistoryUndo((u) => u.slice(0, -1));
    setAnnotations(prev);
  };

  const handleRedo = () => {
    if (historyRedo.length === 0) return;
    const next = historyRedo[historyRedo.length - 1];
    setHistoryUndo((u) => [...u, annotations]);
    setHistoryRedo((r) => r.slice(0, -1));
    setAnnotations(next);
  };

  // 4. Normalized Pointer Position Utility
  const getNormalizedCoordinates = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!overlayRef.current) return { x: 0, y: 0 };
    const rect = overlayRef.current.getBoundingClientRect();
    const pxX = e.clientX - rect.left;
    const pxY = e.clientY - rect.top;
    const x = Math.max(0, Math.min(1, pxX / rect.width));
    const y = Math.max(0, Math.min(1, pxY / rect.height));
    return { x, y };
  };

  // 5. Drawing & Annotation Handlers
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'select') return;

    const coords = getNormalizedCoordinates(e);
    const pressure = e.pressure !== undefined && e.pressure > 0 ? e.pressure : 0.5;

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      setIsDrawing(true);
      setActiveStrokePoints([{ x: coords.x, y: coords.y, pressure }]);
      overlayRef.current?.setPointerCapture(e.pointerId);
    } else if (['rectangle', 'circle', 'arrow', 'line', 'underline', 'strikethrough'].includes(activeTool)) {
      setIsDrawing(true);
      setActiveShapeStart(coords);
      setActiveShapeCurrent(coords);
      overlayRef.current?.setPointerCapture(e.pointerId);
    } else if (activeTool === 'text') {
      setInlineTextEditor({
        x: coords.x,
        y: coords.y,
        text: '',
        fontSize: 14,
        color: selectedColor === '#FFFFFF' ? '#0F172A' : selectedColor,
      });
      setActiveTool('select');
    } else if (activeTool === 'comment') {
      const newCommentId = `ann_${Date.now()}`;
      const newAnn: NotePdfAnnotation = {
        id: newCommentId,
        pageIndex: currentPage,
        type: 'comment',
        rect: { x: coords.x, y: coords.y, width: 0.05, height: 0.05 },
        color: selectedColor,
        text: 'New sticky comment',
        author: 'User',
        createdAt: new Date().toISOString(),
        comments: [],
      };
      pushUndo([...annotations, newAnn]);
      setActiveCommentModal({
        annotationId: newCommentId,
        text: 'New sticky comment',
        author: 'User',
        comments: [],
        newReply: '',
        pageIndex: currentPage,
      });
      setActiveTool('select');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing) return;
    const coords = getNormalizedCoordinates(e);
    const pressure = e.pressure !== undefined && e.pressure > 0 ? e.pressure : 0.5;

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      setActiveStrokePoints((prev) => [...prev, { x: coords.x, y: coords.y, pressure }]);
    } else if (activeShapeStart) {
      setActiveShapeCurrent(coords);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing) return;
    setIsDrawing(false);

    try {
      overlayRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Finish Pen / Highlighter
    if (activeTool === 'pen' || activeTool === 'highlighter') {
      if (activeStrokePoints.length > 1) {
        const isHighlight = activeTool === 'highlighter';
        const newAnn: NotePdfAnnotation = {
          id: `ann_${Date.now()}`,
          pageIndex: currentPage,
          type: isHighlight ? 'highlight' : 'drawing',
          points: activeStrokePoints,
          color: selectedColor,
          strokeWidth: isHighlight ? Math.max(16, selectedStrokeWidth * 3) : selectedStrokeWidth,
          opacity: isHighlight ? 0.35 : 1.0,
          createdAt: new Date().toISOString(),
        };
        pushUndo([...annotations, newAnn]);
      }
      setActiveStrokePoints([]);
    }

    // Finish Shapes
    else if (activeShapeStart && activeShapeCurrent) {
      const sx = activeShapeStart.x;
      const sy = activeShapeStart.y;
      const ex = activeShapeCurrent.x;
      const ey = activeShapeCurrent.y;

      const normX = Math.min(sx, ex);
      const normY = Math.min(sy, ey);
      const normW = Math.max(0.01, Math.abs(ex - sx));
      const normH = Math.max(0.01, Math.abs(ey - sy));

      let newAnn: NotePdfAnnotation | null = null;

      if (activeTool === 'rectangle') {
        newAnn = {
          id: `ann_${Date.now()}`,
          pageIndex: currentPage,
          type: 'shape',
          shapeType: 'rectangle',
          rect: { x: normX, y: normY, width: normW, height: normH },
          color: selectedColor,
          strokeWidth: selectedStrokeWidth,
          createdAt: new Date().toISOString(),
        };
      } else if (activeTool === 'circle') {
        newAnn = {
          id: `ann_${Date.now()}`,
          pageIndex: currentPage,
          type: 'shape',
          shapeType: 'circle',
          rect: { x: normX, y: normY, width: normW, height: normH },
          color: selectedColor,
          strokeWidth: selectedStrokeWidth,
          createdAt: new Date().toISOString(),
        };
      } else if (activeTool === 'line' || activeTool === 'arrow') {
        newAnn = {
          id: `ann_${Date.now()}`,
          pageIndex: currentPage,
          type: 'shape',
          shapeType: activeTool,
          startPoint: { x: sx, y: sy },
          endPoint: { x: ex, y: ey },
          color: selectedColor,
          strokeWidth: selectedStrokeWidth,
          createdAt: new Date().toISOString(),
        };
      } else if (activeTool === 'underline' || activeTool === 'strikethrough') {
        newAnn = {
          id: `ann_${Date.now()}`,
          pageIndex: currentPage,
          type: activeTool,
          rect: { x: normX, y: normY, width: normW, height: Math.max(0.01, normH) },
          color: selectedColor,
          strokeWidth: selectedStrokeWidth,
          createdAt: new Date().toISOString(),
        };
      }

      if (newAnn) {
        pushUndo([...annotations, newAnn]);
      }

      setActiveShapeStart(null);
      setActiveShapeCurrent(null);
    }
  };

  // Erase Annotation
  const handleAnnotationClick = (ann: NotePdfAnnotation, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeTool === 'eraser') {
      pushUndo(annotations.filter((a) => a.id !== ann.id));
    } else if (activeTool === 'select') {
      setSelectedAnnotationId(ann.id);
      if (ann.type === 'comment') {
        setActiveCommentModal({
          annotationId: ann.id,
          text: ann.text || '',
          author: ann.author || 'User',
          comments: ann.comments || [],
          newReply: '',
          pageIndex: ann.pageIndex,
        });
      }
    }
  };

  // Save Inline Text Editor
  const handleSaveInlineText = () => {
    if (!inlineTextEditor || !inlineTextEditor.text.trim()) {
      setInlineTextEditor(null);
      return;
    }

    const newAnn: NotePdfAnnotation = {
      id: inlineTextEditor.id || `ann_${Date.now()}`,
      pageIndex: currentPage,
      type: 'text',
      rect: {
        x: inlineTextEditor.x,
        y: inlineTextEditor.y,
        width: Math.min(0.5, Math.max(0.15, inlineTextEditor.text.length * 0.015)),
        height: 0.04,
      },
      text: inlineTextEditor.text,
      fontSize: inlineTextEditor.fontSize,
      color: inlineTextEditor.color,
      fillColor: '#FFFFFF',
      createdAt: new Date().toISOString(),
    };

    pushUndo([...annotations.filter((a) => a.id !== newAnn.id), newAnn]);
    setInlineTextEditor(null);
  };

  // Toggle Bookmark
  const toggleCurrentBookmark = () => {
    if (bookmarks.includes(currentPage)) {
      setBookmarks(bookmarks.filter((b) => b !== currentPage));
    } else {
      setBookmarks([...bookmarks, currentPage].sort((a, b) => a - b));
    }
  };

  // Search Functionality
  const handleSearch = async () => {
    if (!pdfDoc || !searchQuery.trim()) return;
    setIsSearching(true);
    const matches: Array<{ pageIndex: number; text: string }> = [];

    for (let i = 0; i < totalPages; i++) {
      let pageText = pageTextCache.current[i];
      if (!pageText) {
        const page = await pdfDoc.getPage(i + 1);
        const textContent = await page.getTextContent();
        pageText = textContent.items.map((it: any) => it.str).join(' ');
        pageTextCache.current[i] = pageText;
      }

      if (pageText.toLowerCase().includes(searchQuery.toLowerCase())) {
        matches.push({ pageIndex: i, text: pageText.slice(0, 80) });
      }
    }

    setSearchMatches(matches);
    setActiveMatchIndex(0);
    setIsSearching(false);

    if (matches.length > 0) {
      setCurrentPage(matches[0].pageIndex);
    }
  };

  const handleNextMatch = () => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIndex + 1) % searchMatches.length;
    setActiveMatchIndex(nextIdx);
    setCurrentPage(searchMatches[nextIdx].pageIndex);
  };

  // AI Study Assistant Generator
  const handleRunAiStudy = async () => {
    try {
      setAiGenerating(true);
      const textToAnalyze =
        pageTextCache.current[currentPage] ||
        Object.values(pageTextCache.current).join('\n').slice(0, 6000) ||
        '';

      const res = await fetch('/api/notes/pdf/ai-study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToAnalyze,
          title: fileName,
          mode: 'all',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.summary);
        setAiTakeaways(data.keyTakeaways || []);
        setAiQuestions(data.questions || []);

        if (data.flashcards && data.flashcards.length > 0) {
          const generatedCards = data.flashcards.map((f: any) => ({
            id: f.id,
            pageIndex: currentPage,
            question: f.question,
            answer: f.answer,
            createdAt: new Date().toISOString(),
          }));
          setFlashcards((prev) => [...prev, ...generatedCards]);
        }
      }
    } catch (err) {
      console.error('AI study error:', err);
    } finally {
      setAiGenerating(false);
    }
  };

  // Export Handlers
  const handleExportAction = async (action: 'download' | 'save_drive' | 'export_json' | 'export_markdown') => {
    setIsExportMenuOpen(false);
    setExportNotice('Preparing document export...');

    try {
      const res = await fetch('/api/notes/pdf/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId,
          annotations,
          pageRange: pageRangeInput || undefined,
          action,
          exportFilename: fileName.replace(/\.pdf$/i, '') + (action === 'save_drive' ? '_annotated.pdf' : '.pdf'),
          pageNotes,
          bookmarks,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        setExportNotice(`Export failed: ${err.error || 'Server error'}`);
        setTimeout(() => setExportNotice(null), 4000);
        return;
      }

      if (action === 'save_drive') {
        const data = await res.json();
        setExportNotice(`Saved to Drive as "${data.file?.name}"!`);
        setTimeout(() => setExportNotice(null), 4000);
      } else if (action === 'export_json') {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName.replace(/\.pdf$/i, '')}_annotations.json`;
        a.click();
        setExportNotice('Annotations exported as JSON.');
        setTimeout(() => setExportNotice(null), 3000);
      } else if (action === 'export_markdown') {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName.replace(/\.pdf$/i, '')}_study_notes.md`;
        a.click();
        setExportNotice('Study guide exported as Markdown.');
        setTimeout(() => setExportNotice(null), 3000);
      } else {
        // Direct PDF binary download
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName.replace(/\.pdf$/i, '')}_annotated.pdf`;
        a.click();
        setExportNotice('Annotated PDF downloaded successfully.');
        setTimeout(() => setExportNotice(null), 3000);
      }
    } catch (err: any) {
      console.error('Export error:', err);
      setExportNotice('Export error occurred.');
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  // Keyboard Navigation Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (inlineTextEditor || activeCommentModal) return;

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (currentPage > 0) setCurrentPage((p) => p - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (currentPage < totalPages - 1) setCurrentPage((p) => p + 1);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3.0, parseFloat((z + 0.15).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.5, parseFloat((z - 0.15).toFixed(2))));
      } else if (e.key === '0') {
        setZoom(1.2);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedAnnotationId) {
          pushUndo(annotations.filter((a) => a.id !== selectedAnnotationId));
          setSelectedAnnotationId(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, totalPages, inlineTextEditor, activeCommentModal, selectedAnnotationId, annotations]);

  // Current Page Annotations
  const currentPageAnnotations = annotations.filter((a) => (a.pageIndex ?? 0) === currentPage);
  const isCurrentBookmarked = bookmarks.includes(currentPage);

  // Filtered Annotations for Study Sidebar
  const filteredAnnotations = highlightColorFilter
    ? annotations.filter((a) => a.color === highlightColorFilter)
    : annotations;

  return (
    <div
      ref={containerRef}
      className={`flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden ${
        isStandaloneModal ? 'fixed inset-0 z-50' : 'w-full h-full rounded-2xl border border-slate-800'
      } ${
        studyModeTheme === 'light'
          ? 'bg-slate-100 text-slate-900'
          : studyModeTheme === 'sepia'
          ? 'bg-[#FBF0D9] text-[#433422]'
          : 'bg-slate-950 text-slate-100'
      }`}
    >
      {/* 1. TOP HEADER TOOLBAR */}
      <div className="h-14 border-b border-slate-800/80 bg-slate-900/95 backdrop-blur px-4 flex items-center justify-between gap-3 flex-shrink-0 z-20">
        {/* Left: Document Info & Side Panel Toggles */}
        <div className="flex items-center gap-3 min-w-0">
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              title="Close PDF Studio"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 border-r border-slate-800 pr-3">
            <button
              onClick={() => setActiveSidePanel(activeSidePanel === 'thumbnails' ? null : 'thumbnails')}
              className={`p-2 rounded-xl transition ${
                activeSidePanel === 'thumbnails'
                  ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle Page Thumbnails"
            >
              <Layers className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveSidePanel(activeSidePanel === 'study' ? null : 'study')}
              className={`p-2 rounded-xl transition ${
                activeSidePanel === 'study'
                  ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Study & Review Center"
            >
              <BookOpen className="w-4 h-4" />
            </button>
          </div>

          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate max-w-xs sm:max-w-md">{fileName}</h1>
            <p className="text-[11px] text-slate-400">
              Page {currentPage + 1} of {totalPages} • {annotations.length} annotations
            </p>
          </div>
        </div>

        {/* Center: Page Navigation & Zoom Controls */}
        <div className="hidden md:flex items-center gap-2 bg-slate-800/60 p-1 rounded-xl border border-slate-700/50">
          <button
            onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
            disabled={currentPage === 0}
            className="p-1.5 text-slate-300 hover:text-white disabled:opacity-40 rounded-lg hover:bg-slate-700 transition"
            title="Previous Page (Left Arrow)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1 text-xs px-1 text-slate-300">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={currentPage + 1}
              onChange={(e) => {
                const p = parseInt(e.target.value, 10);
                if (!isNaN(p) && p >= 1 && p <= totalPages) setCurrentPage(p - 1);
              }}
              className="w-10 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-center text-xs text-white"
            />
            <span>/ {totalPages}</span>
          </div>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={currentPage === totalPages - 1}
            className="p-1.5 text-slate-300 hover:text-white disabled:opacity-40 rounded-lg hover:bg-slate-700 transition"
            title="Next Page (Right Arrow)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-slate-700 mx-1" />

          {/* Zoom controls */}
          <button
            onClick={() => setZoom((z) => Math.max(0.5, parseFloat((z - 0.15).toFixed(2))))}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700 transition"
            title="Zoom Out (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-slate-300 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(3.0, parseFloat((z + 0.15).toFixed(2))))}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700 transition"
            title="Zoom In (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700 transition"
            title="Rotate 90° Clockwise"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            onClick={toggleCurrentBookmark}
            className={`p-1.5 rounded-lg transition ${
              isCurrentBookmarked ? 'text-amber-400 bg-amber-400/20' : 'text-slate-400 hover:text-amber-400 hover:bg-slate-700'
            }`}
            title={isCurrentBookmarked ? 'Remove Bookmark' : 'Bookmark this page'}
          >
            {isCurrentBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
        </div>

        {/* Right: Search, Export & Fullscreen */}
        <div className="flex items-center gap-2">
          {/* Quick Search */}
          <div className="relative hidden lg:flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Find in PDF..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="w-36 focus:w-48 transition-all pl-8 pr-6 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {searchMatches.length > 0 && (
              <button
                onClick={handleNextMatch}
                className="absolute right-2 text-[10px] text-indigo-400 font-semibold"
                title="Next match"
              >
                {activeMatchIndex + 1}/{searchMatches.length}
              </button>
            )}
          </div>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {isExportMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95">
                <div className="text-[10px] font-bold text-slate-400 px-3 py-1 uppercase tracking-wider">
                  PDF Export Options
                </div>
                <button
                  onClick={() => handleExportAction('download')}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <FileDown className="w-4 h-4 text-indigo-400" />
                  <div>
                    <p className="font-semibold">Download Annotated PDF</p>
                    <p className="text-[10px] text-slate-400">Burns annotations into standard PDF vectors</p>
                  </div>
                </button>
                <button
                  onClick={() => handleExportAction('save_drive')}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <Save className="w-4 h-4 text-emerald-400" />
                  <div>
                    <p className="font-semibold">Save Copy to NexaVault Drive</p>
                    <p className="text-[10px] text-slate-400">Stores as new version in your files</p>
                  </div>
                </button>
                <button
                  onClick={() => {
                    setIsExportMenuOpen(false);
                    setPageRangeModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <Layers className="w-4 h-4 text-amber-400" />
                  <div>
                    <p className="font-semibold">Export Selected Pages</p>
                    <p className="text-[10px] text-slate-400">Specify page range e.g. 1-3, 5</p>
                  </div>
                </button>
                <div className="h-px bg-slate-800 my-1" />
                <button
                  onClick={() => handleExportAction('export_markdown')}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <BookOpen className="w-4 h-4 text-sky-400" />
                  <div>
                    <p className="font-semibold">Export Study Notes (Markdown)</p>
                    <p className="text-[10px] text-slate-400">Highlights, comments & page notes</p>
                  </div>
                </button>
                <button
                  onClick={() => handleExportAction('export_json')}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <List className="w-4 h-4 text-purple-400" />
                  <div>
                    <p className="font-semibold">Export Structured Annotations</p>
                    <p className="text-[10px] text-slate-400">Normalized JSON schema coordinates</p>
                  </div>
                </button>
                <button
                  onClick={() => {
                    setIsExportMenuOpen(false);
                    window.print();
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-white hover:bg-slate-800 rounded-xl transition flex items-center gap-2.5"
                >
                  <Printer className="w-4 h-4 text-slate-400" />
                  <div>
                    <p className="font-semibold">Print-Friendly Output</p>
                    <p className="text-[10px] text-slate-400">Standard system printer dialog</p>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => {
              if (!isFullscreen) {
                containerRef.current?.requestFullscreen?.();
                setIsFullscreen(true);
              } else {
                document.exitFullscreen?.();
                setIsFullscreen(false);
              }
            }}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 2. ANNOTATION TOOLS STRIP */}
      <div className="h-12 border-b border-slate-800/60 bg-slate-900/70 px-4 flex items-center justify-between gap-3 overflow-x-auto flex-shrink-0 z-10">
        {/* Drawing & Markup Tools */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTool('select')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'select' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Select & Pan Tool"
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('highlighter')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'highlighter' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Text Highlighter (0.35 opacity)"
          >
            <Highlighter className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('pen')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'pen' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Freehand Pen (Stylus Pressure)"
          >
            <PenTool className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('text')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'text' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Insert Text Box"
          >
            <Type className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('comment')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'comment' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Sticky Comment Pin"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-800 mx-1" />

          {/* Shapes */}
          <button
            onClick={() => setActiveTool('rectangle')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'rectangle' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Rectangle Shape"
          >
            <Square className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('circle')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'circle' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Circle / Ellipse"
          >
            <Circle className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('arrow')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'arrow' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Arrow"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => setActiveTool('line')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'line' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Straight Line"
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-800 mx-1" />

          <button
            onClick={() => setActiveTool('eraser')}
            className={`p-2 rounded-xl transition ${
              activeTool === 'eraser' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
            }`}
            title="Eraser (Click to delete annotation)"
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>

        {/* Color Palette & Stroke Width */}
        <div className="flex items-center gap-3">
          {/* Colors */}
          <div className="flex items-center gap-1.5 bg-slate-800/50 p-1 rounded-xl border border-slate-700/40">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c.hex}
                onClick={() => setSelectedColor(c.hex)}
                className={`w-5 h-5 rounded-full transition transform hover:scale-110 ${c.bg} ${
                  selectedColor === c.hex ? 'ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-900 scale-110' : ''
                }`}
                title={c.name}
              />
            ))}
          </div>

          {/* Stroke Width Selector */}
          <div className="hidden sm:flex items-center gap-1 bg-slate-800/50 p-1 rounded-xl border border-slate-700/40">
            {STROKE_WIDTHS.map((sw) => (
              <button
                key={sw.value}
                onClick={() => setSelectedStrokeWidth(sw.value)}
                className={`px-2 py-0.5 text-[10px] font-semibold rounded-lg transition ${
                  selectedStrokeWidth === sw.value
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sw.label}
              </button>
            ))}
          </div>

          {/* Undo / Redo */}
          <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
            <button
              onClick={handleUndo}
              disabled={historyUndo.length === 0}
              className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-800 transition"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={historyRedo.length === 0}
              className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-800 transition"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 3. MAIN WORKSPACE BODY */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* LEFT PANEL: THUMBNAIL SIDEBAR */}
        {activeSidePanel === 'thumbnails' && (
          <div className="w-56 border-r border-slate-800 bg-slate-900/60 p-3 overflow-y-auto flex flex-col gap-3 flex-shrink-0 animate-in slide-in-from-left duration-200">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pages ({totalPages})</span>
              <button
                onClick={() => setActiveSidePanel(null)}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-3">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const isSelected = idx === currentPage;
                const isBookmarked = bookmarks.includes(idx);
                const pageAnnsCount = annotations.filter((a) => (a.pageIndex ?? 0) === idx).length;

                return (
                  <div
                    key={idx}
                    onClick={() => setCurrentPage(idx)}
                    className={`p-2 rounded-xl border text-center cursor-pointer transition relative group ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-600/10 shadow-md'
                        : 'border-slate-800 bg-slate-800/30 hover:border-slate-700 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="w-full aspect-[3/4] bg-white rounded shadow flex items-center justify-center text-slate-400 text-xs font-bold relative overflow-hidden">
                      <span className="text-slate-800 opacity-60">Page {idx + 1}</span>
                      {/* Bookmark indicator */}
                      {isBookmarked && (
                        <div className="absolute top-0 right-1 text-amber-500">
                          <Bookmark className="w-4 h-4 fill-amber-500" />
                        </div>
                      )}
                      {/* Annotation badge */}
                      {pageAnnsCount > 0 && (
                        <div className="absolute bottom-1 right-1 bg-indigo-600 text-white text-[9px] px-1 rounded-full font-bold">
                          {pageAnnsCount}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-400 mt-1 block">
                      Page {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CENTER: INTERACTIVE PDF CANVAS & SVG OVERLAY */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-6 relative bg-slate-950/40">
          {/* Password Unlock Screen */}
          {isPasswordProtected && (
            <div className="max-w-md w-full p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20 mx-auto flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Password Protected Document</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Enter the encryption password to view and annotate this PDF.
                </p>
              </div>
              <input
                type="password"
                placeholder="Enter password..."
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && renderCurrentPage()}
                className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {passwordError && <p className="text-xs text-rose-400">{passwordError}</p>}
              <button
                onClick={() => renderCurrentPage()}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition"
              >
                Unlock Document
              </button>
            </div>
          )}

          {/* Loading Indicator */}
          {loading && !isPasswordProtected && (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <span className="text-sm font-medium">Rendering PDF page...</span>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="max-w-sm p-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
              <p className="text-sm text-rose-300">{errorMessage}</p>
            </div>
          )}

          {/* Actual PDF Canvas and Overlay */}
          {!loading && !isPasswordProtected && !errorMessage && (
            <div
              className="relative shadow-2xl rounded-sm transition-transform duration-150"
              style={{
                transform: `rotate(${rotation}deg)`,
              }}
            >
              {/* Layer 1: PDF Render Canvas */}
              <canvas
                ref={canvasRef}
                className="block bg-white rounded-sm pointer-events-none"
              />

              {/* Layer 2: Interactive SVG Annotation Overlay */}
              <svg
                ref={overlayRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
                style={{
                  cursor: activeTool === 'select' ? 'default' : activeTool === 'eraser' ? 'cell' : 'crosshair',
                }}
              >
                {/* 1. Existing Saved Annotations for this Page */}
                {currentPageAnnotations.map((ann) => {
                  const isSelected = selectedAnnotationId === ann.id;

                  // Highlighting
                  if (ann.type === 'highlight' && ann.rect) {
                    return (
                      <rect
                        key={ann.id}
                        x={`${ann.rect.x * 100}%`}
                        y={`${ann.rect.y * 100}%`}
                        width={`${ann.rect.width * 100}%`}
                        height={`${ann.rect.height * 100}%`}
                        fill={ann.color || '#FACC15'}
                        fillOpacity={ann.opacity ?? 0.35}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer hover:stroke-indigo-400 hover:stroke-2"
                      />
                    );
                  }

                  // Underline
                  if (ann.type === 'underline' && ann.rect) {
                    const x1 = ann.rect.x * 100;
                    const x2 = (ann.rect.x + ann.rect.width) * 100;
                    const y = (ann.rect.y + ann.rect.height) * 100;
                    return (
                      <line
                        key={ann.id}
                        x1={`${x1}%`}
                        y1={`${y}%`}
                        x2={`${x2}%`}
                        y2={`${y}%`}
                        stroke={ann.color || '#FACC15'}
                        strokeWidth={ann.strokeWidth || 3}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer"
                      />
                    );
                  }

                  // Strikethrough
                  if (ann.type === 'strikethrough' && ann.rect) {
                    const x1 = ann.rect.x * 100;
                    const x2 = (ann.rect.x + ann.rect.width) * 100;
                    const y = (ann.rect.y + ann.rect.height / 2) * 100;
                    return (
                      <line
                        key={ann.id}
                        x1={`${x1}%`}
                        y1={`${y}%`}
                        x2={`${x2}%`}
                        y2={`${y}%`}
                        stroke={ann.color || '#F43F5E'}
                        strokeWidth={ann.strokeWidth || 3}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer"
                      />
                    );
                  }

                  // Text Annotation
                  if (ann.type === 'text' && ann.text && ann.rect) {
                    return (
                      <g
                        key={ann.id}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer group"
                      >
                        <rect
                          x={`${ann.rect.x * 100}%`}
                          y={`${ann.rect.y * 100}%`}
                          width={`${ann.rect.width * 100}%`}
                          height={`${ann.rect.height * 100}%`}
                          fill={ann.fillColor || '#FFFFFF'}
                          fillOpacity={0.9}
                          stroke={isSelected ? '#6366F1' : '#E2E8F0'}
                          strokeWidth={isSelected ? 2 : 1}
                          rx="4"
                        />
                        <text
                          x={`${ann.rect.x * 100 + 1}%`}
                          y={`${ann.rect.y * 100 + 2.5}%`}
                          fill={ann.color || '#0F172A'}
                          fontSize={ann.fontSize || 12}
                          fontWeight="bold"
                        >
                          {ann.text}
                        </text>
                      </g>
                    );
                  }

                  // Sticky Comment Pin
                  if (ann.type === 'comment' && ann.rect) {
                    return (
                      <g
                        key={ann.id}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer transform hover:scale-125 transition"
                      >
                        <circle
                          cx={`${ann.rect.x * 100}%`}
                          cy={`${ann.rect.y * 100}%`}
                          r="10"
                          fill={ann.color || '#6366F1'}
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={`${ann.rect.x * 100}%`}
                          y={`${ann.rect.y * 100}%`}
                          textAnchor="middle"
                          dy="3.5"
                          fill="#FFFFFF"
                          fontSize="9"
                          fontWeight="bold"
                        >
                          C
                        </text>
                      </g>
                    );
                  }

                  // Shapes (Rectangle)
                  if (ann.type === 'shape' && ann.shapeType === 'rectangle' && ann.rect) {
                    return (
                      <rect
                        key={ann.id}
                        x={`${ann.rect.x * 100}%`}
                        y={`${ann.rect.y * 100}%`}
                        width={`${ann.rect.width * 100}%`}
                        height={`${ann.rect.height * 100}%`}
                        fill="none"
                        stroke={ann.color || '#3B82F6'}
                        strokeWidth={ann.strokeWidth || 3}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer"
                      />
                    );
                  }

                  // Shapes (Circle)
                  if (ann.type === 'shape' && ann.shapeType === 'circle' && ann.rect) {
                    const cx = (ann.rect.x + ann.rect.width / 2) * 100;
                    const cy = (ann.rect.y + ann.rect.height / 2) * 100;
                    const rx = (ann.rect.width / 2) * 100;
                    const ry = (ann.rect.height / 2) * 100;
                    return (
                      <ellipse
                        key={ann.id}
                        cx={`${cx}%`}
                        cy={`${cy}%`}
                        rx={`${rx}%`}
                        ry={`${ry}%`}
                        fill="none"
                        stroke={ann.color || '#3B82F6'}
                        strokeWidth={ann.strokeWidth || 3}
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer"
                      />
                    );
                  }

                  // Freehand Drawing / Strokes
                  if ((ann.type === 'drawing' || ann.type === 'highlight') && ann.points && ann.points.length > 1) {
                    const pathData = ann.points.reduce((acc, pt, idx) => {
                      const cmd = idx === 0 ? 'M' : 'L';
                      return `${acc} ${cmd} ${pt.x * 100} ${pt.y * 100}`;
                    }, '');

                    return (
                      <path
                        key={ann.id}
                        d={pathData}
                        fill="none"
                        stroke={ann.color || '#3B82F6'}
                        strokeWidth={ann.strokeWidth || 3}
                        strokeOpacity={ann.opacity ?? 1.0}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        onClick={(e) => handleAnnotationClick(ann, e)}
                        className="cursor-pointer hover:opacity-80"
                      />
                    );
                  }

                  return null;
                })}

                {/* 2. Active Freehand Stroke being drawn */}
                {activeStrokePoints.length > 1 && (
                  <path
                    d={activeStrokePoints.reduce((acc, pt, idx) => {
                      const cmd = idx === 0 ? 'M' : 'L';
                      return `${acc} ${cmd} ${pt.x * 100} ${pt.y * 100}`;
                    }, '')}
                    fill="none"
                    stroke={selectedColor}
                    strokeWidth={activeTool === 'highlighter' ? 18 : selectedStrokeWidth}
                    strokeOpacity={activeTool === 'highlighter' ? 0.35 : 1.0}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* 3. Active Shape being drawn */}
                {activeShapeStart && activeShapeCurrent && (
                  <rect
                    x={`${Math.min(activeShapeStart.x, activeShapeCurrent.x) * 100}%`}
                    y={`${Math.min(activeShapeStart.y, activeShapeCurrent.y) * 100}%`}
                    width={`${Math.abs(activeShapeCurrent.x - activeShapeStart.x) * 100}%`}
                    height={`${Math.abs(activeShapeCurrent.y - activeShapeStart.y) * 100}%`}
                    fill="none"
                    stroke={selectedColor}
                    strokeWidth={selectedStrokeWidth}
                    strokeDasharray="4 4"
                  />
                )}
              </svg>

              {/* Inline Text Box Editor */}
              {inlineTextEditor && (
                <div
                  className="absolute z-30 bg-white p-2 rounded-xl shadow-2xl border border-slate-300"
                  style={{
                    left: `${inlineTextEditor.x * 100}%`,
                    top: `${inlineTextEditor.y * 100}%`,
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    placeholder="Enter text annotation..."
                    value={inlineTextEditor.text}
                    onChange={(e) => setInlineTextEditor({ ...inlineTextEditor, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveInlineText();
                      if (e.key === 'Escape') setInlineTextEditor(null);
                    }}
                    className="px-2 py-1 text-slate-900 font-semibold text-xs border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="flex items-center justify-end gap-1 mt-1">
                    <button
                      onClick={() => setInlineTextEditor(null)}
                      className="px-2 py-0.5 text-[10px] text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveInlineText}
                      className="px-2 py-0.5 text-[10px] bg-indigo-600 text-white rounded font-semibold"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT PANEL: STUDY & REVIEW CENTER */}
        {activeSidePanel === 'study' && (
          <div className="w-80 border-l border-slate-800 bg-slate-900/90 p-4 flex flex-col gap-4 flex-shrink-0 animate-in slide-in-from-right duration-200 z-10">
            {/* Header with Tabs */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Study & Review</h3>
              </div>
              <button
                onClick={() => setActiveSidePanel(null)}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tab Pills */}
            <div className="grid grid-cols-3 gap-1 bg-slate-800/60 p-1 rounded-xl text-[11px] font-semibold text-slate-400">
              <button
                onClick={() => setStudyTab('annotations')}
                className={`py-1 rounded-lg transition ${
                  studyTab === 'annotations' ? 'bg-indigo-600 text-white shadow' : 'hover:text-slate-200'
                }`}
              >
                Marks ({annotations.length})
              </button>
              <button
                onClick={() => setStudyTab('notes')}
                className={`py-1 rounded-lg transition ${
                  studyTab === 'notes' ? 'bg-indigo-600 text-white shadow' : 'hover:text-slate-200'
                }`}
              >
                Page Note
              </button>
              <button
                onClick={() => setStudyTab('flashcards')}
                className={`py-1 rounded-lg transition ${
                  studyTab === 'flashcards' ? 'bg-indigo-600 text-white shadow' : 'hover:text-slate-200'
                }`}
              >
                Cards ({flashcards.length})
              </button>
            </div>

            {/* Secondary Tabs */}
            <div className="flex items-center justify-between gap-1 text-[11px]">
              <button
                onClick={() => setStudyTab('bookmarks')}
                className={`px-2.5 py-1 rounded-lg border transition ${
                  studyTab === 'bookmarks'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-400 font-semibold'
                    : 'border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Bookmarks ({bookmarks.length})
              </button>
              <button
                onClick={() => setStudyTab('ai')}
                className={`px-2.5 py-1 rounded-lg border transition flex items-center gap-1.5 ${
                  studyTab === 'ai'
                    ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-400 font-semibold'
                    : 'border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3 h-3 text-indigo-400" />
                <span>AI Study</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-3">
              {/* 1. ANNOTATIONS LIST TAB */}
              {studyTab === 'annotations' && (
                <div className="space-y-3">
                  {/* Filter by Highlight Color */}
                  <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                    <span>Filter Color:</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setHighlightColorFilter(null)}
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          highlightColorFilter === null ? 'bg-slate-700 text-white font-bold' : 'text-slate-500'
                        }`}
                      >
                        All
                      </button>
                      {COLOR_PALETTE.slice(0, 5).map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setHighlightColorFilter(c.hex)}
                          className={`w-3.5 h-3.5 rounded-full ${c.bg} ${
                            highlightColorFilter === c.hex ? 'ring-2 ring-white' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {filteredAnnotations.length === 0 ? (
                    <div className="py-10 text-center text-slate-500 text-xs">
                      No annotations matching criteria. Select a tool to highlight or draw.
                    </div>
                  ) : (
                    filteredAnnotations.map((ann) => (
                      <div
                        key={ann.id}
                        onClick={() => {
                          setCurrentPage(ann.pageIndex ?? 0);
                          setSelectedAnnotationId(ann.id);
                        }}
                        className={`p-3 rounded-2xl border cursor-pointer transition text-left flex items-start gap-3 ${
                          selectedAnnotationId === ann.id
                            ? 'border-indigo-500 bg-indigo-600/10 shadow'
                            : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                        }`}
                      >
                        <div
                          className="w-3 h-3 rounded-full mt-1 flex-shrink-0"
                          style={{ backgroundColor: ann.color || '#FACC15' }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white capitalize">{ann.type}</span>
                            <span className="text-[10px] text-slate-400">Page {ann.pageIndex + 1}</span>
                          </div>
                          {ann.text && (
                            <p className="text-xs text-slate-300 mt-1 line-clamp-2 italic">
                              "{ann.text}"
                            </p>
                          )}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            pushUndo(annotations.filter((a) => a.id !== ann.id));
                          }}
                          className="text-slate-500 hover:text-rose-400 p-1 rounded"
                          title="Delete annotation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 2. PAGE NOTE TAB */}
              {studyTab === 'notes' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Notes for Page {currentPage + 1}:</span>
                    <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Autosaved
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    placeholder="Type page-specific notes, key summaries, or study thoughts..."
                    value={pageNotes[currentPage] || ''}
                    onChange={(e) => setPageNotes({ ...pageNotes, [currentPage]: e.target.value })}
                    className="w-full p-3 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  />
                </div>
              )}

              {/* 3. FLASHCARDS TAB */}
              {studyTab === 'flashcards' && (
                <div className="space-y-4">
                  {flashcards.length > 0 && (
                    <button
                      onClick={() => {
                        setFlashcardReviewIndex(0);
                        setFlashcardFlipped(false);
                        setIsReviewingFlashcards(!isReviewingFlashcards);
                      }}
                      className="w-full py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold shadow-md transition"
                    >
                      {isReviewingFlashcards ? 'Exit Practice Mode' : 'Start Flashcard Practice Mode'}
                    </button>
                  )}

                  {isReviewingFlashcards && flashcards.length > 0 ? (
                    <div className="bg-slate-800/90 border border-indigo-500/40 rounded-2xl p-5 text-center space-y-4">
                      <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">
                        Card {flashcardReviewIndex + 1} of {flashcards.length}
                      </span>
                      <div
                        onClick={() => setFlashcardFlipped(!flashcardFlipped)}
                        className="min-h-32 p-4 bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-center cursor-pointer transition hover:border-indigo-400 select-none"
                      >
                        <p className="text-sm font-semibold text-white">
                          {flashcardFlipped
                            ? flashcards[flashcardReviewIndex].answer
                            : flashcards[flashcardReviewIndex].question}
                        </p>
                      </div>
                      <p className="text-[10px] text-slate-500">Click card to flip</p>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => {
                            setFlashcardReviewIndex((i) => Math.max(0, i - 1));
                            setFlashcardFlipped(false);
                          }}
                          disabled={flashcardReviewIndex === 0}
                          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs text-white rounded-lg"
                        >
                          Prev
                        </button>
                        <button
                          onClick={() => {
                            setFlashcardReviewIndex((i) => Math.min(flashcards.length - 1, i + 1));
                            setFlashcardFlipped(false);
                          }}
                          disabled={flashcardReviewIndex === flashcards.length - 1}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs text-white rounded-lg"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {flashcards.map((card) => (
                        <div
                          key={card.id}
                          className="p-3 bg-slate-800/40 border border-slate-700/60 rounded-xl space-y-1.5 text-left"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-indigo-400">Q: {card.question}</span>
                            <button
                              onClick={() => setFlashcards(flashcards.filter((f) => f.id !== card.id))}
                              className="text-slate-500 hover:text-rose-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-xs text-slate-300">A: {card.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. BOOKMARKS TAB */}
              {studyTab === 'bookmarks' && (
                <div className="space-y-2">
                  {bookmarks.length === 0 ? (
                    <div className="py-10 text-center text-slate-500 text-xs">
                      No bookmarked pages yet. Click the bookmark icon in the top toolbar to bookmark page {currentPage + 1}.
                    </div>
                  ) : (
                    bookmarks.map((bm) => (
                      <div
                        key={bm}
                        onClick={() => setCurrentPage(bm)}
                        className="p-3 bg-slate-800/40 hover:bg-slate-800 border border-slate-700/60 rounded-xl flex items-center justify-between cursor-pointer transition"
                      >
                        <div className="flex items-center gap-2">
                          <BookmarkCheck className="w-4 h-4 text-amber-400" />
                          <span className="text-xs font-bold text-white">Page {bm + 1}</span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookmarks(bookmarks.filter((b) => b !== bm));
                          }}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 5. AI STUDY TAB */}
              {studyTab === 'ai' && (
                <div className="space-y-4">
                  <div className="p-3 bg-indigo-600/10 border border-indigo-500/30 rounded-xl space-y-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                      <span className="text-xs font-bold text-white">Document AI Analysis</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Extract executive summaries, key concept takeaways, and self-test questions from this document.
                    </p>
                    <button
                      onClick={handleRunAiStudy}
                      disabled={aiGenerating}
                      className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition"
                    >
                      {aiGenerating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Analyzing text...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Generate Study Guide</span>
                        </>
                      )}
                    </button>
                  </div>

                  {aiSummary && (
                    <div className="p-3 bg-slate-800/40 border border-slate-700 rounded-xl space-y-1.5 text-left">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Executive Summary</span>
                      <p className="text-xs text-slate-300 leading-relaxed">{aiSummary}</p>
                    </div>
                  )}

                  {aiTakeaways.length > 0 && (
                    <div className="p-3 bg-slate-800/40 border border-slate-700 rounded-xl space-y-2 text-left">
                      <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Key Concepts</span>
                      <ul className="text-xs text-slate-300 space-y-1.5 list-disc pl-4">
                        {aiTakeaways.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiQuestions.length > 0 && (
                    <div className="p-3 bg-slate-800/40 border border-slate-700 rounded-xl space-y-2 text-left">
                      <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">Review Questions</span>
                      <div className="space-y-2">
                        {aiQuestions.map((q, idx) => (
                          <div key={idx} className="text-xs text-slate-300 space-y-1">
                            <p className="font-semibold text-white">Q{idx + 1}: {q.question}</p>
                            {q.expectedAnswer && (
                              <p className="text-[11px] text-slate-400 italic">Expected: {q.expectedAnswer}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. STICKY COMMENT THREAD MODAL */}
      {activeCommentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Comment Discussion</h3>
              </div>
              <button
                onClick={() => setActiveCommentModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Comment Body */}
            <div className="space-y-3 max-h-60 overflow-y-auto">
              <div className="p-3 bg-slate-800/70 rounded-xl space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-indigo-400">{activeCommentModal.author}</span>
                  <span className="text-slate-500">Page {activeCommentModal.pageIndex + 1}</span>
                </div>
                <p className="text-xs text-white">{activeCommentModal.text}</p>
              </div>

              {/* Replies */}
              {activeCommentModal.comments.map((rep) => (
                <div key={rep.id} className="p-2.5 bg-slate-800/40 border border-slate-700/50 rounded-xl space-y-1 ml-4">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-slate-300">{rep.author}</span>
                    <span className="text-slate-500">{new Date(rep.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-xs text-slate-200">{rep.text}</p>
                </div>
              ))}
            </div>

            {/* Add Reply */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <input
                type="text"
                placeholder="Write a reply..."
                value={activeCommentModal.newReply}
                onChange={(e) => setActiveCommentModal({ ...activeCommentModal, newReply: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && activeCommentModal.newReply.trim()) {
                    const replyObj: NotePdfComment = {
                      id: `rep_${Date.now()}`,
                      author: 'User',
                      text: activeCommentModal.newReply.trim(),
                      createdAt: new Date().toISOString(),
                    };
                    const updated = annotations.map((a) => {
                      if (a.id === activeCommentModal.annotationId) {
                        return { ...a, comments: [...(a.comments || []), replyObj] };
                      }
                      return a;
                    });
                    pushUndo(updated);
                    setActiveCommentModal({
                      ...activeCommentModal,
                      comments: [...activeCommentModal.comments, replyObj],
                      newReply: '',
                    });
                  }
                }}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. PAGE RANGE EXPORT MODAL */}
      {pageRangeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-white">Export Selected Pages</h3>
            <p className="text-xs text-slate-400">
              Enter page range (e.g. 1-3, 5). Total pages available: {totalPages}.
            </p>
            <input
              type="text"
              placeholder={`e.g. 1-${Math.min(3, totalPages)}`}
              value={pageRangeInput}
              onChange={(e) => setPageRangeInput(e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPageRangeModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setPageRangeModalOpen(false);
                  handleExportAction('download');
                }}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold"
              >
                Export Pages
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. TOAST NOTIFICATION */}
      {exportNotice && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-indigo-500/40 text-white px-5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 text-xs animate-in slide-in-from-bottom duration-200">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{exportNotice}</span>
        </div>
      )}
    </div>
  );
}
