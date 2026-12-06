'use client';

import React, { useState, useRef, useEffect } from 'react';
import { NoteAudioRecording } from '@/types/notes';
import {
  Mic,
  Square,
  Play,
  Pause,
  Trash2,
  Volume2,
  Clock,
  Plus,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NoteAudioRecorderProps {
  recordings: NoteAudioRecording[];
  onChange: (recordings: NoteAudioRecording[]) => void;
  readOnly?: boolean;
}

export const NoteAudioRecorder: React.FC<NoteAudioRecorderProps> = ({
  recordings = [],
  onChange,
  readOnly = false,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [activePlayingId, setActivePlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  // Format seconds to MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = Math.floor(secs % 60);
    return `${mins.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  };

  const startRecording = async () => {
    if (readOnly) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Data = reader.result as string;
          const newRecording: NoteAudioRecording = {
            id: `audio_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            name: `Voice Memo ${recordings.length + 1}`,
            durationSeconds: recordingSeconds || 1,
            audioDataUri: base64Data,
            createdAt: new Date().toISOString(),
          };
          const updated = [...recordings, newRecording];
          onChange(updated);
        };
        reader.readAsDataURL(audioBlob);

        // Stop all media tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Failed to access microphone:', err);
      alert('Microphone access is required to record audio notes. Please allow permission.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handlePlay = (recording: NoteAudioRecording) => {
    if (!recording.audioDataUri) return;

    if (activePlayingId === recording.id) {
      // Pause
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
      setActivePlayingId(null);
    } else {
      // Play new
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
      const audio = new Audio(recording.audioDataUri);
      audioElementRef.current = audio;
      audio.onended = () => setActivePlayingId(null);
      audio.play().catch(console.error);
      setActivePlayingId(recording.id);
    }
  };

  const handleDelete = (id: string) => {
    if (readOnly) return;
    if (activePlayingId === id && audioElementRef.current) {
      audioElementRef.current.pause();
      setActivePlayingId(null);
    }
    const updated = recordings.filter((r) => r.id !== id);
    onChange(updated);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioElementRef.current) audioElementRef.current.pause();
    };
  }, []);

  return (
    <div className="space-y-3 p-4 bg-slate-900/60 border border-slate-800 rounded-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-rose-400" />
          <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
            Voice Memos &amp; Audio ({recordings.length})
          </h4>
        </div>

        {/* Record Trigger */}
        {!readOnly && (
          <div>
            {!isRecording ? (
              <button
                type="button"
                onClick={startRecording}
                className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-medium flex items-center gap-1.5 transition active:scale-95 shadow-sm"
              >
                <Mic className="w-3.5 h-3.5 animate-pulse" />
                <span>Record Audio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="px-3 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition animate-pulse shadow-lg shadow-rose-600/40"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop ({formatTime(recordingSeconds)})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Recording Waveform Banner while Recording */}
      {isRecording && (
        <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-center justify-between text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <span className="font-mono">Recording in progress...</span>
          </div>
          <span className="font-mono font-bold">{formatTime(recordingSeconds)}</span>
        </div>
      )}

      {/* Existing Audio Recordings List */}
      {recordings.length > 0 ? (
        <div className="space-y-2">
          {recordings.map((rec) => {
            const isPlaying = activePlayingId === rec.id;
            return (
              <div
                key={rec.id}
                className="flex items-center justify-between p-2.5 bg-slate-800/50 hover:bg-slate-800 border border-slate-700/60 rounded-xl transition"
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handlePlay(rec)}
                    className={clsx(
                      'w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0 shadow-sm',
                      isPlaying
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                    )}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <div className="overflow-hidden">
                    <p className="text-xs font-medium text-slate-200 truncate">{rec.name}</p>
                    <p className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{formatTime(rec.durationSeconds)}</span>
                    </p>
                  </div>
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleDelete(rec.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-700/60 transition"
                    title="Delete recording"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !isRecording && (
          <p className="text-xs text-slate-500 italic py-1">No audio recordings attached to this note.</p>
        )
      )}
    </div>
  );
};
