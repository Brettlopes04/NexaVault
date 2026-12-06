/**
 * NexaVault External Sharing & System Clipboard Service
 *
 * Handles browser-supported native file sharing (Web Share API),
 * WhatsApp sharing workflows with honest desktop/mobile fallbacks,
 * and OS clipboard operations (links, text content, PNG images).
 */

export const MAX_DIRECT_SHARE_BYTES = 50 * 1024 * 1024; // 50 MB safe browser Blob limit
export const MAX_TEXT_CLIPBOARD_BYTES = 2 * 1024 * 1024; // 2 MB text clipboard limit

export interface ShareableFileMeta {
  id: string;
  name: string;
  mimeType?: string;
  extension?: string;
  size?: number;
}

export interface ExternalShareResult {
  status: 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'fallback' | 'error';
  message: string;
  detail?: string;
}

export function isTextCopyable(file: ShareableFileMeta): boolean {
  const mime = (file.mimeType || '').toLowerCase();
  const ext = (file.extension || file.name.split('.').pop() || '').toLowerCase();
  return (
    mime.startsWith('text/') ||
    [
      'txt',
      'md',
      'json',
      'csv',
      'tsv',
      'xml',
      'yaml',
      'yml',
      'js',
      'ts',
      'jsx',
      'tsx',
      'py',
      'java',
      'c',
      'cpp',
      'html',
      'css',
      'scss',
      'sql',
      'log',
      'sh',
      'bat',
    ].includes(ext)
  );
}

export function isImageCopyable(file: ShareableFileMeta): boolean {
  const mime = (file.mimeType || '').toLowerCase();
  const ext = (file.extension || file.name.split('.').pop() || '').toLowerCase();
  return mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext);
}

/**
 * Feature-detect whether Web Share API supports sharing files on this browser/device.
 */
export function detectNativeFileShareSupport(): {
  hasShareApi: boolean;
  canShareFiles: boolean;
} {
  if (typeof navigator === 'undefined') {
    return { hasShareApi: false, canShareFiles: false };
  }
  const hasShareApi = typeof navigator.share === 'function';
  let canShareFiles = false;
  if (hasShareApi && typeof navigator.canShare === 'function') {
    try {
      const probe = new File(['probe'], 'probe.txt', { type: 'text/plain' });
      canShareFiles = navigator.canShare({ files: [probe] });
    } catch {
      canShareFiles = false;
    }
  }
  return { hasShareApi, canShareFiles };
}

/**
 * Fetch an authorized file from NexaVault backend and wrap it in a standard File object.
 */
export async function fetchAuthorizedFile(file: ShareableFileMeta): Promise<File> {
  const res = await fetch(`/api/files/${encodeURIComponent(file.id)}/download`, {
    method: 'GET',
    credentials: 'include',
  });

  if (res.status === 401) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  if (res.status === 403) {
    throw new Error('You do not have permission to share or download this file.');
  }
  if (!res.ok) {
    throw new Error('Unable to retrieve this file from NexaVault. Please try again.');
  }

  const blob = await res.blob();
  const mime = file.mimeType || blob.type || 'application/octet-stream';
  return new File([blob], file.name, { type: mime });
}

/**
 * Trigger direct file download to the user's device.
 */
export function triggerBrowserFileDownload(file: ShareableFileMeta): void {
  const a = document.createElement('a');
  a.href = `/api/files/${encodeURIComponent(file.id)}/download`;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Invoke Web Share API with the actual File object (for WhatsApp, Gmail, Outlook, Bluetooth, etc.).
 * Must be called directly from a user click/tap gesture.
 */
export async function shareFileNatively(file: ShareableFileMeta): Promise<ExternalShareResult> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return {
      status: 'fallback',
      message: 'Direct file sharing is not supported in this browser.',
      detail: 'Use Download & Attach or Copy Secure Share Link instead.',
    };
  }

  if (file.size && file.size > MAX_DIRECT_SHARE_BYTES) {
    return {
      status: 'fallback',
      message: `File exceeds the ${Math.round(MAX_DIRECT_SHARE_BYTES / (1024 * 1024))} MB direct browser sharing limit.`,
      detail: 'Please download the file or send a secure NexaVault share link.',
    };
  }

  try {
    const fileObj = await fetchAuthorizedFile(file);

    if (typeof navigator.canShare !== 'function' || !navigator.canShare({ files: [fileObj] })) {
      return {
        status: 'fallback',
        message: 'This browser does not support sharing this file type directly.',
        detail: 'Download the file and attach it manually, or share a secure link.',
      };
    }

    await navigator.share({
      files: [fileObj],
      title: file.name,
      text: `Shared from NexaVault: ${file.name}`,
    });

    return {
      status: 'shared',
      message: `"${file.name}" was handed off to your selected app.`,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        status: 'cancelled',
        message: 'Sharing was cancelled.',
      };
    }
    if (err?.name === 'NotAllowedError' || err?.name === 'TypeError') {
      return {
        status: 'fallback',
        message: 'Direct file sharing was blocked or unsupported by this browser.',
        detail: 'Download the file and attach it manually, or share a secure link.',
      };
    }
    return {
      status: 'error',
      message: err?.message || 'Unable to share this file.',
    };
  }
}

