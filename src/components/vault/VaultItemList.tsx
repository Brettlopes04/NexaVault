'use client';

import React, { useState, useMemo } from 'react';
import { useVault, VaultCategory, DecryptedVaultItem } from './VaultContext';
import { TOTPViewer } from './TOTPViewer';
import {
  KeyRound,
  CreditCard,
  UserCheck,
  FileText,
  Clock,
  Code2,
  Star,
  Trash2,
  Edit3,
  Copy,
  Check,
  Search,
  Plus,
  Lock,
  ExternalLink,
  Paperclip,
  Eye,
  EyeOff,
  Folder,
} from 'lucide-react';

interface VaultItemListProps {
  onOpenCreateItemModal: (cat?: VaultCategory) => void;
  onOpenEditItemModal: (item: DecryptedVaultItem) => void;
  onOpenFileAttachment?: (file: any) => void;
  currentCategory?: VaultCategory;
}

export const VaultItemList: React.FC<VaultItemListProps> = ({
  onOpenCreateItemModal,
  onOpenEditItemModal,
  onOpenFileAttachment,
  currentCategory,
}) => {
  const {
    items,
    folders,
    activeCategory,
    setActiveCategory,
    activeFolderId,
    setActiveFolderId,
    deleteVaultItem,
    toggleFavorite,
    lockVault,
  } = useVault();

  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Sync prop category if provided
  const effectiveCategory = currentCategory || activeCategory;

  const copyText = (id: string, text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Category filter
      if (effectiveCategory !== 'ALL' && item.category !== effectiveCategory) {
        return false;
      }
      // Folder filter
      if (activeFolderId && item.folderId !== activeFolderId) {
        return false;
      }
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inTitle = item.title.toLowerCase().includes(q);
        const inUsername = item.data.username?.toLowerCase().includes(q);
        const inUrl = item.data.url?.toLowerCase().includes(q);
        const inNotes = item.data.notes?.toLowerCase().includes(q);
        const inHolder = item.data.cardholderName?.toLowerCase().includes(q);
        const inSecretType = item.data.secretType?.toLowerCase().includes(q);
        return inTitle || inUsername || inUrl || inNotes || inHolder || inSecretType;
      }
      return true;
    });
  }, [items, effectiveCategory, activeFolderId, searchQuery]);

  const getCategoryIcon = (cat: VaultCategory) => {
    switch (cat) {
      case 'LOGIN':
        return <KeyRound className="w-4 h-4 text-indigo-400" />;
      case 'CARD':
        return <CreditCard className="w-4 h-4 text-emerald-400" />;
      case 'IDENTITY':
        return <UserCheck className="w-4 h-4 text-amber-400" />;
      case 'NOTE':
        return <FileText className="w-4 h-4 text-sky-400" />;
      case 'AUTHENTICATOR':
        return <Clock className="w-4 h-4 text-violet-400" />;
      case 'SECRET':
        return <Code2 className="w-4 h-4 text-rose-400" />;
      default:
        return <KeyRound className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-900/60 select-none">
      {/* Top Action Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-slate-900/90 backdrop-blur-md shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vault items..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenCreateItemModal(effectiveCategory)}
              className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 transition active:scale-98"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </button>

            <button
              onClick={lockVault}
              title="Lock SecureVault"
              className="py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Lock className="w-3.5 h-3.5 text-indigo-400" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        {/* Category Filter Pills (if ALL view) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
          {[
            { id: 'ALL', label: 'All Items' },
            { id: 'LOGIN', label: 'Passwords' },
            { id: 'CARD', label: 'Payment Cards' },
            { id: 'IDENTITY', label: 'Identities' },
            { id: 'NOTE', label: 'Secure Notes' },
            { id: 'AUTHENTICATOR', label: 'Authenticator (2FA)' },
            { id: 'SECRET', label: 'Developer Secrets' },
          ].map((tab) => {
            const isActive = effectiveCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id as VaultCategory)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition text-xs font-medium ${
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Item List / Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400 mb-3">
              <KeyRound className="w-6 h-6 text-slate-500" />
            </div>
            <h4 className="text-sm font-semibold text-slate-300">No items found</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              {searchQuery
                ? 'No vault items match your search.'
                : 'Start storing your credentials, payment cards, or secrets securely.'}
            </p>
            <button
              onClick={() => onOpenCreateItemModal(effectiveCategory)}
              className="mt-4 px-4 py-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 text-xs font-medium hover:bg-indigo-600/30 transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Item</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredItems.map((item) => {
              const isRevealed = revealedIds[item.id] || false;
              const hasTotp =
                item.category === 'AUTHENTICATOR'
                  ? item.data.secretKey
                  : item.data.totpSecret;

              return (
                <div
                  key={item.id}
                  className="bg-slate-900/80 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-4 transition-all duration-200 flex flex-col justify-between shadow-lg space-y-3 group"
                >
                  {/* Top Bar: Icon, Title, Favorite & Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="w-8 h-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                        {getCategoryIcon(item.category)}
                      </div>
                      <div className="truncate">
                        <h4 className="text-xs font-bold text-white truncate font-sans">
                          {item.title}
                        </h4>
                        <div className="text-[10px] text-slate-400 truncate flex items-center gap-1.5">
                          <span>{item.category.toLowerCase()}</span>
                          {item.folderName && (
                            <>
                              <span>•</span>
                              <span className="flex items-center gap-0.5 text-indigo-400">
                                <Folder className="w-2.5 h-2.5" />
                                {item.folderName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => toggleFavorite(item.id, item.isFavorite)}
                        className={`p-1 rounded-lg transition ${
                          item.isFavorite
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${item.isFavorite ? 'fill-amber-400' : ''}`} />
                      </button>

                      <button
                        onClick={() => onOpenEditItemModal(item)}
                        className="p-1 rounded-lg text-slate-500 hover:text-indigo-400 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          if (confirm(`Move "${item.title}" to trash?`)) {
                            deleteVaultItem(item.id);
                          }
                        }}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Body Content by Category */}
                  <div className="space-y-2 text-xs">
                    {/* LOGIN */}
                    {item.category === 'LOGIN' && (
                      <div className="space-y-1.5 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/60 font-mono text-[11px]">
                        {item.data.username && (
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-400 truncate max-w-[170px]">
                              {item.data.username}
                            </span>
                            <button
                              onClick={() => copyText(`${item.id}_u`, item.data.username)}
                              title="Copy Username"
                              className="text-slate-500 hover:text-indigo-400 transition shrink-0"
                            >
                              {copiedId === `${item.id}_u` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}

                        {item.data.password && (
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-800/60">
                            <span className="text-indigo-300 truncate font-semibold">
                              {isRevealed ? item.data.password : '••••••••••••'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => toggleReveal(item.id)}
                                className="text-slate-500 hover:text-slate-300 transition"
                              >
                                {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              </button>
                              <button
                                onClick={() => copyText(`${item.id}_p`, item.data.password)}
                                title="Copy Password"
                                className="text-slate-500 hover:text-indigo-400 transition"
                              >
                                {copiedId === `${item.id}_p` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {item.data.url && (
                          <div className="pt-1 border-t border-slate-800/60 flex items-center justify-between text-[10px]">
                            <span className="text-slate-500 truncate max-w-[180px]">
                              {item.data.url}
                            </span>
                            <a
                              href={item.data.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-400 hover:text-indigo-300 transition"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}

                    {/* PAYMENT CARD */}
                    {item.category === 'CARD' && (
                      <div className="p-3 bg-gradient-to-tr from-slate-950 via-slate-900 to-slate-950 rounded-xl border border-slate-800 font-mono space-y-2">
                        <div className="flex justify-between items-center text-[10px] text-slate-400">
                          <span className="font-semibold text-slate-300">{item.data.cardNetwork || 'CARD'}</span>
                          <span>{item.data.expirationMonth || 'MM'}/{item.data.expirationYear || 'YY'}</span>
                        </div>
                        <div className="text-sm font-bold tracking-widest text-emerald-400">
                          {item.data.cardNumber
                            ? '•••• •••• •••• ' + item.data.cardNumber.slice(-4)
                            : '•••• •••• •••• ••••'}
                        </div>
                        <div className="text-[10px] text-slate-300 uppercase truncate">
                          {item.data.cardholderName || 'CARDHOLDER'}
                        </div>
                      </div>
                    )}

                    {/* IDENTITY */}
                    {item.category === 'IDENTITY' && (
                      <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800/60 space-y-1 text-xs">
                        {item.data.fullName && (
                          <div className="text-white font-medium">{item.data.fullName}</div>
                        )}
                        {item.data.passportNumber && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Passport: <span className="text-indigo-300">{item.data.passportNumber}</span>
                          </div>
                        )}
                        {item.data.phone && (
                          <div className="text-[10px] text-slate-500">{item.data.phone}</div>
                        )}
                      </div>
                    )}

                    {/* SECURE NOTE */}
                    {item.category === 'NOTE' && (
                      <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="flex items-center gap-1.5">
                          <Lock className="w-3 h-3 text-sky-400" />
                          <span>Protected encrypted note</span>
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(item.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    )}

                    {/* DEVELOPER SECRET */}
                    {item.category === 'SECRET' && (
                      <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800/60 font-mono text-[11px] space-y-1.5">
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="text-rose-400 font-semibold">{item.data.secretType || 'Secret'}</span>
                          <span className="text-slate-500">{item.data.environment || 'Env'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-800/60">
                          <span className="text-slate-300 truncate">
                            {isRevealed ? item.data.secretValue : '••••••••••••••••'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => toggleReveal(item.id)}
                              className="text-slate-500 hover:text-slate-300 transition"
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button
                              onClick={() => copyText(`${item.id}_s`, item.data.secretValue)}
                              title="Copy Secret"
                              className="text-slate-500 hover:text-rose-400 transition"
                            >
                              {copiedId === `${item.id}_s` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* REAL-TIME RFC 6238 TOTP VIEWER */}
                    {hasTotp && (
                      <div className="pt-1">
                        <TOTPViewer
                          secretKey={hasTotp}
                          accountName={item.data.accountName || item.data.username}
                          issuer={item.data.issuer || item.title}
                        />
                      </div>
                    )}

                    {/* Linked NexaVault Drive File Attachment */}
                    {item.linkedFile && (
                      <div
                        onClick={() => onOpenFileAttachment && onOpenFileAttachment(item.linkedFile)}
                        className="flex items-center gap-2 p-2 rounded-xl bg-indigo-950/30 border border-indigo-500/20 hover:border-indigo-500/50 cursor-pointer transition text-[11px] text-indigo-300"
                        title="Click to view file"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="truncate font-medium">{item.linkedFile.name}</span>
                        <span className="text-slate-500 ml-auto shrink-0">
                          {Math.round(item.linkedFile.size / 1024)} KB
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
