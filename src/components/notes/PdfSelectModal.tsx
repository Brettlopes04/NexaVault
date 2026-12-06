'use client';

import React, { useState, useEffect } from 'react';
import { X, FileText, Upload, Lock, Search, AlertCircle, Check, Loader2 } from 'lucide-react';

interface PdfFileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  extension: string;
  updatedAt: string;
}

interface PdfSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPdf: (pdfInfo: { fileId?: string; fileName: string; fileUrl?: string; fileData?: ArrayBuffer }) => void;
}

export function PdfSelectModal({ isOpen, onClose, onSelectPdf }: PdfSelectModalProps) {
  const [activeTab, setActiveTab] = useState<'vault' | 'upload'>('vault');
  const [vaultFiles, setVaultFiles] = useState<PdfFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (isOpen && activeTab === 'vault') {
      fetchVaultPdfs();
    }
  }, [isOpen, activeTab]);

  const fetchVaultPdfs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/notes/pdf/list-files');
      if (res.ok) {
        const data = await res.json();
        setVaultFiles(data.files || []);
      }
    } catch (e) {
      console.error('Failed to fetch PDFs:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Please select a valid PDF file (.pdf)');
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      // Read array buffer for immediate in-browser annotation
      const arrayBuffer = await file.arrayBuffer();

      // Also upload to Drive as a background file so it is safely archived
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch('/api/files/upload', {
        method: 'POST',
        body: formData,
      });

      let savedFileId: string | undefined = undefined;
      if (uploadRes.ok) {
        const uploadData = await uploadRes.json();
        savedFileId = uploadData.file?.id;
      }

      onSelectPdf({
        fileId: savedFileId,
        fileName: file.name,
        fileUrl: savedFileId ? `/api/files/${savedFileId}/preview` : undefined,
        fileData: arrayBuffer,
      });
      onClose();
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError('Failed to process PDF file. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleConfirmVaultFile = () => {
    const file = vaultFiles.find((f) => f.id === selectedFileId);
    if (!file) return;

    onSelectPdf({
      fileId: file.id,
      fileName: file.name,
      fileUrl: `/api/files/${file.id}/preview`,
    });
    onClose();
  };

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (!isOpen) return null;

  const filteredFiles = vaultFiles.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Import PDF Document</h2>
              <p className="text-xs text-slate-400">Select a PDF from NexaVault Drive or upload from device</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="px-6 pt-4 flex gap-2 border-b border-slate-800">
          <button
            onClick={() => setActiveTab('vault')}
            className={`pb-3 px-3 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
              activeTab === 'vault'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>NexaVault Files ({vaultFiles.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('upload')}
            className={`pb-3 px-3 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
              activeTab === 'upload'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Upload from Device</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 flex-1 overflow-y-auto">
          {activeTab === 'vault' ? (
            <div className="space-y-4">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search PDFs in NexaVault..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-slate-700/60 rounded-xl text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-3">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                  <span className="text-sm">Scanning NexaVault Drive for PDFs...</span>
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-slate-600" />
                  <p className="text-sm font-medium">No PDF files found in NexaVault</p>
                  <p className="text-xs text-slate-500">Switch to the "Upload from Device" tab to import a PDF file.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                  {filteredFiles.map((file) => {
                    const isSelected = selectedFileId === file.id;
                    return (
                      <div
                        key={file.id}
                        onClick={() => setSelectedFileId(file.id)}
                        className={`p-3.5 rounded-2xl border text-left cursor-pointer transition flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md'
                            : 'bg-slate-800/50 border-slate-700/60 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            isSelected ? 'bg-indigo-600 text-white' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}>
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate text-white">{file.name}</p>
                            <p className="text-xs text-slate-400">
                              {formatSize(file.size)} • {new Date(file.updatedAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-indigo-500 text-white flex items-center justify-center flex-shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <label className="border-2 border-dashed border-slate-700 hover:border-indigo-500/60 bg-slate-800/30 hover:bg-slate-800/50 rounded-3xl p-10 flex flex-col items-center justify-center cursor-pointer transition group">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 text-indigo-400 group-hover:scale-110 flex items-center justify-center mb-3 transition border border-indigo-500/20">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-white mb-1">Click to select PDF or drag & drop</p>
                <p className="text-xs text-slate-400">PDF documents up to 100 MB supported</p>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>

              {isUploading && (
                <div className="flex items-center justify-center gap-3 py-3 text-indigo-400 text-sm font-medium">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Processing and securely uploading PDF...</span>
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-2 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/50 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          {activeTab === 'vault' && (
            <button
              onClick={handleConfirmVaultFile}
              disabled={!selectedFileId}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              <span>Open in Studio</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
