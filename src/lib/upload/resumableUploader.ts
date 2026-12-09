export type UploadErrorCode =
  | 'OFFLINE'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_FILE'
  | 'CANCELLED'
  | 'PAUSED'
  | 'NETWORK_INTERRUPTED'
  | 'STORAGE_UNAVAILABLE'
  | 'STORAGE_CORS_BLOCKED';

export interface UploadProgressSnapshot {
  uploadedBytes: number;
  totalBytes: number;
  progress: number;
  speedBps: number;
  etaSeconds: number | null;
  status: 'queued' | 'uploading' | 'paused' | 'processing' | 'completed' | 'error' | 'cancelled';
  error?: string;
  errorCode?: UploadErrorCode;
  retryable?: boolean;
}

export interface PersistedUploadSession {
  fingerprint: string;
  sessionId: string;
  uploadId: string;
  key: string;
  folderId: string | null;
  chunkSize: number;
  totalChunks: number;
  createdAt: number;
}

const STORAGE_KEY = 'nexavault_resumable_uploads_v1';
const SMALL_DIRECT_THRESHOLD = 3.5 * 1024 * 1024; // 3.5 MiB (within Vercel 4.5 MB limit)
const MULTIPART_THRESHOLD = 25 * 1024 * 1024; // 25 MiB (single direct B2 PUT up to 25 MiB)
const MAX_CHUNK_CONCURRENCY = 6; // Saturate browser HTTP connections per origin
const MAX_RETRY_ATTEMPTS = 3;

function getFingerprint(file: File, targetName: string, folderId: string | null): string {
  return `${targetName}::${file.size}::${file.lastModified}::${folderId || 'root'}`;
}

function loadPersistedSessions(): Record<string, PersistedUploadSession> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PersistedUploadSession>;
    const now = Date.now();
    const cleaned: Record<string, PersistedUploadSession> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && now - v.createdAt < 23 * 60 * 60 * 1000) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function savePersistedSession(session: PersistedUploadSession) {
  if (typeof window === 'undefined') return;
  try {
    const all = loadPersistedSessions();
    all[session.fingerprint] = session;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

function removePersistedSession(fingerprint: string) {
  if (typeof window === 'undefined') return;
  try {
    const all = loadPersistedSessions();
    delete all[fingerprint];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

export function classifyHttpError(status: number, serverMessage?: string): {
  code: UploadErrorCode;
  message: string;
  retryable: boolean;
} {
  const msg = serverMessage?.trim();
  switch (status) {
    case 400:
      return { code: 'INVALID_FILE', message: msg || 'Invalid upload request (400)', retryable: false };
    case 401:
      return { code: 'UNAUTHORIZED', message: msg || 'Session expired — please sign in again (401)', retryable: false };
    case 403:
      return { code: 'FORBIDDEN', message: msg || 'Permission denied for target folder (403)', retryable: false };
    case 404:
      return { code: 'NOT_FOUND', message: msg || 'Upload endpoint or session not found (404)', retryable: false };
    case 408:
      return { code: 'TIMEOUT', message: msg || 'Upload request timed out (408)', retryable: true };
    case 410:
      return { code: 'NOT_FOUND', message: msg || 'Upload session expired — please retry (410)', retryable: false };
    case 413:
      return {
        code: 'PAYLOAD_TOO_LARGE',
        message: msg || 'Request payload too large for direct endpoint (413)',
        retryable: false,
      };
    case 429:
      return { code: 'RATE_LIMITED', message: msg || 'Too many upload requests — retrying shortly (429)', retryable: true };
    case 502:
    case 503:
    case 504:
      return {
        code: 'STORAGE_UNAVAILABLE',
        message: msg || `Storage service temporarily unavailable (${status})`,
        retryable: true,
      };
    default:
      if (status >= 500) {
        return { code: 'SERVER_ERROR', message: msg || `Server error during upload (${status})`, retryable: true };
      }
      return { code: 'SERVER_ERROR', message: msg || `Upload failed (${status})`, retryable: false };
  }
}

export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '0 B/s';
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return 'Calculating...';
  if (seconds < 2) return '1 second';
  if (seconds < 60) return `${Math.ceil(seconds)} seconds`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export class UploadController {
  private activeXhrs = new Set<XMLHttpRequest>();
  private paused = false;
  private cancelled = false;
  private sessionInfo: { sessionId?: string; uploadId?: string; key?: string } = {};

  pause() {
    if (this.cancelled) return;
    this.paused = true;
    for (const xhr of this.activeXhrs) {
      xhr.abort();
    }
    this.activeXhrs.clear();
  }

  async cancel() {
    this.cancelled = true;
    this.paused = false;
    for (const xhr of this.activeXhrs) {
      xhr.abort();
    }
    this.activeXhrs.clear();
    if (this.sessionInfo.sessionId) {
      await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ABORT_MULTIPART',
          sessionId: this.sessionInfo.sessionId,
          uploadId: this.sessionInfo.uploadId,
          key: this.sessionInfo.key,
        }),
      }).catch(() => {});
    }
  }

  isPaused() {
    return this.paused;
  }

  isCancelled() {
    return this.cancelled;
  }

  setSession(info: { sessionId?: string; uploadId?: string; key?: string }) {
    this.sessionInfo = info;
  }

  trackXhr(xhr: XMLHttpRequest) {
    this.activeXhrs.add(xhr);
    return () => {
      this.activeXhrs.delete(xhr);
    };
  }
}

