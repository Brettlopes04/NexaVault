'use client';

import React, { useState, useEffect } from 'react';
import { useVault, VaultCategory, DecryptedVaultItem } from './VaultContext';
import { PasswordGeneratorModal } from './PasswordGeneratorModal';
import {
  X,
  KeyRound,
  CreditCard,
  UserCheck,
  FileText,
  Clock,
  Code2,
  Folder,
  Paperclip,
  Eye,
  EyeOff,
  Wand2,
  AlertCircle,
  Save,
} from 'lucide-react';

interface VaultItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialItem?: DecryptedVaultItem | null;
  defaultCategory?: VaultCategory;
}

export const VaultItemModal: React.FC<VaultItemModalProps> = ({
  isOpen,
  onClose,
  initialItem,
  defaultCategory = 'LOGIN',
}) => {
  const { createVaultItem, updateVaultItem, folders } = useVault();

  const [category, setCategory] = useState<VaultCategory>(
    initialItem?.category || (defaultCategory === 'ALL' ? 'LOGIN' : defaultCategory)
  );
  const [title, setTitle] = useState(initialItem?.title || '');
  const [folderId, setFolderId] = useState<string | null>(initialItem?.folderId || null);
  const [linkedFileId, setLinkedFileId] = useState<string | null>(initialItem?.linkedFileId || null);

  // Field states
  const [formData, setFormData] = useState<Record<string, any>>(initialItem?.data || {});
  const [showSecret, setShowSecret] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [availableFiles, setAvailableFiles] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Fetch user files for attachment dropdown
  useEffect(() => {
    if (isOpen) {
      fetch('/api/drive')
        .then((res) => (res.ok ? res.json() : { files: [] }))
        .then((data) => setAvailableFiles(data.files || []))
        .catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (initialItem) {
      setCategory(initialItem.category);
      setTitle(initialItem.title);
      setFolderId(initialItem.folderId);
      setLinkedFileId(initialItem.linkedFileId);
      setFormData(initialItem.data || {});
    } else {
      setCategory(defaultCategory === 'ALL' ? 'LOGIN' : defaultCategory);
      setTitle('');
      setFolderId(null);
      setLinkedFileId(null);
      setFormData({});
    }
  }, [initialItem, defaultCategory, isOpen]);

  if (!isOpen) return null;

  const updateField = (key: string, value: any) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Title is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      let success = false;
      if (initialItem) {
        success = await updateVaultItem(initialItem.id, {
          category,
          title: title.trim(),
          data: formData,
          folderId,
          linkedFileId,
        });
      } else {
        success = await createVaultItem(category, title.trim(), formData, folderId, linkedFileId);
      }

      if (success) {
        onClose();
      } else {
        setError('Failed to save vault item. Please verify your vault status.');
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
        <div className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-900/90">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                {category === 'LOGIN' && <KeyRound className="w-5 h-5" />}
                {category === 'CARD' && <CreditCard className="w-5 h-5" />}
                {category === 'IDENTITY' && <UserCheck className="w-5 h-5" />}
                {category === 'NOTE' && <FileText className="w-5 h-5" />}
                {category === 'AUTHENTICATOR' && <Clock className="w-5 h-5" />}
                {category === 'SECRET' && <Code2 className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-semibold text-base text-white">
                  {initialItem ? `Edit ${initialItem.title}` : 'Add Vault Item'}
                </h3>
                <p className="text-xs text-slate-400">Zero-knowledge encrypted client-side</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Category Selector (Only for new items) */}
            {!initialItem && (
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">Category</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {[
                    { id: 'LOGIN', label: 'Login', icon: KeyRound },
                    { id: 'CARD', label: 'Card', icon: CreditCard },
                    { id: 'IDENTITY', label: 'Identity', icon: UserCheck },
                    { id: 'NOTE', label: 'Note', icon: FileText },
                    { id: 'AUTHENTICATOR', label: '2FA TOTP', icon: Clock },
                    { id: 'SECRET', label: 'Secret', icon: Code2 },
                  ].map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id as VaultCategory)}
                        className={`flex flex-col items-center justify-center p-2 rounded-xl border text-xs transition ${
                          isSelected
                            ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-medium'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4 mb-1" />
                        <span className="text-[10px]">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Title & Folder */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. GitHub, Netflix, Work AWS"
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">Folder</label>
                <select
                  value={folderId || ''}
                  onChange={(e) => setFolderId(e.target.value || null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
                >
                  <option value="">No Folder (General)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* DYNAMIC FIELDS PER CATEGORY */}

            {/* 1. LOGIN */}
            {category === 'LOGIN' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Username / Email
                    </label>
                    <input
                      type="text"
                      value={formData.username || ''}
                      onChange={(e) => updateField('username', e.target.value)}
                      placeholder="user@example.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Website URL
                    </label>
                    <input
                      type="text"
                      value={formData.url || ''}
                      onChange={(e) => updateField('url', e.target.value)}
                      placeholder="https://example.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Password</label>
                    <button
                      type="button"
                      onClick={() => setShowGenerator(true)}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      value={formData.password || ''}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="••••••••••••••••"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="absolute right-3 top-2 text-slate-400 hover:text-slate-200 transition"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">
                    TOTP Authenticator Secret (Optional Base32 Key)
                  </label>
                  <input
                    type="text"
                    value={formData.totpSecret || ''}
                    onChange={(e) => updateField('totpSecret', e.target.value.replace(/\s+/g, ''))}
                    placeholder="JBSWY3DPEHPK3PXP"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-indigo-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>
            )}

            {/* 2. CARD */}
            {category === 'CARD' && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={formData.cardholderName || ''}
                    onChange={(e) => updateField('cardholderName', e.target.value)}
                    placeholder="JOHN DOE"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition uppercase"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Card Number
                    </label>
                    <input
                      type="text"
                      value={formData.cardNumber || ''}
                      onChange={(e) => updateField('cardNumber', e.target.value)}
                      placeholder="•••• •••• •••• 1234"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Card Network
                    </label>
                    <select
                      value={formData.cardNetwork || 'Visa'}
                      onChange={(e) => updateField('cardNetwork', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option value="Visa">Visa</option>
                      <option value="Mastercard">Mastercard</option>
                      <option value="Amex">American Express</option>
                      <option value="Discover">Discover</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Expiration Month
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={formData.expirationMonth || ''}
                      onChange={(e) => updateField('expirationMonth', e.target.value)}
                      placeholder="MM (e.g. 08)"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Expiration Year
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={formData.expirationYear || ''}
                      onChange={(e) => updateField('expirationYear', e.target.value)}
                      placeholder="YYYY (e.g. 2028)"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/40 text-[11px] text-slate-400">
                  🛡️ <strong>Security Notice:</strong> In compliance with card security standards, CVV/CVC codes are never collected or stored.
                </div>
              </div>
            )}

            {/* 3. IDENTITY */}
            {category === 'IDENTITY' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Full Legal Name
                    </label>
                    <input
                      type="text"
                      value={formData.fullName || ''}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="Full Name"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">Phone</label>
                    <input
                      type="text"
                      value={formData.phone || ''}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+1 (555) 000-0000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Passport Number
                    </label>
                    <input
                      type="text"
                      value={formData.passportNumber || ''}
                      onChange={(e) => updateField('passportNumber', e.target.value)}
                      placeholder="A00000000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition uppercase"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Driver License / National ID
                    </label>
                    <input
                      type="text"
                      value={formData.licenseNumber || ''}
                      onChange={(e) => updateField('licenseNumber', e.target.value)}
                      placeholder="DL-12345678"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. NOTE */}
            {category === 'NOTE' && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">
                    Secure Note Content
                  </label>
                  <textarea
                    rows={6}
                    value={formData.content || ''}
                    onChange={(e) => updateField('content', e.target.value)}
                    placeholder="Write encrypted notes, confidential codes, recovery instructions..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition font-mono leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* 5. AUTHENTICATOR (TOTP) */}
            {category === 'AUTHENTICATOR' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Service / Issuer
                    </label>
                    <input
                      type="text"
                      value={formData.issuer || ''}
                      onChange={(e) => updateField('issuer', e.target.value)}
                      placeholder="e.g. GitHub, Google, AWS"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Account / Username
                    </label>
                    <input
                      type="text"
                      value={formData.accountName || ''}
                      onChange={(e) => updateField('accountName', e.target.value)}
                      placeholder="user@example.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1">
                    Secret Key (RFC 6238 Base32 Key) *
                  </label>
                  <input
                    type="text"
                    value={formData.secretKey || ''}
                    onChange={(e) => updateField('secretKey', e.target.value.replace(/\s+/g, ''))}
                    placeholder="HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-indigo-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>
            )}

            {/* 6. DEVELOPER SECRET */}
            {category === 'SECRET' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Secret Type
                    </label>
                    <select
                      value={formData.secretType || 'API Key'}
                      onChange={(e) => updateField('secretType', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option value="API Key">API Key</option>
                      <option value="SSH Key">SSH Key</option>
                      <option value="Private Key">Private Key / Certificate</option>
                      <option value="Database URL">Database URL / Connection String</option>
                      <option value="Environment Variable">Environment Variable</option>
                      <option value="Access Token">Personal Access Token</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1">
                      Environment
                    </label>
                    <select
                      value={formData.environment || 'Production'}
                      onChange={(e) => updateField('environment', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option value="Production">Production</option>
                      <option value="Staging">Staging</option>
                      <option value="Development">Development</option>
                      <option value="All">All Environments</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Secret Value *</label>
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 transition"
                    >
                      {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showSecret ? 'Hide' : 'Reveal'}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={formData.secretValue || ''}
                    onChange={(e) => updateField('secretValue', e.target.value)}
                    placeholder="sk_live_... or -----BEGIN OPENSSH PRIVATE KEY-----"
                    required
                    className={`w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-indigo-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition leading-relaxed ${
                      !showSecret ? 'filter blur-[3px] hover:filter-none transition-all duration-200' : ''
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Contextual Link to NexaVault Drive File Attachment */}
            <div className="pt-2 border-t border-slate-800/80">
              <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5 mb-1.5">
                <Paperclip className="w-3.5 h-3.5 text-indigo-400" />
                <span>Link Existing NexaVault File (e.g. Passport Scan, Invoice, Keyfile)</span>
              </label>
              <select
                value={linkedFileId || ''}
                onChange={(e) => setLinkedFileId(e.target.value || null)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
              >
                <option value="">No linked file</option>
                {availableFiles.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.name} ({Math.round(file.size / 1024)} KB)
                  </option>
                ))}
              </select>
            </div>

            {/* Notes Field (Applicable to all except pure Note) */}
            {category !== 'NOTE' && (
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1">
                  Additional Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.notes || ''}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Extra security notes, recovery questions..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                />
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-800 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Saving...' : initialItem ? 'Save Changes' : 'Create Item'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Embedded Password Generator Dialog */}
      <PasswordGeneratorModal
        isOpen={showGenerator}
        onClose={() => setShowGenerator(false)}
        onSelectPassword={(newPwd) => updateField('password', newPwd)}
      />
    </>
  );
};