/**
 * WhatsApp Sharing Workflow:
 * - Option A: Native Web Share API with actual File attachment (works on mobile & supported desktop OSes)
 * - Option B/C: Fallback when native file sharing is unsupported (downloads file or shares secure link via wa.me)
 */
export async function shareToWhatsApp(file: ShareableFileMeta): Promise<ExternalShareResult> {
  const { hasShareApi, canShareFiles } = detectNativeFileShareSupport();
  if (hasShareApi && canShareFiles && (!file.size || file.size <= MAX_DIRECT_SHARE_BYTES)) {
    const nativeRes = await shareFileNatively(file);
    if (nativeRes.status === 'shared' || nativeRes.status === 'cancelled' || nativeRes.status === 'error') {
      return nativeRes;
    }
  }

  return {
    status: 'fallback',
    message: 'Direct file attachment to WhatsApp is not exposed by this browser.',
    detail: 'Download the file to attach it manually in WhatsApp, or send a secure NexaVault share link.',
  };
}

/**
 * Open WhatsApp / WhatsApp Web with a prepared text + secure link message.
 */
export function openWhatsAppWithLink(filename: string, shareUrl: string): void {
  const text = `Sharing "${filename}" via NexaVault:\n${shareUrl}`;
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Copy text content of a supported text/code document to the OS clipboard.
 */
export async function copyTextFileContent(file: ShareableFileMeta): Promise<ExternalShareResult> {
  if (!isTextCopyable(file)) {
    return { status: 'error', message: 'Text clipboard copy is only supported for text and code files.' };
  }
  if (file.size && file.size > MAX_TEXT_CLIPBOARD_BYTES) {
    return { status: 'error', message: 'File is too large to copy as plain text (max 2 MB).' };
  }
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return { status: 'error', message: 'System clipboard API is unavailable in this browser context.' };
  }

  try {
    const res = await fetch(`/api/files/${encodeURIComponent(file.id)}/preview?type=full`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to retrieve file text.');
    const text = await res.text();
    await navigator.clipboard.writeText(text);
    return {
      status: 'copied',
      message: `Text content of "${file.name}" copied to system clipboard.`,
    };
  } catch (err: any) {
    return {
      status: 'error',
      message: err?.message || 'Failed to copy text content.',
    };
  }
}

/**
 * Copy an image file to the OS clipboard as PNG via ClipboardItem (supported on Chrome, Edge, Safari).
 */
export async function copyImageToSystemClipboard(file: ShareableFileMeta): Promise<ExternalShareResult> {
  if (!isImageCopyable(file)) {
    return { status: 'error', message: 'Image clipboard copy is only supported for image files.' };
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return {
      status: 'fallback',
      message: 'Image clipboard copy is not supported in this browser. Use Download or Share instead.',
    };
  }

  try {
    const fileObj = await fetchAuthorizedFile(file);
    let pngBlob: Blob = fileObj;

    if (fileObj.type !== 'image/png') {
      const bitmap = await createImageBitmap(fileObj);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(bitmap, 0, 0);
      pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG conversion failed'))), 'image/png');
      });
    }

    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return {
      status: 'copied',
      message: `Image "${file.name}" copied to system clipboard. You can paste it directly into WhatsApp.`,
    };
  } catch (err: any) {
    return {
      status: 'error',
      message: err?.message || 'Failed to copy image to clipboard.',
    };
  }
}