function uploadXhr(params: {
  method: 'POST' | 'PUT';
  url: string;
  body: Document | XMLHttpRequestBodyInit;
  controller: UploadController;
  timeoutMs?: number;
  onProgress?: (loaded: number) => void;
}): Promise<{ status: number; responseText: string; etag: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const untrack = params.controller.trackXhr(xhr);
    xhr.timeout = params.timeoutMs ?? 120_000;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && params.onProgress) {
        params.onProgress(e.loaded);
      }
    };

    xhr.onload = () => {
      untrack();
      const rawEtag = xhr.getResponseHeader('ETag');
      resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        etag: rawEtag ? rawEtag.replace(/"/g, '') : null,
      });
    };

    xhr.onerror = async () => {
      untrack();
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (offline) {
        reject({
          code: 'OFFLINE',
          message: 'Device is offline — waiting for connection',
          retryable: true,
        });
        return;
      }

      // If this was a cross-origin PUT to cloud storage, check /api/health to distinguish
      // CORS rejection (403 preflight at 0 B) from an actual network drop.
      const isCrossOrigin =
        params.url.startsWith('http://') || params.url.startsWith('https://');
      if (isCrossOrigin && !params.url.startsWith(window.location.origin)) {
        try {
          const healthRes = await fetch('/api/health', { cache: 'no-store' });
          if (healthRes.ok) {
            reject({
              code: 'STORAGE_CORS_BLOCKED',
              message:
                'Cloud storage bucket blocked direct upload (CORS). Enable S3 CORS (PUT/GET/HEAD + Expose ETag) on your bucket.',
              retryable: false,
            });
            return;
          }
        } catch {}
      }

      reject({
        code: 'NETWORK_INTERRUPTED',
        message: 'Network connection interrupted during upload',
        retryable: true,
      });
    };

    xhr.ontimeout = () => {
      untrack();
      reject({
        code: 'TIMEOUT',
        message: 'Chunk upload timed out',
        retryable: true,
      });
    };

    xhr.onabort = () => {
      untrack();
      if (params.controller.isCancelled()) {
        reject({ code: 'CANCELLED', message: 'Cancelled', retryable: false });
      } else if (params.controller.isPaused()) {
        reject({ code: 'PAUSED', message: 'Paused', retryable: false });
      } else {
        reject({ code: 'CANCELLED', message: 'Aborted', retryable: false });
      }
    };

    xhr.open(params.method, params.url);
    xhr.send(params.body);
  });
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function runResumableUpload(params: {
  file: File;
  targetName: string;
  folderId: string | null;
  controller: UploadController;
  onUpdate: (snap: UploadProgressSnapshot) => void;
}): Promise<{ ok: boolean; offlineQueued?: boolean; errorCode?: UploadErrorCode; errorMessage?: string }> {
  const { file, targetName, folderId, controller, onUpdate } = params;
  const totalBytes = file.size;
  const startTime = Date.now();
  let lastReportTime = startTime;
  let lastReportedBytes = 0;
  let smoothedSpeed = 0;

  const emitProgress = (
    uploadedBytes: number,
    status: UploadProgressSnapshot['status'],
    extra?: Partial<UploadProgressSnapshot>
  ) => {
    const now = Date.now();
    const dt = (now - lastReportTime) / 1000;
    if (dt >= 0.25 || uploadedBytes === totalBytes) {
      const instSpeed = dt > 0 ? Math.max(0, (uploadedBytes - lastReportedBytes) / dt) : smoothedSpeed;
      smoothedSpeed = smoothedSpeed > 0 ? smoothedSpeed * 0.65 + instSpeed * 0.35 : instSpeed;
      lastReportTime = now;
      lastReportedBytes = uploadedBytes;
    }
    const remaining = Math.max(0, totalBytes - uploadedBytes);
    const etaSeconds = smoothedSpeed > 100 ? remaining / smoothedSpeed : null;
    const progress = totalBytes > 0 ? Math.min(status === 'completed' ? 100 : 99, Math.round((uploadedBytes / totalBytes) * 100)) : 100;

    onUpdate({
      uploadedBytes,
      totalBytes,
      progress,
      speedBps: smoothedSpeed,
      etaSeconds,
      status,
      ...extra,
    });
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    onUpdate({
      uploadedBytes: 0,
      totalBytes,
      progress: 0,
      speedBps: 0,
      etaSeconds: null,
      status: 'error',
      error: 'You are offline — upload will resume when connected',
      errorCode: 'OFFLINE',
      retryable: true,
    });
    return { ok: false, offlineQueued: file.size <= SMALL_DIRECT_THRESHOLD, errorCode: 'OFFLINE' };
  }

  // 1) Small file fast path (<= 3.5 MiB) via /api/files/upload
  if (totalBytes <= SMALL_DIRECT_THRESHOLD) {
    try {
      const formData = new FormData();
      formData.append('file', file, targetName);
      if (folderId) formData.append('folderId', folderId);

      const res = await uploadXhr({
        method: 'POST',
        url: '/api/files/upload',
        body: formData,
        controller,
        onProgress: (loaded) => {
          emitProgress(Math.min(loaded, totalBytes), loaded >= totalBytes ? 'processing' : 'uploading');
        },
      });

      if (res.status >= 200 && res.status < 300) {
        emitProgress(totalBytes, 'completed', { progress: 100, etaSeconds: 0 });
        return { ok: true };
      }

      let serverMsg: string | undefined;
      try {
        serverMsg = JSON.parse(res.responseText)?.error;
      } catch {}
      const classified = classifyHttpError(res.status, serverMsg);
      onUpdate({
        uploadedBytes: 0,
        totalBytes,
        progress: 0,
        speedBps: 0,
        etaSeconds: null,
        status: 'error',
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
      });
      return { ok: false, errorCode: classified.code, errorMessage: classified.message };
    } catch (err: any) {
      if (err?.code === 'PAUSED' || err?.code === 'CANCELLED') {
        onUpdate({
          uploadedBytes: 0,
          totalBytes,
          progress: 0,
          speedBps: 0,
          etaSeconds: null,
          status: err.code === 'PAUSED' ? 'paused' : 'cancelled',
          error: err.message,
          errorCode: err.code,
        });
        return { ok: false, errorCode: err.code };
      }
      onUpdate({
        uploadedBytes: 0,
        totalBytes,
        progress: 0,
        speedBps: 0,
        etaSeconds: null,
        status: 'error',
        error: err?.message || 'Network interruption during upload',
        errorCode: err?.code || 'NETWORK_INTERRUPTED',
        retryable: true,
      });
      return { ok: false, offlineQueued: err?.code === 'OFFLINE', errorCode: err?.code || 'NETWORK_INTERRUPTED' };
    }
  }

  // 2) Medium file direct presigned PUT (3.5 MiB - 5 MiB)
  if (totalBytes <= MULTIPART_THRESHOLD) {
    try {
      const initRes = await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SINGLE_PRESIGNED_URL',
          filename: targetName,
          mimeType: file.type || 'application/octet-stream',
          size: totalBytes,
          folderId,
        }),
      });
      const initData = await initRes.json().catch(() => ({}));
      if (!initRes.ok) {
        const classified = classifyHttpError(initRes.status, initData.error);
        onUpdate({
          uploadedBytes: 0,
          totalBytes,
          progress: 0,
          speedBps: 0,
          etaSeconds: null,
          status: 'error',
          error: classified.message,
          errorCode: classified.code,
          retryable: classified.retryable,
        });
        return { ok: false, errorCode: classified.code, errorMessage: classified.message };
      }

      controller.setSession({ sessionId: initData.sessionId, uploadId: initData.uploadId, key: initData.key });

      const putRes = await uploadXhr({
        method: 'PUT',
        url: initData.signedUrl,
        body: file,
        controller,
        onProgress: (loaded) => {
          emitProgress(Math.min(loaded, totalBytes), loaded >= totalBytes ? 'processing' : 'uploading');
        },
      });

      if (putRes.status < 200 || putRes.status >= 300) {
        const classified = classifyHttpError(putRes.status);
        onUpdate({
          uploadedBytes: 0,
          totalBytes,
          progress: 0,
          speedBps: 0,
          etaSeconds: null,
          status: 'error',
          error: classified.message,
          errorCode: classified.code,
          retryable: classified.retryable,
        });
        return { ok: false, errorCode: classified.code, errorMessage: classified.message };
      }

      emitProgress(totalBytes, 'processing');
      const compRes = await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COMPLETE_SINGLE',
          sessionId: initData.sessionId,
        }),
      });
      const compData = await compRes.json().catch(() => ({}));
      if (!compRes.ok) {
        const classified = classifyHttpError(compRes.status, compData.error);
        onUpdate({
          uploadedBytes: totalBytes,
          totalBytes,
          progress: 99,
          speedBps: 0,
          etaSeconds: null,
          status: 'error',
          error: classified.message,
          errorCode: classified.code,
          retryable: classified.retryable,
        });
        return { ok: false, errorCode: classified.code };
      }

      emitProgress(totalBytes, 'completed', { progress: 100, etaSeconds: 0 });
      return { ok: true };
    } catch (err: any) {
      if (err?.code === 'PAUSED' || err?.code === 'CANCELLED') {
        onUpdate({
          uploadedBytes: 0,
          totalBytes,
          progress: 0,
          speedBps: 0,
          etaSeconds: null,
          status: err.code === 'PAUSED' ? 'paused' : 'cancelled',
          error: err.message,
          errorCode: err.code,
        });
        return { ok: false, errorCode: err.code };
      }
      onUpdate({
        uploadedBytes: 0,
        totalBytes,
        progress: 0,
        speedBps: 0,
        etaSeconds: null,
        status: 'error',
        error: err?.message || 'Upload interrupted',
        errorCode: err?.code || 'NETWORK_INTERRUPTED',
        retryable: true,
      });
      return { ok: false, errorCode: err?.code || 'NETWORK_INTERRUPTED' };
    }
  }

  // 3) Large file Resumable Multipart Upload (> 5 MiB)
  const fingerprint = getFingerprint(file, targetName, folderId);
  const persisted = loadPersistedSessions()[fingerprint];

  let sessionId = '';
  let uploadId = '';
  let key = '';
  let chunkSize = MULTIPART_THRESHOLD;
  let totalChunks = 1;
  const completedPartsMap = new Map<number, string>();

  try {
    // Check if an existing persisted session can be resumed
    if (persisted) {
      const statusRes = await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'GET_SESSION_STATUS', sessionId: persisted.sessionId }),
      });
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData.status === 'IN_PROGRESS') {
          sessionId = persisted.sessionId;
          uploadId = statusData.uploadId;
          key = statusData.key;
          chunkSize = statusData.chunkSize;
          totalChunks = statusData.totalChunks;
          for (const p of statusData.completedChunks || []) {
            completedPartsMap.set(p.PartNumber, p.ETag);
          }
        } else {
          removePersistedSession(fingerprint);
        }
      } else {
        removePersistedSession(fingerprint);
      }
    }

    // Initialize new multipart upload session if none resumed
    if (!sessionId) {
      const initRes = await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'INIT_MULTIPART',
          filename: targetName,
          mimeType: file.type || 'application/octet-stream',
          size: totalBytes,
          folderId,
        }),
      });
      const initData = await initRes.json().catch(() => ({}));
      if (!initRes.ok) {
        const classified = classifyHttpError(initRes.status, initData.error);
        onUpdate({
          uploadedBytes: 0,
          totalBytes,
          progress: 0,
          speedBps: 0,
          etaSeconds: null,
          status: 'error',
          error: classified.message,
          errorCode: classified.code,
          retryable: classified.retryable,
        });
        return { ok: false, errorCode: classified.code, errorMessage: classified.message };
      }

      sessionId = initData.sessionId;
      uploadId = initData.uploadId;
      key = initData.key;
      chunkSize = initData.chunkSize;
      totalChunks = initData.totalChunks;

      savePersistedSession({
        fingerprint,
        sessionId,
        uploadId,
        key,
        folderId,
        chunkSize,
        totalChunks,
        createdAt: Date.now(),
      });
    }

    controller.setSession({ sessionId, uploadId, key });

    const chunkBytes = (partNumber: number) => {
      const start = (partNumber - 1) * chunkSize;
      const end = Math.min(totalBytes, partNumber * chunkSize);
      return end - start;
    };

    const inFlightBytes = new Map<number, number>();
    const computeUploadedBytes = () => {
      let sum = 0;
      for (const partNum of completedPartsMap.keys()) {
        sum += chunkBytes(partNum);
      }
      for (const [partNum, loaded] of inFlightBytes.entries()) {
        if (!completedPartsMap.has(partNum)) {
          sum += Math.min(loaded, chunkBytes(partNum));
        }
      }
      return Math.min(totalBytes, sum);
    };

    emitProgress(computeUploadedBytes(), 'uploading');

    const pendingPartNumbers: number[] = [];
    for (let i = 1; i <= totalChunks; i++) {
      if (!completedPartsMap.has(i)) {
        pendingPartNumbers.push(i);
      }
    }

    // Fetch presigned URLs in batches of 50
    const urlMap = new Map<number, string>();
    for (let i = 0; i < pendingPartNumbers.length; i += 50) {
      const batch = pendingPartNumbers.slice(i, i + 50);
      const urlRes = await fetch('/api/files/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GET_PART_URLS',
          sessionId,
          partNumbers: batch,
        }),
      });
      if (!urlRes.ok) {
        const errBody = await urlRes.json().catch(() => ({}));
        const classified = classifyHttpError(urlRes.status, errBody.error);
        throw { code: classified.code, message: classified.message, retryable: classified.retryable };
      }
      const { urls } = await urlRes.json();
      for (const item of urls || []) {
        urlMap.set(item.partNumber, item.signedUrl);
      }
    }

    let nextIdx = 0;
    let fatalError: any = null;

    const uploadWorker = async () => {
      while (!fatalError && !controller.isPaused() && !controller.isCancelled()) {
        const currentIdx = nextIdx++;
        if (currentIdx >= pendingPartNumbers.length) break;

        const partNumber = pendingPartNumbers[currentIdx];
        const start = (partNumber - 1) * chunkSize;
        const end = Math.min(totalBytes, partNumber * chunkSize);
        const chunkBlob = file.slice(start, end);
        const partUrl = urlMap.get(partNumber);
        if (!partUrl) {
          fatalError = { code: 'SERVER_ERROR', message: `Missing URL for chunk ${partNumber}`, retryable: true };
          break;
        }

        let attempt = 0;
        let uploaded = false;

        while (attempt < MAX_RETRY_ATTEMPTS && !uploaded && !controller.isPaused() && !controller.isCancelled()) {
          attempt++;
          try {
            const putRes = await uploadXhr({
              method: 'PUT',
              url: partUrl,
              body: chunkBlob,
              controller,
              timeoutMs: 180_000,
              onProgress: (loaded) => {
                inFlightBytes.set(partNumber, loaded);
                emitProgress(computeUploadedBytes(), 'uploading');
              },
            });

            if (putRes.status >= 200 && putRes.status < 300) {
              let etag = putRes.etag;
              if (!etag) {
                try {
                  etag = JSON.parse(putRes.responseText)?.ETag || null;
                } catch {}
              }
              etag = etag || `etag_${partNumber}`;
              inFlightBytes.delete(partNumber);
              completedPartsMap.set(partNumber, etag);

              // Persist completed chunk state asynchronously without blocking next chunk
              void fetch('/api/files/upload/presign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'MARK_PART_COMPLETE',
                  sessionId,
                  partNumber,
                  etag,
                }),
              }).catch(() => {});

              emitProgress(computeUploadedBytes(), 'uploading');
              uploaded = true;
            } else {
              const classified = classifyHttpError(putRes.status);
              if (!classified.retryable || attempt >= MAX_RETRY_ATTEMPTS) {
                fatalError = classified;
                break;
              }
              await sleep(1000 * Math.pow(2, attempt - 1));
            }
          } catch (err: any) {
            inFlightBytes.delete(partNumber);
            if (err?.code === 'PAUSED' || err?.code === 'CANCELLED') {
              fatalError = err;
              break;
            }
            if (!err?.retryable || attempt >= MAX_RETRY_ATTEMPTS) {
              fatalError = err;
              break;
            }
            await sleep(1000 * Math.pow(2, attempt - 1));
          }
        }
      }
    };

    const workers = Array.from({ length: Math.min(MAX_CHUNK_CONCURRENCY, pendingPartNumbers.length || 1) }, () =>
      uploadWorker()
    );
    await Promise.all(workers);

    if (controller.isCancelled()) {
      removePersistedSession(fingerprint);
      onUpdate({
        uploadedBytes: computeUploadedBytes(),
        totalBytes,
        progress: Math.round((computeUploadedBytes() / totalBytes) * 100),
        speedBps: 0,
        etaSeconds: null,
        status: 'cancelled',
        error: 'Cancelled',
        errorCode: 'CANCELLED',
      });
      return { ok: false, errorCode: 'CANCELLED' };
    }

    if (controller.isPaused()) {
      const doneBytes = computeUploadedBytes();
      onUpdate({
        uploadedBytes: doneBytes,
        totalBytes,
        progress: Math.round((doneBytes / totalBytes) * 100),
        speedBps: 0,
        etaSeconds: null,
        status: 'paused',
        error: 'Paused — click Resume to continue',
        errorCode: 'PAUSED',
      });
      return { ok: false, errorCode: 'PAUSED' };
    }

    if (fatalError) {
      const doneBytes = computeUploadedBytes();
      onUpdate({
        uploadedBytes: doneBytes,
        totalBytes,
        progress: Math.round((doneBytes / totalBytes) * 100),
        speedBps: 0,
        etaSeconds: null,
        status: 'error',
        error: fatalError.message || 'Chunk upload failed',
        errorCode: fatalError.code || 'NETWORK_INTERRUPTED',
        retryable: fatalError.retryable ?? true,
      });
      return { ok: false, errorCode: fatalError.code, errorMessage: fatalError.message };
    }

    // Complete multipart upload
    emitProgress(totalBytes, 'processing');
    const parts = Array.from(completedPartsMap.entries())
      .map(([PartNumber, ETag]) => ({ PartNumber, ETag }))
      .sort((a, b) => a.PartNumber - b.PartNumber);

    const completeRes = await fetch('/api/files/upload/presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'COMPLETE_MULTIPART',
        sessionId,
        uploadId,
        key,
        parts,
      }),
    });

    const completeData = await completeRes.json().catch(() => ({}));
    if (!completeRes.ok) {
      const classified = classifyHttpError(completeRes.status, completeData.error);
      onUpdate({
        uploadedBytes: totalBytes,
        totalBytes,
        progress: 99,
        speedBps: 0,
        etaSeconds: null,
        status: 'error',
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
      });
      return { ok: false, errorCode: classified.code, errorMessage: classified.message };
    }

    removePersistedSession(fingerprint);
    emitProgress(totalBytes, 'completed', { progress: 100, etaSeconds: 0 });
    return { ok: true };
  } catch (err: any) {
    onUpdate({
      uploadedBytes: 0,
      totalBytes,
      progress: 0,
      speedBps: 0,
      etaSeconds: null,
      status: 'error',
      error: err?.message || 'Upload failed',
      errorCode: err?.code || 'SERVER_ERROR',
      retryable: err?.retryable ?? true,
    });
    return { ok: false, errorCode: err?.code, errorMessage: err?.message };
  }
}
