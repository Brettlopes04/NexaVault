export type NoteContentType =
  | 'RICH_TEXT'
  | 'PLAIN_TEXT'
  | 'HANDWRITING'
  | 'DRAWING'
  | 'AUDIO'
  | 'PDF_ANNOTATION'
  | 'MIXED';

export type NoteColor =
  | 'default'
  | 'amber'
  | 'emerald'
  | 'blue'
  | 'purple'
  | 'rose'
  | 'slate';

export type NoteTemplateId =
  | 'blank'
  | 'lined'
  | 'grid'
  | 'meeting'
  | 'checklist'
  | 'cornell'
  | 'sketch'
  | 'meeting_minutes'
  | 'daily_journal'
  | 'weekly_planning'
  | 'project_planning'
  | 'lecture_notes'
  | 'study_notes'
  | 'research_notes'
  | 'shopping_lists'
  | 'travel_planning'
  | 'personal_reflections'
  | 'work_logs'
  | 'checklists'
  | 'blank_lined'
  | 'grid_paper'
  | 'dotted_paper';

export interface NotePageStyle {
  paperBackground?: 'plain' | 'lined' | 'grid' | 'dotted';
  paperColor?: string; // hex or CSS color
  margins?: 'compact' | 'normal' | 'wide';
  fontSize?: 'sm' | 'base' | 'lg' | 'xl';
  lineSpacing?: 'normal' | 'relaxed' | 'loose';
  coverColor?: string;
  coverImage?: string;
  thumbnailMode?: 'preview' | 'snippet' | 'minimal';
}

export interface NoteDrawingPoint {
  x: number;
  y: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
}

export type DrawingToolType =
  | 'pen'
  | 'highlighter'
  | 'pencil'
  | 'brush'
  | 'eraser'
  | 'lasso'
  | 'shape';

export interface NoteDrawingStroke {
  id: string;
  tool: DrawingToolType;
  color: string;
  size: number;
  opacity?: number;
  points: NoteDrawingPoint[];
  isStraight?: boolean;
}

export type ShapeType = 'line' | 'arrow' | 'rectangle' | 'circle' | 'triangle';

export interface NoteVectorShape {
  id: string;
  type: ShapeType;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  color: string;
  strokeWidth: number;
  fill?: string;
  opacity?: number;
}

export interface NoteCanvasImage {
  id: string;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface AudioTranscriptSegment {
  id: string;
  start: number; // in seconds
  end: number;   // in seconds
  text: string;
  speaker?: string;
  confidence?: number;
}

export interface AudioBookmark {
  id: string;
  timestamp: number; // in seconds
  label: string;
  createdAt: string;
}

export interface AudioAiSummary {
  executiveSummary: string;
  summaryType: 'meeting' | 'lecture' | 'general';
  actionItems: Array<{ id: string; task: string; assignee?: string; completed?: boolean }>;
  keyTopics: string[];
  followUpQuestions: string[];
  chapters: Array<{ timestamp: number; title: string; summary: string }>;
  suggestedTitles: string[];
  disclaimer?: string;
  generatedAt: string;
}

export interface AudioSyncEvent {
  id: string;
  recordingId: string;
  timestamp: number; // in seconds
  targetType: 'text_paragraph' | 'checklist_item' | 'drawing_stroke';
  targetId: string;
  label?: string;
}

export interface NoteAudioRecording {
  id: string;
  name: string;
  durationSeconds: number;
  audioDataUri?: string;
  fileId?: string;
  fileUrl?: string;
  mimeType?: string;
  size?: number;
  transcriptionStatus?: 'idle' | 'processing' | 'completed' | 'failed';
  transcriptionLanguage?: string;
  transcript?: AudioTranscriptSegment[];
  rawTranscriptText?: string;
  bookmarks?: AudioBookmark[];
  aiSummary?: AudioAiSummary;
  createdAt: string;
}

export interface NotePdfComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface NotePdfAnnotation {
  id: string;
  pageIndex: number;
  type: 'highlight' | 'text' | 'drawing' | 'comment' | 'underline' | 'strikethrough' | 'shape';
  shapeType?: 'rectangle' | 'circle' | 'arrow' | 'line';
  rect?: { x: number; y: number; width: number; height: number };
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
  points?: Array<{ x: number; y: number; pressure?: number }>;
  text?: string;
  color?: string;
  fillColor?: string;
  strokeWidth?: number;
  opacity?: number;
  fontSize?: number;
  author?: string;
  createdAt?: string;
  comments?: NotePdfComment[];
  resolved?: boolean;
}

export interface NoteFlashcard {
  id: string;
  pageIndex: number;
  question: string;
  answer: string;
  selectedText?: string;
  createdAt: string;
}

export interface NoteAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  url: string;
}

export interface NoteChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  indent?: number; // 0, 1, 2
  order?: number;
}

