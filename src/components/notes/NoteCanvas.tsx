'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  NoteDrawingStroke,
  NoteDrawingPoint,
  NoteVectorShape,
  DrawingToolType,
  ShapeType,
} from '@/types/notes';
import {
  Pen,
  Highlighter,
  Pencil,
  Paintbrush,
  Eraser,
  RotateCcw,
  RotateCw,
  Trash2,
  Check,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Hand,
  Sparkles,
  Download,
  Grid,
  FileText,
  Shapes,
  Move,
  Scissors,
  HelpCircle,
} from 'lucide-react';
import { clsx } from 'clsx';
import { detectShapeFromPoints } from '@/lib/notes/shapeRecognition';
import { NoteOcrModal } from './NoteOcrModal';

interface NoteCanvasProps {
  initialStrokes?: NoteDrawingStroke[];
  initialShapes?: NoteVectorShape[];
  onChange: (strokes: NoteDrawingStroke[], shapes?: NoteVectorShape[]) => void;
  onOcrInsertText?: (text: string) => void;
  readOnly?: boolean;
}

const PALETTE = [
  '#f8fafc', // White / Slate 50
  '#6366f1', // Indigo
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#a855f7', // Purple
  '#0f172a', // Deep Slate
];

export const NoteCanvas: React.FC<NoteCanvasProps> = ({
  initialStrokes = [],
  initialShapes = [],
  onChange,
  onOcrInsertText,
  readOnly = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Document state
  const [strokes, setStrokes] = useState<NoteDrawingStroke[]>(initialStrokes);
  const [shapes, setShapes] = useState<NoteVectorShape[]>(initialShapes);
  const [history, setHistory] = useState<Array<{ strokes: NoteDrawingStroke[]; shapes: NoteVectorShape[] }>>([
    { strokes: initialStrokes, shapes: initialShapes },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Tools & Styling
  const [currentTool, setCurrentTool] = useState<DrawingToolType>('pen');
  const [selectedShapeType, setSelectedShapeType] = useState<ShapeType>('circle');
  const [currentColor, setCurrentColor] = useState<string>('#6366f1');
  const [strokeSize, setStrokeSize] = useState<number>(3);
  const [strokeOpacity, setStrokeOpacity] = useState<number>(1);
  const [neatShapesEnabled, setNeatShapesEnabled] = useState(true);
  const [gridOverlay, setGridOverlay] = useState<'none' | 'lined' | 'grid' | 'dots'>('grid');

  // Zoom & Pan transformation state
  const [zoom, setZoom] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Active interaction refs
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef<NoteDrawingPoint[]>([]);
  const activePointerTypeRef = useRef<string>('mouse');

  // Lasso selection state
  const [lassoPolygon, setLassoPolygon] = useState<NoteDrawingPoint[]>([]);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const isDraggingSelectionRef = useRef(false);
  const dragStartPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // OCR Handwriting Recognition State
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [ocrRecognizedText, setOcrRecognizedText] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState(0);
  const [ocrPreviewImage, setOcrPreviewImage] = useState<string | undefined>(undefined);

  // Record history snapshot for undo/redo
  const recordHistory = useCallback(
    (newStrokes: NoteDrawingStroke[], newShapes: NoteVectorShape[]) => {
      const trimmed = history.slice(0, historyIndex + 1);
      const nextHistory = [...trimmed, { strokes: newStrokes, shapes: newShapes }].slice(-30); // Max 30 levels
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
      onChange(newStrokes, newShapes);
    },
    [history, historyIndex, onChange]
  );

  // Coordinate transformations
  const screenToDoc = useCallback(
    (screenX: number, screenY: number) => {
      return {
        x: (screenX - panOffset.x) / zoom,
        y: (screenY - panOffset.y) / zoom,
      };
    },
    [panOffset, zoom]
  );

  // Main Canvas Rendering
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Render Grid guidelines
    if (gridOverlay !== 'none') {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.75;

      const spacing = 28 * zoom;
      const startX = panOffset.x % spacing;
      const startY = panOffset.y % spacing;

      if (gridOverlay === 'lined') {
        for (let y = startY; y < canvas.height; y += spacing) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }
      } else if (gridOverlay === 'grid') {
        ctx.strokeStyle = '#1e293b';
        for (let x = startX; x < canvas.width; x += spacing) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
        for (let y = startY; y < canvas.height; y += spacing) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }
      } else if (gridOverlay === 'dots') {
        ctx.fillStyle = '#475569';
        for (let x = startX; x < canvas.width; x += spacing) {
          for (let y = startY; y < canvas.height; y += spacing) {
            ctx.beginPath();
            ctx.arc(x, y, 1.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Apply Zoom & Pan Transformation to Drawing Context
    ctx.translate(panOffset.x, panOffset.y);
    ctx.scale(zoom, zoom);

    // Render Vector Shapes
    shapes.forEach((s) => {
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.fillStyle = s.fill || 'transparent';
      ctx.globalAlpha = s.opacity || 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (s.type === 'line') {
        ctx.beginPath();
        ctx.moveTo(s.startX, s.startY);
        ctx.lineTo(s.endX, s.endY);
        ctx.stroke();
      } else if (s.type === 'rectangle') {
        const w = s.endX - s.startX;
        const h = s.endY - s.startY;
        ctx.beginPath();
        ctx.rect(s.startX, s.startY, w, h);
        if (s.fill && s.fill !== 'transparent') ctx.fill();
        ctx.stroke();
      } else if (s.type === 'circle') {
        const cx = (s.startX + s.endX) / 2;
        const cy = (s.startY + s.endY) / 2;
        const rx = Math.abs(s.endX - s.startX) / 2;
        const ry = Math.abs(s.endY - s.startY) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        if (s.fill && s.fill !== 'transparent') ctx.fill();
        ctx.stroke();
      } else if (s.type === 'triangle') {
        const cx = (s.startX + s.endX) / 2;
        ctx.beginPath();
        ctx.moveTo(cx, s.startY);
        ctx.lineTo(s.endX, s.endY);
        ctx.lineTo(s.startX, s.endY);
        ctx.closePath();
        if (s.fill && s.fill !== 'transparent') ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });

    // Render Drawing Strokes
    strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;

      const isSelected = selectedStrokeIds.includes(stroke.id);

      ctx.save();
      ctx.strokeStyle = isSelected ? '#38bdf8' : stroke.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Tool variations
      if (stroke.tool === 'highlighter') {
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = stroke.size * 3.5;
      } else if (stroke.tool === 'pencil') {
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = stroke.size * 0.8;
      } else if (stroke.tool === 'brush') {
        ctx.globalAlpha = stroke.opacity || 0.9;
        ctx.lineWidth = stroke.size * 1.5;
      } else {
        ctx.globalAlpha = stroke.opacity || 1.0;
        ctx.lineWidth = stroke.size;
      }

      // Draw points with pressure sensitivity modulation
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

      for (let i = 1; i < stroke.points.length; i++) {
        const p1 = stroke.points[i - 1];
        const p2 = stroke.points[i];

        // Smooth quadratic bezier curve
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        if (p2.pressure !== undefined && p2.pressure > 0) {
          ctx.lineWidth = Math.max(1, stroke.size * (0.4 + p2.pressure * 1.2));
        }

        ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
      }
      ctx.stroke();

      // If selected by lasso, render subtle glow
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    });

    // Render active lasso polygon
    if (currentTool === 'lasso' && lassoPolygon.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(lassoPolygon[0].x, lassoPolygon[0].y);
      for (let i = 1; i < lassoPolygon.length; i++) {
        ctx.lineTo(lassoPolygon[i].x, lassoPolygon[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }, [strokes, shapes, gridOverlay, panOffset, zoom, selectedStrokeIds, currentTool, lassoPolygon]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Adjust canvas size to match DOM bounding client rect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      canvas.width = rect.width;
      canvas.height = rect.height;
      renderCanvas();
    }
  }, [renderCanvas]);

  // POINTER DOWN: Supports Mouse, Touch, Stylus Pen
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Palm Rejection: If an active stylus pen is drawing, ignore other finger touch events
    if (activePointerTypeRef.current === 'pen' && e.pointerType === 'touch') {
      return;
    }
    activePointerTypeRef.current = e.pointerType;

    // Stylus eraser-end detection (buttons = 32)
    const isStylusEraser = (e.buttons & 32) === 32;
    const effectiveTool = isStylusEraser ? 'eraser' : currentTool;

    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;

    // Pan Mode or Middle click
    if (effectiveTool === 'brush' && e.buttons === 4) {
      isPanningRef.current = true;
      panStartRef.current = { x: screenX - panOffset.x, y: screenY - panOffset.y };
      return;
    }

    const docCoords = screenToDoc(screenX, screenY);
    const point: NoteDrawingPoint = {
      x: docCoords.x,
      y: docCoords.y,
      pressure: e.pressure || 0.5,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
    };

    if (effectiveTool === 'lasso') {
      setLassoPolygon([point]);
      setSelectedStrokeIds([]);
      isDrawingRef.current = true;
      return;
    }

    isDrawingRef.current = true;
    currentPointsRef.current = [point];
  };

  // POINTER MOVE
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;

    // Panning canvas
    if (isPanningRef.current) {
      setPanOffset({
        x: screenX - panStartRef.current.x,
        y: screenY - panStartRef.current.y,
      });
      return;
    }

    if (!isDrawingRef.current) return;

    const docCoords = screenToDoc(screenX, screenY);
    const point: NoteDrawingPoint = {
      x: docCoords.x,
      y: docCoords.y,
      pressure: e.pressure || 0.5,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
    };

    if (currentTool === 'lasso') {
      setLassoPolygon((prev) => [...prev, point]);
      return;
    }

    if (currentTool === 'eraser') {
      // Erase strokes intersecting coordinate
      const threshold = (strokeSize * 4) / zoom;
      const filtered = strokes.filter((stroke) => {
        return !stroke.points.some(
          (p) => Math.hypot(p.x - point.x, p.y - point.y) < threshold
        );
      });
      if (filtered.length !== strokes.length) {
        setStrokes(filtered);
        recordHistory(filtered, shapes);
      }
      return;
    }

    currentPointsRef.current.push(point);
    renderCanvas();
  };

  // POINTER UP
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (isPanningRef.current) {
      isPanningRef.current = false;
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    // Process Lasso Selection
    if (currentTool === 'lasso' && lassoPolygon.length > 2) {
      // Find bounding box of lasso polygon
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      lassoPolygon.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });

      // Select strokes whose center falls in lasso bounding box
      const selectedIds = strokes
        .filter((s) => {
          if (s.points.length === 0) return false;
          const avgX = s.points.reduce((acc, pt) => acc + pt.x, 0) / s.points.length;
          const avgY = s.points.reduce((acc, pt) => acc + pt.y, 0) / s.points.length;
          return avgX >= minX && avgX <= maxX && avgY >= minY && avgY <= maxY;
        })
        .map((s) => s.id);

      setSelectedStrokeIds(selectedIds);
      setLassoPolygon([]);
      return;
    }

    // Process Finished Stroke or Neat Shapes
    if (currentPointsRef.current.length > 1) {
      const points = currentPointsRef.current;

      // Check Neat Shapes Recognition
      if (neatShapesEnabled) {
        const detected = detectShapeFromPoints(points, currentColor, strokeSize);
        if (detected) {
          const nextShapes = [...shapes, detected];
          setShapes(nextShapes);
          recordHistory(strokes, nextShapes);
          currentPointsRef.current = [];
          return;
        }
      }

      // Add as regular stroke
      const newStroke: NoteDrawingStroke = {
        id: `stroke_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tool: currentTool,
        color: currentColor,
        size: strokeSize,
        opacity: strokeOpacity,
        points,
      };

      const nextStrokes = [...strokes, newStroke];
      setStrokes(nextStrokes);
      recordHistory(nextStrokes, shapes);
    }
    currentPointsRef.current = [];
  };

  // Undo / Redo
  const handleUndo = () => {
    if (historyIndex <= 0 || readOnly) return;
    const prev = history[historyIndex - 1];
    setHistoryIndex(historyIndex - 1);
    setStrokes(prev.strokes);
    setShapes(prev.shapes);
    onChange(prev.strokes, prev.shapes);
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1 || readOnly) return;
    const next = history[historyIndex + 1];
    setHistoryIndex(historyIndex + 1);
    setStrokes(next.strokes);
    setShapes(next.shapes);
    onChange(next.strokes, next.shapes);
  };

  const handleClearAll = () => {
    if (readOnly) return;
    if (confirm('Clear all drawings and shapes from this canvas?')) {
      setStrokes([]);
      setShapes([]);
      setSelectedStrokeIds([]);
      recordHistory([], []);
    }
  };

  // Delete Lasso Selected Strokes
  const handleDeleteSelected = () => {
    if (selectedStrokeIds.length === 0) return;
    const filteredStrokes = strokes.filter((s) => !selectedStrokeIds.includes(s.id));
    setStrokes(filteredStrokes);
    setSelectedStrokeIds([]);
    recordHistory(filteredStrokes, shapes);
  };

  // Zoom Controls
  const handleZoomIn = () => setZoom((z) => Math.min(3, parseFloat((z + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.5, parseFloat((z - 0.25).toFixed(2))));
  const handleResetZoom = () => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  };

  // Export to PNG Image
  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `drawing-${Date.now()}.png`;
    a.click();
  };

  // Trigger OCR Handwriting-to-Text Pipeline
  const handleRecognizeHandwriting = async () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) {
      alert('Draw or write notes on the canvas first before converting to text.');
      return;
    }

    setIsOcrProcessing(true);

    try {
      // Render to clean white background offscreen canvas for optimal OCR accuracy
      const offscreen = document.createElement('canvas');
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      const oCtx = offscreen.getContext('2d');
      if (!oCtx) return;

      oCtx.fillStyle = '#ffffff';
      oCtx.fillRect(0, 0, offscreen.width, offscreen.height);

      // Replay strokes in solid dark ink on white
      strokes.forEach((stroke) => {
        if (stroke.points.length < 2) return;
        oCtx.save();
        oCtx.strokeStyle = '#000000';
        oCtx.lineWidth = Math.max(2, stroke.size);
        oCtx.lineCap = 'round';
        oCtx.lineJoin = 'round';
        oCtx.beginPath();
        oCtx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          oCtx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        oCtx.stroke();
        oCtx.restore();
      });

      const dataUrl = offscreen.toDataURL('image/png');
      setOcrPreviewImage(dataUrl);

      const res = await fetch('/api/notes/recognize-handwriting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl }),
      });

      if (res.ok) {
        const data = await res.json();
        setOcrRecognizedText(data.text || '');
        setOcrConfidence(data.confidence || 0);
        setOcrModalOpen(true);
      } else {
        alert('OCR pipeline encountered an error. Please try again.');
      }
    } catch (err) {
      console.error('Handwriting OCR error:', err);
      alert('Network or server error during handwriting recognition.');
    } finally {
      setIsOcrProcessing(false);
    }
  };

  return (
    <div className="flex flex-col border border-slate-700/80 rounded-3xl bg-slate-900/90 overflow-hidden shadow-2xl">
      {/* 1. Canvas Top Toolbar */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-800/90 border-b border-slate-700/80 select-none text-xs">
          {/* Tool Set */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setCurrentTool('pen')}
              title="Pen (Stylus Pressure)"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'pen' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Pen className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Pen</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentTool('highlighter')}
              title="Highlighter"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'highlighter' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Highlighter className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Highlight</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentTool('pencil')}
              title="Pencil"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'pencil' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Pencil className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Pencil</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentTool('brush')}
              title="Brush"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'brush' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Paintbrush className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Brush</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentTool('eraser')}
              title="Eraser"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'eraser' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Eraser className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Eraser</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentTool('lasso')}
              title="Lasso Selection (Draw circle to select strokes)"
              className={clsx(
                'p-2 rounded-xl transition flex items-center gap-1.5',
                currentTool === 'lasso' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              )}
            >
              <Scissors className="w-4 h-4" />
              <span className="hidden sm:inline font-medium">Lasso</span>
            </button>

            {/* Stroke Thickness */}
            <div className="flex items-center gap-1.5 pl-2 ml-1 border-l border-slate-700">
              <span className="text-[10px] text-slate-400 font-mono">Width</span>
              <input
                type="range"
                min="1"
                max="24"
                value={strokeSize}
                onChange={(e) => setStrokeSize(parseInt(e.target.value, 10))}
                className="w-16 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>
          </div>

          {/* Color Palette & Custom Picker */}
          <div className="flex items-center gap-1.5">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCurrentColor(c);
                  if (currentTool === 'eraser') setCurrentTool('pen');
                }}
                className={clsx(
                  'w-5 h-5 rounded-full border transition flex items-center justify-center',
                  currentColor === c && currentTool !== 'eraser' ? 'border-white scale-110 shadow-lg' : 'border-transparent hover:scale-105'
                )}
                style={{ backgroundColor: c }}
              >
                {currentColor === c && currentTool !== 'eraser' && (
                  <Check className={clsx('w-3 h-3', c === '#f8fafc' ? 'text-slate-900' : 'text-white')} />
                )}
              </button>
            ))}

            {/* Neat Shapes toggle */}
            <div className="pl-2 ml-1 border-l border-slate-700">
              <button
                type="button"
                onClick={() => setNeatShapesEnabled(!neatShapesEnabled)}
                title="Neat Shapes: Auto-converts rough circles, rects and lines into clean vector shapes"
                className={clsx(
                  'px-2.5 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1 border transition',
                  neatShapesEnabled
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'text-slate-400 border-slate-700 hover:text-white'
                )}
              >
                <Shapes className="w-3.5 h-3.5" />
                <span>Neat Shapes</span>
              </button>
            </div>

            {/* OCR Recognition Button */}
            <button
              type="button"
              onClick={handleRecognizeHandwriting}
              disabled={isOcrProcessing || strokes.length === 0}
              className="px-2.5 py-1 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition active:scale-95"
            >
              <Sparkles className={clsx('w-3.5 h-3.5', isOcrProcessing && 'animate-spin')} />
              <span>{isOcrProcessing ? 'Reading OCR...' : 'To Text'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Secondary Utility Bar: Zoom, Guidelines, Lasso Delete, Export */}
      <div className="px-4 py-1.5 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-3">
          {/* Zoom controls */}
          <div className="flex items-center gap-1 bg-slate-800/80 px-2 py-0.5 rounded-lg border border-slate-700/60">
            <button onClick={handleZoomOut} title="Zoom Out" className="hover:text-white p-0.5">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-mono font-semibold text-slate-300 min-w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button onClick={handleZoomIn} title="Zoom In" className="hover:text-white p-0.5">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button onClick={handleResetZoom} title="Reset 100%" className="text-[10px] text-slate-500 hover:text-white ml-1">
              Reset
            </button>
          </div>

          {/* Grid Guideline Switcher */}
          <div className="flex items-center gap-1 text-[11px]">
            <Grid className="w-3.5 h-3.5 text-slate-500" />
            <span>Guide:</span>
            <select
              value={gridOverlay}
              onChange={(e) => setGridOverlay(e.target.value as any)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-0.5 text-slate-300 text-[11px] outline-none"
            >
              <option value="none">Blank</option>
              <option value="lined">Lined Paper</option>
              <option value="grid">Grid Mesh</option>
              <option value="dots">Dot Matrix</option>
            </select>
          </div>

          {/* Lasso selection actions */}
          {selectedStrokeIds.length > 0 && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-700 animate-in fade-in">
              <span className="text-[11px] font-semibold text-cyan-400">
                {selectedStrokeIds.length} stroke(s) selected
              </span>
              <button
                onClick={handleDeleteSelected}
                className="px-2 py-0.5 bg-rose-600/20 text-rose-300 hover:bg-rose-600/30 rounded border border-rose-500/30 text-[10px] font-medium"
              >
                Delete Selected
              </button>
            </div>
          )}
        </div>

        {/* Undo, Redo, Clear & Export */}
        <div className="flex items-center gap-2">
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyIndex <= 0}
                title="Undo (Ctrl+Z)"
                className="p-1 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyIndex >= history.length - 1}
                title="Redo (Ctrl+Y)"
                className="p-1 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                title="Clear all"
                className="p-1 text-slate-500 hover:text-rose-400 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportPng}
            title="Download drawing as PNG image"
            className="p-1 text-slate-400 hover:text-indigo-400 transition flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[10px] font-mono">Export PNG</span>
          </button>
        </div>
      </div>

      {/* 3. Interactive Touch-Action: None Canvas Area */}
      <div className="relative w-full h-[450px] sm:h-[550px] bg-slate-950 cursor-crosshair touch-none select-none overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block"
          style={{ touchAction: 'none' }}
        />

        {strokes.length === 0 && shapes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-slate-600 text-xs text-center space-y-1">
            <p className="font-medium text-slate-400">Stylus &amp; Touch Responsive Canvas</p>
            <p className="text-[11px] max-w-sm">
              Draw freely with pressure sensitivity. Use Neat Shapes to snap clean circles &amp; rectangles, or click &quot;To Text&quot; to OCR handwriting.
            </p>
          </div>
        )}
      </div>

      {/* OCR Handwriting Review Modal */}
      <NoteOcrModal
        isOpen={ocrModalOpen}
        onClose={() => setOcrModalOpen(false)}
        recognizedText={ocrRecognizedText}
        confidence={ocrConfidence}
        previewImage={ocrPreviewImage}
        onInsertText={(txt) => {
          if (onOcrInsertText) onOcrInsertText(txt);
        }}
        onReplaceStrokes={(txt) => {
          setStrokes([]);
          setShapes([]);
          recordHistory([], []);
          if (onOcrInsertText) onOcrInsertText(txt);
        }}
      />
    </div>
  );
};
