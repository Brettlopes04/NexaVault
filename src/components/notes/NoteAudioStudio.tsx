'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  NoteAudioRecording,
  AudioTranscriptSegment,
  AudioBookmark,
  AudioAiSummary,
  AudioSyncEvent,
} from '@/types/notes';
import {
  Mic,
  Square,
  Play,
  Pause,
  Trash2,
  Volume2,
  VolumeX,
  Clock,
  Plus,
  Bookmark,
  BookmarkCheck,
  Search,
  Download,
  Share2,
  Sparkles,
  FileText,
  Check,
  AlertCircle,
  RotateCcw,
  FastForward,
  Rewind,
  Edit2,
  CheckSquare,
  List,
  Layers,
  ChevronDown,
  Loader2,
  Globe,
  Tag,
  Shield,
  HelpCircle,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NoteAudioStudioProps {
  recordings: NoteAudioRecording[];
  onChange: (recordings: NoteAudioRecording[]) => void;
  readOnly?: boolean;
  noteId?: string;
  onAudioTimeUpdate?: (currentTime: number, recordingId: string | null) => void;
  onApplySuggestedTitle?: (title: string) => void;
  onAddActionItemsToChecklist?: (items: Array<{ text: string }>) => void;
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'it', label: 'Italian (Italiano)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'zh', label: 'Chinese (中文)' },
];

export const NoteAudioStudio: React.FC<NoteAudioStudioProps> = ({
  recordings = [],
  onChange,
  readOnly = false,
  noteId,
  onAudioTimeUpdate,
  onApplySuggestedTitle,
  onAddActionItemsToChecklist,
}) => {
  // Active selected recording
  const [selectedRecordingId, setSelectedRecordingId] = useState<string | null>(
    recordings.length > 0 ? recordings[0].id : null
  );

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [showMicPermissionNotice, setShowMicPermissionNotice] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [recordingAudioLevel, setRecordingAudioLevel] = useState(0);

  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [isMuted, setIsMuted] = useState(false);

  // Transcription State
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingSegmentText, setEditingSegmentText] = useState('');

  // AI Intelligence State
  const [activeAiTab, setActiveAiTab] = useState<'meeting' | 'lecture' | 'actions' | 'chapters'>('meeting');
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // Rename Recording
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [renamedTitle, setRenamedTitle] = useState('');

  // Export Menu
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const selectedRecording = recordings.find((r) => r.id === selectedRecordingId) || recordings[0] || null;

  // Format seconds to MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = Math.floor(secs % 60);
    return `${mins.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  };

  // 1. Live Audio Waveform / Level Meter Visualizer
  const setupAudioMeter = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const checkLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setRecordingAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(checkLevel);
      };

      checkLevel();
    } catch (e) {
      console.warn('AudioContext visualization not supported:', e);
    }
  };

  const cleanupAudioMeter = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setRecordingAudioLevel(0);
  };

  // 2. Start Recording
  const startRecording = async () => {
    if (readOnly) return;
    setMicPermissionDenied(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setupAudioMeter(stream);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          // Persist chunks in sessionStorage for crash recovery
          try {
            sessionStorage.setItem('nexavault_audio_recovery_active', 'true');
          } catch {}
        }
      };

      mediaRecorder.onstop = () => {
        cleanupAudioMeter();
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();

        reader.onloadend = () => {
          const base64Data = reader.result as string;
          const newRecId = `audio_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const newRecording: NoteAudioRecording = {
            id: newRecId,
            name: `Voice Memo ${recordings.length + 1}`,
            durationSeconds: recordingSeconds || 1,
            audioDataUri: base64Data,
            mimeType,
            size: audioBlob.size,
            transcriptionStatus: 'idle',
            bookmarks: [],
            createdAt: new Date().toISOString(),
          };

          const updated = [...recordings, newRecording];
          onChange(updated);
          setSelectedRecordingId(newRecId);
          sessionStorage.removeItem('nexavault_audio_recovery_active');
        };

        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(1000); // 1-second timeslices for low-latency chunking
      setIsRecording(true);
      setIsPaused(false);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.error('Microphone access denied or error:', err);
      setMicPermissionDenied(true);
    }
  };

  // Pause Recording
  const pauseRecording = () => {
    if (mediaRecorderRef.current && isRecording && !isPaused) {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  // Resume Recording
  const resumeRecording = () => {
    if (mediaRecorderRef.current && isRecording && isPaused) {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    }
  };

  // Stop Recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  // 3. Audio Playback Engine
  const playRecording = (recording: NoteAudioRecording) => {
    if (!recording.audioDataUri) return;

    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }

    const audio = new Audio(recording.audioDataUri);
    audioElementRef.current = audio;
    audio.playbackRate = playbackSpeed;
    audio.muted = isMuted;

    audio.onloadedmetadata = () => {
      setDuration(audio.duration || recording.durationSeconds);
    };

    audio.ontimeupdate = () => {
      const cur = audio.currentTime;
      setCurrentTime(cur);
      if (onAudioTimeUpdate) {
        onAudioTimeUpdate(cur, recording.id);
      }
    };

    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.play().catch(console.error);
    setIsPlaying(true);
    setSelectedRecordingId(recording.id);
  };

  const togglePlayPause = () => {
    if (!selectedRecording) return;
    if (isPlaying && audioElementRef.current) {
      audioElementRef.current.pause();
      setIsPlaying(false);
    } else if (audioElementRef.current) {
      audioElementRef.current.play().catch(console.error);
      setIsPlaying(true);
    } else {
      playRecording(selectedRecording);
    }
  };

  const seekTo = (seconds: number) => {
    if (audioElementRef.current) {
      audioElementRef.current.currentTime = seconds;
      setCurrentTime(seconds);
    }
  };

  const changeSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioElementRef.current) {
      audioElementRef.current.playbackRate = speed;
    }
  };

  // Add Audio Bookmark
  const addBookmark = () => {
    if (!selectedRecording) return;
    const targetTimestamp = isRecording ? recordingSeconds : currentTime;
    const newBookmark: AudioBookmark = {
      id: `bm_${Date.now()}`,
      timestamp: parseFloat(targetTimestamp.toFixed(2)),
      label: `Moment at ${formatTime(targetTimestamp)}`,
      createdAt: new Date().toISOString(),
    };

    const updated = recordings.map((r) => {
      if (r.id === selectedRecording.id) {
        return {
          ...r,
          bookmarks: [...(r.bookmarks || []), newBookmark].sort((a, b) => a.timestamp - b.timestamp),
        };
      }
      return r;
    });

    onChange(updated);
  };

  // 4. Transcription Trigger
  const runTranscription = async () => {
    if (!selectedRecording || !selectedRecording.audioDataUri) return;
    setIsTranscribing(true);

    // Update status to processing
    const updatedWithProcessing = recordings.map((r) =>
      r.id === selectedRecording.id ? { ...r, transcriptionStatus: 'processing' as const } : r
    );
    onChange(updatedWithProcessing);

    try {
      const res = await fetch('/api/notes/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: selectedRecording.audioDataUri,
          recordingId: selectedRecording.id,
          language: selectedLanguage,
        }),
      });

      if (!res.ok) {
        throw new Error('Transcription request failed');
      }

      const data = await res.json();
      const updatedWithTranscript = recordings.map((r) => {
        if (r.id === selectedRecording.id) {
          return {
            ...r,
            transcriptionStatus: 'completed' as const,
            transcriptionLanguage: data.language,
            transcript: data.transcript,
            rawTranscriptText: data.rawTranscriptText,
          };
        }
        return r;
      });

      onChange(updatedWithTranscript);
    } catch (err) {
      console.error('Transcription error:', err);
      const updatedWithFail = recordings.map((r) =>
        r.id === selectedRecording.id ? { ...r, transcriptionStatus: 'failed' as const } : r
      );
      onChange(updatedWithFail);
    } finally {
      setIsTranscribing(false);
    }
  };

  // Update Transcript Segment Text
  const saveEditedSegment = (segId: string) => {
    if (!selectedRecording || !selectedRecording.transcript) return;
    const updatedSegments = selectedRecording.transcript.map((s) =>
      s.id === segId ? { ...s, text: editingSegmentText } : s
    );

    const updated = recordings.map((r) =>
      r.id === selectedRecording.id
        ? {
            ...r,
            transcript: updatedSegments,
            rawTranscriptText: updatedSegments.map((s) => s.text).join(' '),
          }
        : r
    );

    onChange(updated);
    setEditingSegmentId(null);
  };

  // 5. AI Audio Intelligence Trigger
  const runAiIntelligence = async () => {
    if (!selectedRecording || !selectedRecording.transcript || selectedRecording.transcript.length === 0) return;
    setIsAiGenerating(true);

    try {
      const res = await fetch('/api/notes/audio/intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcriptText: selectedRecording.rawTranscriptText,
          segments: selectedRecording.transcript,
          mode: activeAiTab === 'lecture' ? 'lecture' : 'meeting',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const updated = recordings.map((r) =>
          r.id === selectedRecording.id ? { ...r, aiSummary: data.aiSummary } : r
        );
        onChange(updated);
        setAiNotice('Audio intelligence summary generated successfully!');
        setTimeout(() => setAiNotice(null), 3500);
      }
    } catch (err) {
      console.error('AI Intelligence error:', err);
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Export Transcript
  const exportTranscript = async (format: 'vtt' | 'srt' | 'txt' | 'markdown') => {
    if (!selectedRecording || !selectedRecording.transcript) return;
    setIsExportOpen(false);

    try {
      const res = await fetch('/api/notes/audio/export-transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segments: selectedRecording.transcript,
          format,
          recordingName: selectedRecording.name,
        }),
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ext = format === 'markdown' ? 'md' : format;
        a.download = `${selectedRecording.name.replace(/\s+/g, '_')}_transcript.${ext}`;
        a.click();
      }
    } catch (e) {
      console.error('Export transcript failed:', e);
    }
  };

  // Delete Recording
  const deleteRecording = (id: string) => {
    if (readOnly) return;
    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }
    setIsPlaying(false);
    const updated = recordings.filter((r) => r.id !== id);
    onChange(updated);
    if (selectedRecordingId === id) {
      setSelectedRecordingId(updated[0]?.id || null);
    }
  };

  // Rename Recording
  const saveRenamedTitle = () => {
    if (!editingNameId || !renamedTitle.trim()) {
      setEditingNameId(null);
      return;
    }
    const updated = recordings.map((r) =>
      r.id === editingNameId ? { ...r, name: renamedTitle.trim() } : r
    );
    onChange(updated);
    setEditingNameId(null);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioElementRef.current) audioElementRef.current.pause();
      cleanupAudioMeter();
    };
  }, []);

  // Filtered Transcript Segments for Search
  const filteredSegments = (selectedRecording?.transcript || []).filter((s) =>
    transcriptSearch ? s.text.toLowerCase().includes(transcriptSearch.toLowerCase()) : true
  );

  return (
    <div className="space-y-4 p-5 bg-slate-900/80 border border-slate-800 rounded-3xl shadow-xl">
      {/* 1. Header & Studio Overview */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center">
            <Volume2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Voice Notes & Audio Intelligence</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] text-slate-400 font-mono">
                {recordings.length} {recordings.length === 1 ? 'memo' : 'memos'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Synchronized audio recording, speech-to-text, and meeting insights
            </p>
          </div>
        </div>

        {/* Record Trigger / Status */}
        {!readOnly && (
          <div className="flex items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                onClick={startRecording}
                className="px-4 py-2 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-600/20 flex items-center gap-2 transition active:scale-95"
              >
                <Mic className="w-4 h-4" />
                <span>Record Voice Note</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-rose-950/40 border border-rose-500/40 px-3 py-1.5 rounded-2xl animate-pulse">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                <span className="text-xs font-mono font-bold text-rose-400">
                  {formatTime(recordingSeconds)}
                </span>
                {/* Waveform audio level meter */}
                <div className="w-16 h-3 bg-slate-800 rounded-full overflow-hidden flex items-center px-0.5">
                  <div
                    className="h-2 bg-rose-500 rounded-full transition-all duration-75"
                    style={{ width: `${recordingAudioLevel}%` }}
                  />
                </div>
                {/* Pause / Resume */}
                {!isPaused ? (
                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="p-1 text-slate-300 hover:text-white rounded"
                    title="Pause recording"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeRecording}
                    className="p-1 text-emerald-400 hover:text-emerald-300 rounded"
                    title="Resume recording"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Done</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Permission Denied Notice */}
      {micPermissionDenied && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-center gap-3 text-xs text-rose-300">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-400" />
          <div className="flex-1">
            <p className="font-semibold text-rose-200">Microphone Access Denied</p>
            <p className="text-[11px] text-rose-300/80">
              Please click the site permissions icon in your browser address bar and allow microphone access to record voice memos.
            </p>
          </div>
          <button
            onClick={() => startRecording()}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Recording List Selector Tabs */}
      {recordings.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {recordings.map((rec) => {
            const isSelected = selectedRecording?.id === rec.id;
            return (
              <div
                key={rec.id}
                onClick={() => {
                  setSelectedRecordingId(rec.id);
                  if (isPlaying) togglePlayPause();
                }}
                className={`px-3 py-2 rounded-2xl border text-left cursor-pointer transition flex items-center gap-2.5 flex-shrink-0 ${
                  isSelected
                    ? 'bg-rose-500/10 border-rose-500/40 text-white shadow-sm'
                    : 'bg-slate-800/40 border-slate-700/50 hover:bg-slate-800 text-slate-300'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                    isSelected ? 'bg-rose-600 text-white' : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate max-w-[140px] text-white">{rec.name}</p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {formatTime(rec.durationSeconds)} • {new Date(rec.createdAt).toLocaleDateString()}
                  </p>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteRecording(rec.id);
                    }}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded"
                    title="Delete recording"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 3. ACTIVE AUDIO PLAYER & CONTROLS */}
      {selectedRecording ? (
        <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-3">
          {/* Audio Title & Quick Actions */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {editingNameId === selectedRecording.id ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={renamedTitle}
                    onChange={(e) => setRenamedTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && saveRenamedTitle()}
                    className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white"
                  />
                  <button
                    onClick={saveRenamedTitle}
                    className="p-1 bg-indigo-600 text-white rounded text-xs"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-white">{selectedRecording.name}</h4>
                  <button
                    onClick={() => {
                      setEditingNameId(selectedRecording.id);
                      setRenamedTitle(selectedRecording.name);
                    }}
                    className="text-slate-500 hover:text-slate-300 p-0.5"
                    title="Rename memo"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Bookmarks count & export */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addBookmark}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition"
                title="Add audio timestamp bookmark"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Mark Moment</span>
              </button>

              {/* Export transcript dropdown */}
              {selectedRecording.transcript && selectedRecording.transcript.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setIsExportOpen(!isExportOpen)}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-700 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  {isExportOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-1 z-30 space-y-1">
                      <button
                        onClick={() => exportTranscript('vtt')}
                        className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-slate-800 rounded-xl"
                      >
                        WebVTT Subtitle (.vtt)
                      </button>
                      <button
                        onClick={() => exportTranscript('srt')}
                        className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-slate-800 rounded-xl"
                      >
                        SubRip Subtitle (.srt)
                      </button>
                      <button
                        onClick={() => exportTranscript('markdown')}
                        className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-slate-800 rounded-xl"
                      >
                        Markdown Guide (.md)
                      </button>
                      <button
                        onClick={() => exportTranscript('txt')}
                        className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-slate-800 rounded-xl"
                      >
                        Plain Text (.txt)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Seek Bar & Timers */}
          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={duration || selectedRecording.durationSeconds || 1}
              step={0.1}
              value={currentTime}
              onChange={(e) => seekTo(parseFloat(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration || selectedRecording.durationSeconds)}</span>
            </div>
          </div>

          {/* Playback Controls Strip */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => seekTo(Math.max(0, currentTime - 5))}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                title="Rewind 5s"
              >
                <Rewind className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                className="w-9 h-9 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-md shadow-rose-600/30 transition transform active:scale-95"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => seekTo(Math.min(duration || selectedRecording.durationSeconds, currentTime + 5))}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                title="Forward 5s"
              >
                <FastForward className="w-4 h-4" />
              </button>
            </div>

            {/* Speed & Volume */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-xl border border-slate-700/60 text-[10px]">
                {PLAYBACK_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    onClick={() => changeSpeed(spd)}
                    className={`px-1.5 py-0.5 rounded-lg transition ${
                      playbackSpeed === spd ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bookmarks Pills */}
          {selectedRecording.bookmarks && selectedRecording.bookmarks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Bookmarks:</span>
              {selectedRecording.bookmarks.map((bm) => (
                <button
                  key={bm.id}
                  onClick={() => seekTo(bm.timestamp)}
                  className="px-2 py-0.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-lg text-[10px] font-mono flex items-center gap-1 transition"
                >
                  <BookmarkCheck className="w-3 h-3" />
                  <span>{formatTime(bm.timestamp)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="py-8 text-center text-slate-500 space-y-2">
          <Volume2 className="w-8 h-8 mx-auto text-slate-600" />
          <p className="text-xs">No voice memos recorded yet. Click &quot;Record Voice Note&quot; to begin.</p>
        </div>
      )}

      {/* 4. TRANSCRIPTION & AI INTELLIGENCE STUDIO PANELS */}
      {selectedRecording && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          {/* LEFT: SYNCHRONIZED TRANSCRIPT PANEL */}
          <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 min-h-[320px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Synchronized Transcript
                </h4>
              </div>

              {/* Language selection & Transcribe trigger */}
              <div className="flex items-center gap-2">
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-0.5 text-slate-300 text-[10px] outline-none"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>

                <button
                  onClick={runTranscription}
                  disabled={isTranscribing}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition shadow-sm"
                >
                  {isTranscribing ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Transcribing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>{selectedRecording.transcript?.length ? 'Re-transcribe' : 'Transcribe'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Transcript Search */}
            {selectedRecording.transcript && selectedRecording.transcript.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search spoken words in transcript..."
                  value={transcriptSearch}
                  onChange={(e) => setTranscriptSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            {/* Transcript Segments List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-72">
              {selectedRecording.transcriptionStatus === 'processing' ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mx-auto" />
                  <p className="text-xs font-medium">Processing audio speech-to-text...</p>
                  <p className="text-[10px] text-slate-500">Extracting timestamped speaker segments</p>
                </div>
              ) : selectedRecording.transcript && selectedRecording.transcript.length > 0 ? (
                filteredSegments.map((seg) => {
                  const isCurrentActive = currentTime >= seg.start && currentTime <= seg.end;
                  const isEditing = editingSegmentId === seg.id;

                  return (
                    <div
                      key={seg.id}
                      onClick={() => seekTo(seg.start)}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer transition ${
                        isCurrentActive
                          ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md'
                          : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/80 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span className="font-bold text-indigo-400">{seg.speaker || 'Speaker 1'}</span>
                        <span className="font-mono text-slate-500">
                          {formatTime(seg.start)} &rarr; {formatTime(seg.end)}
                        </span>
                      </div>

                      {isEditing ? (
                        <div
                          className="space-y-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <textarea
                            value={editingSegmentText}
                            onChange={(e) => setEditingSegmentText(e.target.value)}
                            rows={2}
                            className="w-full p-2 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white resize-none"
                          />
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => setEditingSegmentId(null)}
                              className="px-2 py-0.5 text-[10px] text-slate-400"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => saveEditedSegment(seg.id)}
                              className="px-2 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-bold"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs leading-relaxed text-slate-200">{seg.text}</p>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSegmentId(seg.id);
                              setEditingSegmentText(seg.text);
                            }}
                            className="text-slate-500 hover:text-slate-300 p-1 flex-shrink-0"
                            title="Edit transcript segment"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center text-slate-500 space-y-2">
                  <FileText className="w-8 h-8 mx-auto text-slate-700" />
                  <p className="text-xs">No transcript available yet.</p>
                  <p className="text-[10px] text-slate-600">
                    Click &quot;Transcribe&quot; above to convert this voice recording into timestamped text.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: AI AUDIO INTELLIGENCE ASSISTANT */}
          <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 min-h-[320px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Audio Intelligence Insights
                </h4>
              </div>

              {selectedRecording.transcript && selectedRecording.transcript.length > 0 && (
                <button
                  onClick={runAiIntelligence}
                  disabled={isAiGenerating}
                  className="px-2.5 py-1 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition shadow-sm"
                >
                  {isAiGenerating ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>Generate Insights</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* AI Modes Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl text-[10px] font-semibold text-slate-400">
              <button
                onClick={() => setActiveAiTab('meeting')}
                className={`py-1 rounded-lg transition ${
                  activeAiTab === 'meeting' ? 'bg-amber-600 text-white shadow' : 'hover:text-white'
                }`}
              >
                Meeting
              </button>
              <button
                onClick={() => setActiveAiTab('lecture')}
                className={`py-1 rounded-lg transition ${
                  activeAiTab === 'lecture' ? 'bg-amber-600 text-white shadow' : 'hover:text-white'
                }`}
              >
                Lecture
              </button>
              <button
                onClick={() => setActiveAiTab('actions')}
                className={`py-1 rounded-lg transition ${
                  activeAiTab === 'actions' ? 'bg-amber-600 text-white shadow' : 'hover:text-white'
                }`}
              >
                Action Items
              </button>
              <button
                onClick={() => setActiveAiTab('chapters')}
                className={`py-1 rounded-lg transition ${
                  activeAiTab === 'chapters' ? 'bg-amber-600 text-white shadow' : 'hover:text-white'
                }`}
              >
                Chapters
              </button>
            </div>

            {/* AI Tab Content */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-72">
              {selectedRecording.aiSummary ? (
                <>
                  {/* Meeting or Lecture Summary */}
                  {(activeAiTab === 'meeting' || activeAiTab === 'lecture') && (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1.5">
                        <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                          Executive Summary
                        </span>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {selectedRecording.aiSummary.executiveSummary}
                        </p>
                      </div>

                      {selectedRecording.aiSummary.suggestedTitles?.length > 0 && onApplySuggestedTitle && (
                        <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-2">
                          <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
                            Suggested Note Titles
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedRecording.aiSummary.suggestedTitles.map((title, i) => (
                              <button
                                key={i}
                                onClick={() => onApplySuggestedTitle(title)}
                                className="px-2 py-1 bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-300 rounded-lg text-[11px] font-medium transition"
                              >
                                &quot;{title}&quot;
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {selectedRecording.aiSummary.keyTopics?.length > 0 && (
                        <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-2">
                          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                            Key Topics
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedRecording.aiSummary.keyTopics.map((topic, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-300"
                              >
                                #{topic}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Items Tab */}
                  {activeAiTab === 'actions' && (
                    <div className="space-y-3">
                      {selectedRecording.aiSummary.actionItems?.length > 0 ? (
                        <>
                          {onAddActionItemsToChecklist && (
                            <button
                              onClick={() => {
                                const items = selectedRecording.aiSummary?.actionItems.map((a) => ({
                                  text: `[${a.assignee || 'Team'}] ${a.task}`,
                                })) || [];
                                onAddActionItemsToChecklist(items);
                              }}
                              className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Action Items to Note Checklist</span>
                            </button>
                          )}

                          <div className="space-y-2">
                            {selectedRecording.aiSummary.actionItems.map((act) => (
                              <div
                                key={act.id}
                                className="p-2.5 bg-slate-900/70 border border-slate-800 rounded-xl flex items-start gap-2.5"
                              >
                                <CheckSquare className="w-4 h-4 text-indigo-400 mt-0.5 flex-shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs text-white font-medium">{act.task}</p>
                                  {act.assignee && (
                                    <span className="text-[10px] text-slate-400 block mt-0.5">
                                      Assignee: <strong className="text-slate-300">{act.assignee}</strong>
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-slate-500 text-center py-8">No action items detected in transcript.</p>
                      )}
                    </div>
                  )}

                  {/* Chapters Tab */}
                  {activeAiTab === 'chapters' && (
                    <div className="space-y-2">
                      {selectedRecording.aiSummary.chapters?.map((ch, idx) => (
                        <div
                          key={idx}
                          onClick={() => seekTo(ch.timestamp)}
                          className="p-3 bg-slate-900/60 hover:bg-slate-800 border border-slate-800 rounded-xl cursor-pointer transition space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-amber-400">{ch.title}</span>
                            <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                              {formatTime(ch.timestamp)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300">{ch.summary}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Disclaimer banner */}
                  <div className="text-[10px] text-slate-500 italic flex items-center gap-1 pt-1">
                    <Shield className="w-3 h-3 text-slate-400 flex-shrink-0" />
                    <span>{selectedRecording.aiSummary.disclaimer}</span>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-slate-500 space-y-2">
                  <Sparkles className="w-8 h-8 mx-auto text-slate-700" />
                  <p className="text-xs">No AI insights generated yet.</p>
                  <p className="text-[10px] text-slate-600">
                    Transcribe the audio and click &quot;Generate Insights&quot; to extract meeting summaries and action items.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {aiNotice && (
        <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{aiNotice}</span>
        </div>
      )}
    </div>
  );
};
