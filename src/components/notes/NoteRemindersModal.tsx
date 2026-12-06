'use client';

import React, { useState, useEffect } from 'react';
import { NoteReminderData } from '@/types/notes';
import { Bell, Clock, Calendar, Check, X, RotateCcw, History, AlertCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface NoteRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  noteTitle: string;
}

export const NoteRemindersModal: React.FC<NoteRemindersModalProps> = ({
  isOpen,
  onClose,
  noteId,
  noteTitle,
}) => {
  const [reminders, setReminders] = useState<NoteReminderData[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [dueAt, setDueAt] = useState('');
  const [timeZone, setTimeZone] = useState('UTC');
  const [recurrence, setRecurrence] = useState<'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'>('NONE');
  const [title, setTitle] = useState('');

  const loadReminders = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/notes/reminders?noteId=${noteId}`);
      if (res.ok) {
        const data = await res.json();
        setReminders(data.reminders || []);
      }
    } catch (err) {
      console.error('Failed to load note reminders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      // Default due time: 1 hour in the future
      const defaultTime = new Date(Date.now() + 60 * 60 * 1000);
      const isoLocal = new Date(defaultTime.getTime() - defaultTime.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setDueAt(isoLocal);
      setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
      setTitle(`Reminder: ${noteTitle}`);
      loadReminders();
    }
  }, [isOpen, noteId, noteTitle]);

  const handleCreateReminder = async () => {
    if (!dueAt) return;
    try {
      const res = await fetch('/api/notes/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          title,
          dueAt: new Date(dueAt).toISOString(),
          timeZone,
          recurrence,
        }),
      });

      if (res.ok) {
        loadReminders();
      }
    } catch (err) {
      console.error('Failed to create reminder:', err);
    }
  };

  const handleAction = async (id: string, action: 'COMPLETE' | 'SNOOZE' | 'DISMISS', snoozeMinutes?: number) => {
    try {
      const res = await fetch('/api/notes/reminders', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, snoozeMinutes }),
      });
      if (res.ok) {
        loadReminders();
      }
    } catch (err) {
      console.error('Failed to update reminder:', err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/notes/reminders?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadReminders();
      }
    } catch (err) {
      console.error('Failed to delete reminder:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Note Reminders</h3>
              <p className="text-xs text-slate-400 truncate max-w-sm">&quot;{noteTitle}&quot;</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Existing Reminders List */}
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {loading ? (
            <p className="text-xs text-slate-500 py-3 text-center">Loading reminders...</p>
          ) : reminders.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 italic text-center">No active reminders set for this note.</p>
          ) : (
            reminders.map((r) => (
              <div
                key={r.id}
                className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-2xl flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{r.title}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-mono ${
                          r.status === 'COMPLETED'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : r.status === 'TRIGGERED'
                            ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                            : r.status === 'SNOOZED'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-indigo-500/20 text-indigo-400'
                        }`}
                      >
                        {r.status}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>{new Date(r.dueAt).toLocaleString()} ({r.timeZone})</span>
                      {r.recurrence !== 'NONE' && (
                        <span className="text-indigo-400 font-mono">[{r.recurrence}]</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    {r.status !== 'COMPLETED' && (
                      <button
                        onClick={() => handleAction(r.id, 'COMPLETE')}
                        className="p-1 text-slate-400 hover:text-emerald-400 rounded hover:bg-emerald-500/10 transition"
                        title="Mark Complete"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleAction(r.id, 'SNOOZE', 60)}
                      className="p-1 text-slate-400 hover:text-amber-400 rounded hover:bg-amber-500/10 transition"
                      title="Snooze 1 hour"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-rose-500/10 transition"
                      title="Delete reminder"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Audit History Log */}
                {r.history && r.history.length > 0 && (
                  <div className="pt-2 border-t border-slate-700/40 text-[10px] text-slate-500 space-y-0.5">
                    <span className="font-semibold text-slate-400">History:</span>
                    {r.history.slice(-2).map((h, i) => (
                      <div key={i} className="flex items-center gap-1.5 font-mono">
                        <span className="text-slate-400">{h.action}</span>
                        <span>&bull;</span>
                        <span>{new Date(h.timestamp).toLocaleTimeString()}</span>
                        {h.details && <span className="text-slate-500 truncate">- {h.details}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Set New Reminder Form */}
        <div className="p-4 bg-slate-800/40 border border-slate-700/60 rounded-2xl space-y-3">
          <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            <span>Schedule New Reminder</span>
          </h4>

          <div>
            <label className="text-[11px] font-medium text-slate-300 block mb-1">Due Date &amp; Time</label>
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-medium text-slate-300 block mb-1">Time Zone</label>
              <input
                type="text"
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                placeholder="UTC or America/New_York"
                className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-300 block mb-1">Recurrence</label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as any)}
                className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
              >
                <option value="NONE">None (One-time)</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </select>
            </div>
          </div>

          <div className="pt-1 flex items-center justify-between">
            <span className="text-[10px] text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>In-app sovereign delivery</span>
            </span>
            <Button variant="primary" size="sm" onClick={handleCreateReminder} disabled={!dueAt}>
              + Set Reminder
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
