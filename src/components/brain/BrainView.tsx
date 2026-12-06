'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Brain,
  Sparkles,
  Search,
  MessageSquare,
  FileText,
  Send,
  Trash2,
  Copy,
  Check,
  Flag,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Layers,
  ChevronRight,
  RefreshCw,
  ExternalLink,
  BookOpen,
  Calendar,
  Folder as FolderIcon,
  HelpCircle,
  FileSearch,
} from 'lucide-react';

interface Citation {
  fileId: string;
  fileName: string;
  pageNumber: number | null;
  chunkId: string;
  excerpt: string;
  similarity: number;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  noEvidenceFound?: boolean;
  suggestedQuestions?: string[];
  isReported?: boolean;
  createdAt?: string;
}

interface IndexItem {
  id: string;
  fileId: string;
  fileName: string;
  fileExtension: string;
  fileSize: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  pageCount: number;
  chunkCount: number;
  errorMessage?: string | null;
  indexedAt?: string | null;
}

interface BrainViewProps {
  onOpenFilePreview: (file: any) => void;
  folders: any[];
}

export const BrainView: React.FC<BrainViewProps> = ({ onOpenFilePreview, folders }) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'search' | 'index'>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [inputQuery, setInputQuery] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);

  // Filters
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [selectedFileType, setSelectedFileType] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  // Search Mode state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Index Status state
  const [indexes, setIndexes] = useState<IndexItem[]>([]);
  const [totalChunks, setTotalChunks] = useState(0);
  const [isIndexingAll, setIsIndexingAll] = useState(false);
  const [isLoadingIndexes, setIsLoadingIndexes] = useState(false);

  // Suggestions
  const [suggestions, setSuggestions] = useState<any[]>([]);

  // Feedback & Copy states
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Load conversation & suggestions on mount
  useEffect(() => {
    fetchConversation();
    fetchSuggestions();
    fetchIndexes();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const fetchConversation = async () => {
    try {
      const res = await fetch('/api/brain/chat');
      if (res.ok) {
        const data = await res.json();
        if (data.conversation) {
          setConversationId(data.conversation.id);
          setMessages(data.messages || []);
        }
      }
    } catch (err) {
      console.error('Failed to load brain conversation:', err);
    }
  };

  const fetchSuggestions = async () => {
    try {
      const res = await fetch('/api/brain/suggestions');
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || []);
      }
    } catch (err) {
      console.error('Failed to load suggestions:', err);
    }
  };

  const fetchIndexes = async () => {
    setIsLoadingIndexes(true);
    try {
      const res = await fetch('/api/brain/index');
      if (res.ok) {
        const data = await res.json();
        setIndexes(data.indexes || []);
        setTotalChunks(data.totalChunks || 0);
      }
    } catch (err) {
      console.error('Failed to load index status:', err);
    } finally {
      setIsLoadingIndexes(false);
    }
  };

  const handleSendMessage = async (queryToSend?: string) => {
    const text = (queryToSend || inputQuery).trim();
    if (!text || isSending) return;

    setInputQuery('');
    const userMsgId = `usr_${Date.now()}`;
    const userMsg: Message = {
      id: userMsgId,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    try {
      const res = await fetch('/api/brain/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: text,
          conversationId,
          folderId: selectedFolderId || undefined,
          fileType: selectedFileType || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setConversationId(data.conversationId);
        setMessages((prev) => [...prev, data.message]);
        if (data.message.citations?.length > 0) {
          setSelectedCitation(data.message.citations[0]);
        }
      } else {
        const errJson = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            content: `Error: ${errJson.error || 'Failed to retrieve grounded answer.'}`,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: 'Network connection issue while consulting AI Brain.',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleClearHistory = async () => {
    if (!confirm('Are you sure you want to delete your AI Brain conversation history?')) return;
    try {
      await fetch('/api/brain/chat', { method: 'DELETE' });
      setMessages([]);
      setConversationId(null);
      setSelectedCitation(null);
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  const handleIndexAll = async () => {
    setIsIndexingAll(true);
    try {
      const res = await fetch('/api/brain/index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ indexAll: true }),
      });
      if (res.ok) {
        await fetchIndexes();
        await fetchSuggestions();
      }
    } catch (err) {
      console.error('Failed to index all documents:', err);
    } finally {
      setIsIndexingAll(false);
    }
  };

  const handleReportAnswer = async (messageId: string) => {
    try {
      await fetch('/api/brain/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, note: 'Reported by user as ungrounded or inaccurate' }),
      });
      setReportedIds((prev) => ({ ...prev, [messageId]: true }));
    } catch (err) {
      console.error('Failed to report answer:', err);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const executeSemanticSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const params = new URLSearchParams({
        q: searchQuery.trim(),
        limit: '15',
      });
      if (selectedFolderId) params.append('folderId', selectedFolderId);
      if (selectedFileType) params.append('fileType', selectedFileType);

      const res = await fetch(`/api/brain/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
      }
    } catch (err) {
      console.error('Semantic search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-950 text-slate-100 select-none">
      {/* 1. Header Bar */}
      <div className="px-6 py-4 border-b border-slate-800/80 bg-slate-900/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-violet-600 via-indigo-600 to-cyan-400 flex items-center justify-center shadow-lg shadow-violet-500/20 text-white">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-wide font-mono">
                NEXAVAULT AI BRAIN
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                Grounded RAG
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Natural-language question answering & semantic search across your personal documents
            </p>
          </div>
        </div>

        {/* View Switcher Tabs & Actions */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-950 p-1 border border-slate-800 rounded-xl text-xs">
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition ${
                activeTab === 'chat'
                  ? 'bg-violet-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Ask & Chat</span>
            </button>
            <button
              onClick={() => setActiveTab('search')}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition ${
                activeTab === 'search'
                  ? 'bg-violet-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileSearch className="w-3.5 h-3.5" />
              <span>Semantic Search</span>
            </button>
            <button
              onClick={() => setActiveTab('index')}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition ${
                activeTab === 'index'
                  ? 'bg-violet-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Index Status ({indexes.length})</span>
            </button>
          </div>

          <button
            onClick={handleIndexAll}
            disabled={isIndexingAll}
            className="px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 transition disabled:opacity-50"
            title="Index or refresh all unindexed documents"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isIndexingAll ? 'animate-spin' : ''}`} />
            <span>{isIndexingAll ? 'Indexing...' : 'Index All'}</span>
          </button>

          {messages.length > 0 && activeTab === 'chat' && (
            <button
              onClick={handleClearHistory}
              title="Clear chat history"
              className="p-2 rounded-xl bg-slate-800/60 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-slate-800 transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. TAB: ASK & CHAT MODE */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex overflow-hidden">
          {/* Main Chat Stream */}
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {messages.length === 0 ? (
                /* Empty / Welcome State */
                <div className="max-w-2xl mx-auto py-10 space-y-8 text-center select-none">
                  <div className="w-16 h-16 rounded-3xl bg-violet-600/10 border border-violet-500/30 flex items-center justify-center text-violet-400 mx-auto shadow-2xl">
                    <Sparkles className="w-8 h-8" />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xl font-semibold text-white tracking-tight">
                      Your knowledge, one question away.
                    </h3>
                    <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                      AI Brain grounds every answer directly in your uploaded PDFs, notes, reports,
                      and files with verified citations. It will never guess or hallucinate facts.
                    </p>
                  </div>

                  {/* Suggestion Chips */}
                  {suggestions.length > 0 && (
                    <div className="space-y-2.5 text-left pt-2">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 text-violet-400" />
                        <span>Suggested Queries for Your Documents</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {suggestions.map((s, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleSendMessage(s.question)}
                            className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-violet-500/40 text-left transition group space-y-1 shadow-sm"
                          >
                            <span className="text-[10px] font-semibold text-violet-400 uppercase tracking-wider">
                              {s.category}
                            </span>
                            <div className="text-xs text-slate-200 group-hover:text-white font-medium line-clamp-2">
                              {s.question}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Message Bubbles */
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isReported = reportedIds[msg.id] || msg.isReported;

                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 max-w-4xl mx-auto ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0 mt-0.5 shadow-sm">
                          <Brain className="w-4 h-4" />
                        </div>
                      )}

                      <div
                        className={`rounded-2xl p-4 sm:p-5 space-y-3 max-w-2xl text-xs leading-relaxed shadow-lg ${
                          isUser
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white ml-12 rounded-tr-sm'
                            : 'bg-slate-900/90 border border-slate-800 text-slate-200 mr-8 rounded-tl-sm'
                        }`}
                      >
                        {/* Message Content */}
                        <div className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
                          {msg.content}
                        </div>

                        {/* Ungrounded Warning Banner if no evidence found */}
                        {msg.noEvidenceFound && (
                          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-2 text-[11px]">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                            <span>
                              Zero-Hallucination Policy: No verified evidence found in your uploaded
                              documents. The AI Brain will not generate unverified claims.
                            </span>
                          </div>
                        )}

                        {/* Inline Citations Badges */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t border-slate-800/80 space-y-2">
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              <span>Verified Source References ({msg.citations.length})</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations.map((c, cIdx) => (
                                <button
                                  key={cIdx}
                                  onClick={() => setSelectedCitation(c)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-violet-500/50 text-[11px] text-slate-300 hover:text-white flex items-center gap-1.5 transition"
                                >
                                  <FileText className="w-3 h-3 text-violet-400" />
                                  <span className="font-medium truncate max-w-[150px]">
                                    {c.fileName}
                                  </span>
                                  {c.pageNumber && (
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      p.{c.pageNumber}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Assistant Action Bar: Copy, Report, Follow-ups */}
                        {!isUser && (
                          <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/60">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="flex items-center gap-1 hover:text-white transition"
                                title="Copy answer"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>

                              <button
                                onClick={() => handleReportAnswer(msg.id)}
                                disabled={isReported}
                                className={`flex items-center gap-1 transition ${
                                  isReported
                                    ? 'text-amber-400'
                                    : 'hover:text-rose-400 text-slate-500'
                                }`}
                                title="Report inaccurate or ungrounded answer"
                              >
                                <Flag className="w-3.5 h-3.5" />
                                <span>{isReported ? 'Reported' : 'Report'}</span>
                              </button>
                            </div>

                            <span className="text-[10px] text-slate-500 font-mono">
                              {msg.createdAt
                                ? new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : ''}
                            </span>
                          </div>
                        )}

                        {/* Suggested Follow-up Questions */}
                        {msg.suggestedQuestions && msg.suggestedQuestions.length > 0 && (
                          <div className="pt-2 space-y-1.5">
                            <div className="text-[10px] font-semibold text-slate-400">
                              Suggested Follow-ups:
                            </div>
                            <div className="flex flex-col gap-1">
                              {msg.suggestedQuestions.map((q, qIdx) => (
                                <button
                                  key={qIdx}
                                  onClick={() => handleSendMessage(q)}
                                  className="text-left p-1.5 px-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 hover:border-violet-500/40 text-[11px] text-slate-300 hover:text-white transition flex items-center justify-between group"
                                >
                                  <span>{q}</span>
                                  <ChevronRight className="w-3 h-3 text-slate-500 group-hover:text-violet-400 group-hover:translate-x-0.5 transition shrink-0" />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Generating Loading State */}
              {isSending && (
                <div className="flex gap-3 max-w-4xl mx-auto">
                  <div className="w-8 h-8 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0 animate-pulse">
                    <Brain className="w-4 h-4" />
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-violet-400" />
                    <span>Searching documents and verifying citations...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Input Bar & Filter Controls */}
            <div className="p-4 border-t border-slate-800/80 bg-slate-900/90 backdrop-blur-md space-y-2 shrink-0">
              {/* Optional Active Filter Pill */}
              {(selectedFolderId || selectedFileType) && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 text-[10px] uppercase font-bold">Filtered:</span>
                  {selectedFolderId && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] flex items-center gap-1">
                      <FolderIcon className="w-2.5 h-2.5" />
                      {folders.find((f) => f.id === selectedFolderId)?.name || 'Folder'}
                    </span>
                  )}
                  {selectedFileType && (
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] uppercase font-mono">
                      {selectedFileType}
                    </span>
                  )}
                  <button
                    onClick={() => {
                      setSelectedFolderId('');
                      setSelectedFileType('');
                    }}
                    className="text-[10px] text-slate-500 hover:text-rose-400 ml-1 transition"
                  >
                    Clear filters
                  </button>
                </div>
              )}

              {/* Chat Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="relative flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Ask about university letters, dates, revenue figures, project files..."
                    disabled={isSending}
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-4 pr-10 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFilters(!showFilters)}
                    title="Filters"
                    className={`absolute right-3 top-3 transition ${
                      showFilters || selectedFolderId || selectedFileType
                        ? 'text-violet-400'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!inputQuery.trim() || isSending}
                  className="py-3 px-5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-lg shadow-violet-600/30 transition disabled:opacity-40 flex items-center gap-1.5"
                >
                  <span>Ask</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Filter Popover Row */}
              {showFilters && (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex flex-wrap items-center gap-3 text-xs animate-in fade-in">
                  <div className="flex items-center gap-1.5">
                    <label className="text-slate-400 text-[11px]">Folder:</label>
                    <select
                      value={selectedFolderId}
                      onChange={(e) => setSelectedFolderId(e.target.value)}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-violet-500"
                    >
                      <option value="">All Folders</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="text-slate-400 text-[11px]">Type:</label>
                    <select
                      value={selectedFileType}
                      onChange={(e) => setSelectedFileType(e.target.value)}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-violet-500"
                    >
                      <option value="">All Formats</option>
                      <option value="pdf">PDF Documents</option>
                      <option value="txt">Text Files (.txt)</option>
                      <option value="md">Markdown (.md)</option>
                      <option value="json">JSON Data</option>
                      <option value="csv">CSV Spreadsheets</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Source Document Citation Panel (Side drawer) */}
          {selectedCitation && (
            <div className="w-80 lg:w-96 border-l border-slate-800 bg-slate-900/95 flex flex-col h-full shrink-0 animate-in slide-in-from-right duration-200">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-violet-400" />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Source Citation
                  </h4>
                </div>
                <button
                  onClick={() => setSelectedCitation(null)}
                  className="text-slate-500 hover:text-white text-xs"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 space-y-4 overflow-y-auto flex-1 text-xs">
                {/* Document Card */}
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">
                      Document
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                      {Math.round(selectedCitation.similarity * 100)}% match
                    </span>
                  </div>

                  <h5 className="font-semibold text-white break-all">{selectedCitation.fileName}</h5>

                  {selectedCitation.pageNumber && (
                    <div className="text-[11px] text-violet-400 font-mono">
                      Page {selectedCitation.pageNumber}
                    </div>
                  )}

                  <button
                    onClick={() =>
                      onOpenFilePreview({
                        id: selectedCitation.fileId,
                        name: selectedCitation.fileName,
                      })
                    }
                    className="w-full mt-2 py-1.5 px-3 rounded-lg bg-violet-600/20 text-violet-300 hover:bg-violet-600/30 text-xs font-medium flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Document Preview</span>
                  </button>
                </div>

                {/* Excerpt */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Grounding Passage Excerpt
                  </label>
                  <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800/80 font-mono text-[11px] text-slate-300 leading-relaxed whitespace-pre-wrap select-text">
                    {selectedCitation.excerpt}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/40 text-[11px] text-slate-500 leading-relaxed">
                  🛡️ This excerpt was extracted directly from your personal storage blob and
                  validated against your user credentials.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. TAB: SEMANTIC SEARCH MODE */}
      {activeTab === 'search' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden p-6 max-w-5xl mx-auto w-full space-y-4">
          <form onSubmit={executeSemanticSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search concepts, topics, key phrases, e.g. 'board meetings', 'revenue growth'..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs transition disabled:opacity-50 flex items-center gap-1.5"
            >
              <span>{isSearching ? 'Searching...' : 'Search'}</span>
            </button>
          </form>

          {/* Results List */}
          <div className="flex-1 overflow-y-auto space-y-3">
            {searchResults.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-xs">
                {isSearching
                  ? 'Executing hybrid vector + keyword retrieval...'
                  : 'Enter a search query to inspect semantically ranked passages across your files.'}
              </div>
            ) : (
              searchResults.map((r, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl space-y-2 transition shadow-md"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-violet-400" />
                      <span className="font-semibold text-white">{r.fileName}</span>
                      {r.pageNumber && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          Page {r.pageNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-violet-500/10 text-violet-400 border border-violet-500/20">
                        Score: {Math.round(r.hybridScore * 100)}%
                      </span>
                      <button
                        onClick={() =>
                          onOpenFilePreview({
                            id: r.fileId,
                            name: r.fileName,
                          })
                        }
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 font-mono bg-slate-950 p-3 rounded-xl border border-slate-800/80 leading-relaxed">
                    {r.highlightSnippet}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. TAB: DOCUMENT INDEXING STATUS */}
      {activeTab === 'index' && (
        <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="font-bold text-sm text-white">Document Index Registry</h3>
              <p className="text-xs text-slate-400">
                Total chunks embedded: <strong className="text-violet-400 font-mono">{totalChunks}</strong>
              </p>
            </div>
            <button
              onClick={fetchIndexes}
              disabled={isLoadingIndexes}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingIndexes ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-2">
            {indexes.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No documents indexed yet. Click &quot;Index All&quot; above to process your files.
              </div>
            ) : (
              indexes.map((idx) => (
                <div
                  key={idx.id}
                  className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-violet-400">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h5 className="font-semibold text-white">{idx.fileName}</h5>
                      <div className="text-[10px] text-slate-400 flex items-center gap-2">
                        <span>{idx.pageCount} pages</span>
                        <span>•</span>
                        <span>{idx.chunkCount} embedded passages</span>
                        {idx.errorMessage && (
                          <>
                            <span>•</span>
                            <span className="text-amber-400">{idx.errorMessage}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold font-mono ${
                      idx.status === 'COMPLETED'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : idx.status === 'PROCESSING'
                        ? 'bg-violet-500/10 text-violet-400 border border-violet-500/20 animate-pulse'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    {idx.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
