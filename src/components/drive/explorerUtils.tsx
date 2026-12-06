import React from 'react';
import {
  Folder,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  Code,
  FileSpreadsheet,
  FileCode,
  File,
  Presentation,
} from 'lucide-react';

export function formatFileSize(bytes: number): string {
  const val = Math.max(0, Number(bytes) || 0);
  if (val === 0) return '0 KB';
  if (val < 1024) return `${val} B`;
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(val) / Math.log(k)));
  return `${parseFloat((val / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatExplorerDate(dateInput?: string | Date | null): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getHumanFileType(file: { extension?: string; mimeType?: string; name?: string }): string {
  const ext = (file.extension || file.name?.split('.').pop() || '').toLowerCase();
  const mime = (file.mimeType || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') return 'PDF Document';
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext) || mime.includes('wordprocessingml')) return 'Word Document';
  if (['xls', 'xlsx', 'ods'].includes(ext) || mime.includes('spreadsheetml')) return 'Excel Spreadsheet';
  if (ext === 'csv') return 'CSV File';
  if (['ppt', 'pptx', 'odp'].includes(ext) || mime.includes('presentationml')) return 'PowerPoint Presentation';
  if (ext === 'txt') return 'Text Document';
  if (ext === 'md') return 'Markdown Document';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'heic'].includes(ext)) {
    return ext ? `${ext.toUpperCase()} Image` : 'Image File';
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return ext ? `${ext.toUpperCase()} Video` : 'Video File';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'aac', 'ogg'].includes(ext)) {
    return ext ? `${ext.toUpperCase()} Audio` : 'Audio File';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return `${ext.toUpperCase()} Archive`;
  if (['json', 'xml', 'yaml', 'yml'].includes(ext)) return `${ext.toUpperCase()} Data File`;
  if (['js', 'ts', 'tsx', 'jsx', 'py', 'sql', 'html', 'css', 'log'].includes(ext)) {
    return `${ext.toUpperCase()} Source File`;
  }
  return ext ? `${ext.toUpperCase()} File` : 'File';
}

export function getExplorerIcon(
  item: { type?: 'file' | 'folder'; mimeType?: string; extension?: string; name?: string },
  sizeClass = 'w-4 h-4'
): React.ReactNode {
  if (item.type === 'folder') {
    return <Folder className={`${sizeClass} text-amber-500 fill-amber-400/25`} />;
  }

  const ext = (item.extension || item.name?.split('.').pop() || '').toLowerCase();
  const mime = (item.mimeType || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    return <FileText className={`${sizeClass} text-rose-500`} />;
  }
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext) || mime.includes('wordprocessingml')) {
    return <FileText className={`${sizeClass} text-blue-500`} />;
  }
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext) || mime.includes('spreadsheetml')) {
    return <FileSpreadsheet className={`${sizeClass} text-emerald-500`} />;
  }
  if (['ppt', 'pptx', 'odp'].includes(ext) || mime.includes('presentationml')) {
    return <Presentation className={`${sizeClass} text-orange-500`} />;
  }
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'heic'].includes(ext)) {
    return <ImageIcon className={`${sizeClass} text-sky-500`} />;
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return <Film className={`${sizeClass} text-violet-500`} />;
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'aac', 'ogg'].includes(ext)) {
    return <Music className={`${sizeClass} text-pink-500`} />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <Archive className={`${sizeClass} text-amber-600`} />;
  }
  if (['json', 'xml', 'yaml', 'yml', 'html', 'css', 'js', 'ts', 'tsx', 'py', 'sql'].includes(ext)) {
    return <FileCode className={`${sizeClass} text-indigo-500`} />;
  }
  if (['txt', 'md', 'log'].includes(ext) || mime.startsWith('text/')) {
    return <Code className={`${sizeClass} text-slate-500`} />;
  }

  return <File className={`${sizeClass} text-slate-400`} />;
}

export type DateGroupLabel =
  | 'Today'
  | 'Yesterday'
  | 'Earlier this week'
  | 'Last week'
  | 'Earlier this month'
  | 'Last month'
  | 'Earlier this year'
  | 'A long time ago';

export const DATE_GROUP_ORDER: DateGroupLabel[] = [
  'Today',
  'Yesterday',
  'Earlier this week',
  'Last week',
  'Earlier this month',
  'Last month',
  'Earlier this year',
  'A long time ago',
];

export function getDateGroupLabel(dateInput?: string | Date | null): DateGroupLabel {
  if (!dateInput) return 'A long time ago';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'A long time ago';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfToday.getDate() - 1);

  const dayOfWeek = now.getDay(); // 0 = Sun
  const startOfThisWeek = new Date(startOfToday);
  startOfThisWeek.setDate(startOfToday.getDate() - dayOfWeek);

  const startOfLastWeek = new Date(startOfThisWeek);
  startOfLastWeek.setDate(startOfThisWeek.getDate() - 7);

  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const startOfThisYear = new Date(now.getFullYear(), 0, 1);

  if (date >= startOfToday) return 'Today';
  if (date >= startOfYesterday) return 'Yesterday';
  if (date >= startOfThisWeek) return 'Earlier this week';
  if (date >= startOfLastWeek) return 'Last week';
  if (date >= startOfThisMonth) return 'Earlier this month';
  if (date >= startOfLastMonth) return 'Last month';
  if (date >= startOfThisYear) return 'Earlier this year';
  return 'A long time ago';
}