export interface UniversalNoteSchema {
  schemaVersion: 1 | 2 | 3;
  bodyHtml: string;
  plainText: string;
  templateId?: NoteTemplateId;
  themeColor?: NoteColor;
  style?: NotePageStyle;
  drawings: NoteDrawingStroke[];
  shapes?: NoteVectorShape[];
  canvasImages?: NoteCanvasImage[];
  audioRecordings: NoteAudioRecording[];
  pdfDocument?: {
    fileId?: string;
    fileName?: string;
    fileUrl?: string;
    totalPages?: number;
    rotation?: number;
    currentPage?: number;
    bookmarks?: number[];
    pageNotes?: Record<number, string>;
    flashcards?: NoteFlashcard[];
    annotations?: NotePdfAnnotation[];
  };
  attachments: NoteAttachment[];
  checklists: NoteChecklistItem[];
  audioSyncEvents?: AudioSyncEvent[];
  wordCount?: number;
  charCount?: number;
}

export interface NoteFolderData {
  id: string;
  userId: string;
  name: string;
  parentId?: string | null;
  color: string;
  icon: string;
  isNotebook: boolean;
  notesCount?: number;
  subfolders?: NoteFolderData[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteItemData {
  id: string;
  userId: string;
  folderId?: string | null;
  folder?: NoteFolderData | null;
  title: string;
  content: UniversalNoteSchema;
  plainText: string;
  type: NoteContentType;
  color: NoteColor;
  isPinned: boolean;
  isFavorite: boolean;
  isArchived: boolean;
  isLocked: boolean;
  lockType?: 'NONE' | 'COSMETIC' | 'ENCRYPTED';
  encryptedData?: string | null;
  encryptionIv?: string | null;
  lockedAt?: string | null;
  unlockedUntil?: string | null;
  tags: string[];
  hasHandwriting: boolean;
  hasAudio: boolean;
  hasPdf: boolean;
  hasAttachments: boolean;
  attachments: NoteAttachment[];
  audioRecordings: NoteAudioRecording[];
  canvasDrawings: NoteDrawingStroke[];
  pdfAnnotations: NotePdfAnnotation[];
  version: number;
  deletedAt?: string | null;
  lastEditedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteVersionData {
  id: string;
  noteId: string;
  version: number;
  title: string;
  content: UniversalNoteSchema;
  isLocked?: boolean;
  lockType?: 'NONE' | 'COSMETIC' | 'ENCRYPTED';
  encryptedData?: string | null;
  encryptionIv?: string | null;
  summary?: string | null;
  changeSource?: string | null; // AUTO_SAVE | MANUAL_SAVE | OFFLINE_SYNC | VERSION_RESTORE | CONFLICT_MERGE | AI_ASSIST | CONFLICT_OVERWRITE
  authorId?: string | null;
  createdAt: string;
}

export interface NoteConflictData {
  noteId: string;
  conflictType: 'CONCURRENT_EDIT' | 'VERSION_MISMATCH' | 'NOTE_DELETED_ON_SERVER';
  serverVersion: number;
  serverUpdatedAt: string;
  serverTitle: string;
  serverContent: UniversalNoteSchema;
  serverTags: string[];
  localVersion: number;
  localUpdatedAt: string;
  localTitle: string;
  localContent: UniversalNoteSchema;
  localTags: string[];
}

export interface NoteSyncItem {
  id?: string;
  noteId: string;
  expectedVersion?: number;
  title?: string;
  content?: UniversalNoteSchema;
  plainText?: string;
  folderId?: string | null;
  color?: NoteColor;
  type?: NoteContentType;
  tags?: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
  isArchived?: boolean;
  isLocked?: boolean;
  deletedAt?: string | null;
  idempotencyKey?: string;
  changeSource?: string;
  clientTimestamp?: number;
}

export type NotesNavFilter =
  | 'all'
  | 'recent'
  | 'pinned'
  | 'favorites'
  | 'handwriting'
  | 'audio'
  | 'pdf'
  | 'shared'
  | 'trash'
  | 'templates'
  | 'archive'
  | 'sticky'
  | 'reminders';

export interface NoteTemplateDefinition {
  id: string;
  name: string;
  description: string;
  category: 'Productivity' | 'Personal' | 'Academic' | 'Paper Styles' | 'Custom';
  icon?: string;
  isCustom?: boolean;
  content: UniversalNoteSchema;
  style?: NotePageStyle;
}

export interface NoteStickyData {
  id: string;
  userId: string;
  text: string;
  color: string;
  posX: number;
  posY: number;
  width: number;
  height: number;
  isMinimized: boolean;
  isPinned: boolean;
  linkedNoteId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteReminderData {
  id: string;
  userId: string;
  noteId: string;
  noteTitle?: string;
  title: string;
  dueAt: string;
  timeZone: string;
  recurrence: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  status: 'PENDING' | 'TRIGGERED' | 'SNOOZED' | 'COMPLETED' | 'DISMISSED';
  snoozedUntil?: string | null;
  history: Array<{ action: string; timestamp: string; details?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface NoteSavedSearchData {
  id: string;
  userId: string;
  name: string;
  query: string;
  filterJson: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

