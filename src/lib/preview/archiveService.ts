import zlib from 'zlib';
import { StorageProvider } from '@/lib/storage/StorageProvider';

export interface ArchiveEntry {
  path: string;
  name: string;
  parentPath: string;
  extension: string;
  isDirectory: boolean;
  size: number;
  compressedSize: number;
  compressionMethod: number;
  encrypted: boolean;
  modifiedAt: string | null;
  localHeaderOffset?: number;
}

export interface ArchiveListing {
  format: 'zip' | 'tar' | 'tar.gz' | 'gz';
  totalSize: number;
  totalFiles: number;
  totalFolders: number;
  totalUncompressedSize: number;
  hasEncryptedEntries: boolean;
  entries: ArchiveEntry[];
}

export class ArchiveError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MAX_ENTRIES = 10_000;
const MAX_DEPTH = 32;
const MAX_CD_BYTES = 32 * 1024 * 1024; // 32 MiB max Central Directory read
const MAX_ENTRY_EXTRACT_BYTES = 100 * 1024 * 1024; // 100 MiB max single-entry extract
const MAX_COMPRESSION_RATIO = 200;
const MAX_TAR_GZ_ARCHIVE_BYTES = 50 * 1024 * 1024; // 50 MiB max for full-stream tar/gz
const MAX_CACHE_ITEMS = 40;
const CACHE_TTL_MS = 10 * 60 * 1000;

const listingCache = new Map<string, { expiresAt: number; data: ArchiveListing }>();

function getCachedListing(key: string): ArchiveListing | null {
  const hit = listingCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    listingCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCachedListing(key: string, data: ArchiveListing) {
  if (listingCache.size >= MAX_CACHE_ITEMS) {
    const firstKey = listingCache.keys().next().value;
    if (firstKey) listingCache.delete(firstKey);
  }
  listingCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

export function sanitizeArchivePath(raw: string): string | null {
  if (!raw || raw.includes('\0')) return null;
  const normalized = raw
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:/, '')
    .replace(/^\/+/, '');
  const parts = normalized.split('/').filter((p) => p !== '' && p !== '.');
  if (parts.length === 0) return null;
  if (parts.some((p) => p === '..')) return null;
  if (parts.length > MAX_DEPTH) return null;
  return parts.join('/');
}

function decodeDosDateTime(dosTime: number, dosDate: number): string | null {
  if (!dosDate) return null;
  const year = ((dosDate >> 9) & 0x7f) + 1980;
  const month = ((dosDate >> 5) & 0x0f) - 1;
  const day = dosDate & 0x1f;
  const hours = (dosTime >> 11) & 0x1f;
  const minutes = (dosTime >> 5) & 0x3f;
  const seconds = (dosTime & 0x1f) * 2;
  const d = new Date(Date.UTC(year, Math.max(0, month), Math.max(1, day), hours, minutes, seconds));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function synthesizeParentFolders(entries: ArchiveEntry[]): ArchiveEntry[] {
  const seen = new Set(entries.map((e) => e.path));
  const synthetic: ArchiveEntry[] = [];

  for (const e of entries) {
    const parts = e.path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const dirPath = parts.slice(0, i).join('/');
      if (!seen.has(dirPath)) {
        seen.add(dirPath);
        const parentPath = i > 1 ? parts.slice(0, i - 1).join('/') : '';
        synthetic.push({
          path: dirPath,
          name: parts[i - 1],
          parentPath,
          extension: '',
          isDirectory: true,
          size: 0,
          compressedSize: 0,
          compressionMethod: 0,
          encrypted: false,
          modifiedAt: null,
        });
      }
    }
  }
  return [...entries, ...synthetic];
}

export async function inspectZipFromStorage(
  storage: StorageProvider,
  storageKey: string,
  totalSize: number,
  cacheKey?: string
): Promise<ArchiveListing> {
  if (cacheKey) {
    const cached = getCachedListing(cacheKey);
    if (cached) return cached;
  }

  if (totalSize < 22) {
    throw new ArchiveError('CORRUPTED', 'File is too small to be a valid ZIP archive.');
  }

  const tailSize = Math.min(totalSize, 65558);
  const tailStart = totalSize - tailSize;
  const tailBuf = await storage.readRange(storageKey, tailStart, totalSize - 1);

  // Locate End of Central Directory (0x06054b50) scanning backwards
  let eocdRel = -1;
  for (let i = tailBuf.length - 22; i >= 0; i--) {
    if (tailBuf.readUInt32LE(i) === 0x06054b50) {
      eocdRel = i;
      break;
    }
  }
  if (eocdRel === -1) {
    throw new ArchiveError('CORRUPTED', 'ZIP End of Central Directory signature not found. Archive may be corrupted.');
  }

  let cdSize = tailBuf.readUInt32LE(eocdRel + 12);
  let cdOffset = tailBuf.readUInt32LE(eocdRel + 16);
  let totalEntriesHint = tailBuf.readUInt16LE(eocdRel + 10);

  // Handle ZIP64 EOCD Locator if 32-bit markers are maxed out
  if (cdSize === 0xffffffff || cdOffset === 0xffffffff || totalEntriesHint === 0xffff) {
    const locOffsetInTail = eocdRel - 20;
    if (locOffsetInTail >= 0 && tailBuf.readUInt32LE(locOffsetInTail) === 0x07064b50) {
      const zip64EocdOffset = Number(tailBuf.readBigUInt64LE(locOffsetInTail + 8));
      const z64Buf = await storage.readRange(storageKey, zip64EocdOffset, zip64EocdOffset + 55);
      if (z64Buf.length >= 56 && z64Buf.readUInt32LE(0) === 0x06064b50) {
        totalEntriesHint = Number(z64Buf.readBigUInt64LE(32));
        cdSize = Number(z64Buf.readBigUInt64LE(40));
        cdOffset = Number(z64Buf.readBigUInt64LE(48));
      }
    }
  }

  if (cdSize > MAX_CD_BYTES || cdOffset + cdSize > totalSize) {
    throw new ArchiveError('CORRUPTED', 'ZIP Central Directory bounds are invalid or exceed safety limit.');
  }

  const cdBuf = await storage.readRange(storageKey, cdOffset, cdOffset + cdSize - 1);

  const rawEntries: ArchiveEntry[] = [];
  let pos = 0;
  let totalUncompressed = 0;
  let hasEncryptedEntries = false;

  while (pos + 46 <= cdBuf.length) {
    if (cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
    if (rawEntries.length >= MAX_ENTRIES) {
      throw new ArchiveError('ZIP_BOMB_DETECTED', `Archive exceeds maximum supported entry count (${MAX_ENTRIES}).`);
    }

    const flags = cdBuf.readUInt16LE(pos + 8);
    const method = cdBuf.readUInt16LE(pos + 10);
    const modTime = cdBuf.readUInt16LE(pos + 12);
    const modDate = cdBuf.readUInt16LE(pos + 14);
    let compSize = cdBuf.readUInt32LE(pos + 20);
    let uncompSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    let localOffset = cdBuf.readUInt32LE(pos + 42);

    const isUtf8 = (flags & 0x0800) !== 0;
    const encrypted = (flags & 0x0001) !== 0;
    if (encrypted) hasEncryptedEntries = true;

    const rawName = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString(isUtf8 ? 'utf8' : 'latin1');
    const extraBuf = cdBuf.subarray(pos + 46 + nameLen, pos + 46 + nameLen + extraLen);

    // Parse ZIP64 Extra Field (0x0001) if needed
    if (uncompSize === 0xffffffff || compSize === 0xffffffff || localOffset === 0xffffffff) {
      let ep = 0;
      while (ep + 4 <= extraBuf.length) {
        const headerId = extraBuf.readUInt16LE(ep);
        const dataSize = extraBuf.readUInt16LE(ep + 2);
        if (headerId === 0x0001) {
          let dp = ep + 4;
          if (uncompSize === 0xffffffff && dp + 8 <= ep + 4 + dataSize) {
            uncompSize = Number(extraBuf.readBigUInt64LE(dp));
            dp += 8;
          }
          if (compSize === 0xffffffff && dp + 8 <= ep + 4 + dataSize) {
            compSize = Number(extraBuf.readBigUInt64LE(dp));
            dp += 8;
          }
          if (localOffset === 0xffffffff && dp + 8 <= ep + 4 + dataSize) {
            localOffset = Number(extraBuf.readBigUInt64LE(dp));
          }
          break;
        }
        ep += 4 + dataSize;
      }
    }

    pos += 46 + nameLen + extraLen + commentLen;

    const isDir = rawName.endsWith('/') || rawName.endsWith('\\');
    const cleanPath = sanitizeArchivePath(rawName);
    if (!cleanPath) continue;

    if (compSize > 0 && uncompSize > 10 * 1024 * 1024 && uncompSize / compSize > MAX_COMPRESSION_RATIO) {
      throw new ArchiveError('ZIP_BOMB_DETECTED', `Suspicious compression ratio detected on "${cleanPath}".`);
    }

    totalUncompressed += uncompSize;
    const slashIdx = cleanPath.lastIndexOf('/');
    const name = slashIdx >= 0 ? cleanPath.slice(slashIdx + 1) : cleanPath;
    const parentPath = slashIdx >= 0 ? cleanPath.slice(0, slashIdx) : '';
    const dotIdx = name.lastIndexOf('.');
    const extension = !isDir && dotIdx > 0 ? name.slice(dotIdx + 1).toLowerCase() : '';

    rawEntries.push({
      path: cleanPath,
      name,
      parentPath,
      extension,
      isDirectory: isDir,
      size: isDir ? 0 : uncompSize,
      compressedSize: isDir ? 0 : compSize,
      compressionMethod: method,
      encrypted,
      modifiedAt: decodeDosDateTime(modTime, modDate),
      localHeaderOffset: localOffset,
    });
  }

  const allEntries = synthesizeParentFolders(rawEntries);
  const listing: ArchiveListing = {
    format: 'zip',
    totalSize,
    totalFiles: allEntries.filter((e) => !e.isDirectory).length,
    totalFolders: allEntries.filter((e) => e.isDirectory).length,
    totalUncompressedSize: totalUncompressed,
    hasEncryptedEntries,
    entries: allEntries,
  };

  if (cacheKey) setCachedListing(cacheKey, listing);
  return listing;
}

export async function extractZipEntryFromStorage(
  storage: StorageProvider,
  storageKey: string,
  entry: ArchiveEntry,
  maxBytes: number = MAX_ENTRY_EXTRACT_BYTES
): Promise<Buffer> {
  if (entry.isDirectory) {
    throw new ArchiveError('INVALID_ENTRY', 'Cannot extract a directory as a file buffer.');
  }
  if (entry.encrypted) {
    throw new ArchiveError(
      'ENCRYPTED',
      'This archive entry is password-encrypted. Please download the archive to decrypt locally.',
      422
    );
  }
  if (entry.size > maxBytes) {
    throw new ArchiveError(
      'ENTRY_TOO_LARGE',
      `Entry "${entry.name}" (${(entry.size / 1024 / 1024).toFixed(1)} MB) exceeds safe inline limit (${Math.round(maxBytes / 1024 / 1024)} MB). Download the archive directly.`,
      413
    );
  }
  if (entry.localHeaderOffset === undefined) {
    throw new ArchiveError('CORRUPTED', 'Missing local header offset for archive entry.');
  }

  const lfh = await storage.readRange(storageKey, entry.localHeaderOffset, entry.localHeaderOffset + 29);
  if (lfh.length < 30 || lfh.readUInt32LE(0) !== 0x04034b50) {
    throw new ArchiveError('CORRUPTED', 'Invalid ZIP local file header signature.');
  }

  const nameLen = lfh.readUInt16LE(26);
  const extraLen = lfh.readUInt16LE(28);
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;

  if (entry.compressedSize === 0) {
    return Buffer.alloc(0);
  }

  const compBuf = await storage.readRange(storageKey, dataStart, dataStart + entry.compressedSize - 1);

  if (entry.compressionMethod === 0) {
    return compBuf;
  }
  if (entry.compressionMethod === 8) {
    return zlib.inflateRawSync(compBuf, { maxOutputLength: maxBytes });
  }

  throw new ArchiveError(
    'UNSUPPORTED_COMPRESSION',
    `Unsupported ZIP compression method (${entry.compressionMethod}). Only Store and Deflate are supported.`,
    422
  );
}

function parseTarBuffer(tarBuf: Buffer, format: 'tar' | 'tar.gz', totalSize: number): {
  listing: ArchiveListing;
  buffers: Map<string, Buffer>;
} {
  const rawEntries: ArchiveEntry[] = [];
  const buffers = new Map<string, Buffer>();
  let offset = 0;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;

    const rawName = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const fullRaw = prefix ? `${prefix}/${rawName}` : rawName;
    const sizeOctal = header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const mtimeOctal = header.subarray(136, 148).toString('utf8').replace(/\0.*$/, '').trim();
    const typeFlag = header.subarray(156, 157).toString('utf8');

    const size = parseInt(sizeOctal || '0', 8) || 0;
    const mtimeSec = parseInt(mtimeOctal || '0', 8) || 0;
    const dataBlocks = Math.ceil(size / 512) * 512;

    const cleanPath = sanitizeArchivePath(fullRaw);
    const isDir = typeFlag === '5' || fullRaw.endsWith('/');

    if (cleanPath && (typeFlag === '0' || typeFlag === '\0' || typeFlag === '' || isDir)) {
      const slashIdx = cleanPath.lastIndexOf('/');
      const name = slashIdx >= 0 ? cleanPath.slice(slashIdx + 1) : cleanPath;
      const parentPath = slashIdx >= 0 ? cleanPath.slice(0, slashIdx) : '';
      const dotIdx = name.lastIndexOf('.');
      const extension = !isDir && dotIdx > 0 ? name.slice(dotIdx + 1).toLowerCase() : '';

      rawEntries.push({
        path: cleanPath,
        name,
        parentPath,
        extension,
        isDirectory: isDir,
        size: isDir ? 0 : size,
        compressedSize: isDir ? 0 : size,
        compressionMethod: 0,
        encrypted: false,
        modifiedAt: mtimeSec ? new Date(mtimeSec * 1000).toISOString() : null,
      });

      if (!isDir && size <= MAX_ENTRY_EXTRACT_BYTES) {
        buffers.set(cleanPath, tarBuf.subarray(offset + 512, offset + 512 + size));
      }
    }

    offset += 512 + dataBlocks;
  }

  const allEntries = synthesizeParentFolders(rawEntries);
  return {
    listing: {
      format,
      totalSize,
      totalFiles: allEntries.filter((e) => !e.isDirectory).length,
      totalFolders: allEntries.filter((e) => e.isDirectory).length,
      totalUncompressedSize: rawEntries.reduce((s, e) => s + e.size, 0),
      hasEncryptedEntries: false,
      entries: allEntries,
    },
    buffers,
  };
}

export async function inspectTarOrGzFromStorage(
  storage: StorageProvider,
  storageKey: string,
  ext: string,
  filename: string,
  totalSize: number
): Promise<{ listing: ArchiveListing; buffers: Map<string, Buffer> }> {
  if (totalSize > MAX_TAR_GZ_ARCHIVE_BYTES) {
    throw new ArchiveError(
      'ENTRY_TOO_LARGE',
      `TAR/GZ inline inspection is capped at ${Math.round(MAX_TAR_GZ_ARCHIVE_BYTES / 1024 / 1024)} MB. Download the archive directly.`,
      413
    );
  }
  const raw = await storage.download(storageKey);
  if (ext === 'tar') {
    return parseTarBuffer(raw, 'tar', totalSize);
  }
  const decompressed = zlib.gunzipSync(raw, { maxOutputLength: MAX_ENTRY_EXTRACT_BYTES });
  const isTarGz = ext === 'tgz' || filename.toLowerCase().endsWith('.tar.gz');
  if (isTarGz) {
    return parseTarBuffer(decompressed, 'tar.gz', totalSize);
  }
  // Single .gz file
  const innerName = filename.replace(/\.gz$/i, '') || 'extracted.bin';
  const dotIdx = innerName.lastIndexOf('.');
  const entry: ArchiveEntry = {
    path: innerName,
    name: innerName,
    parentPath: '',
    extension: dotIdx > 0 ? innerName.slice(dotIdx + 1).toLowerCase() : '',
    isDirectory: false,
    size: decompressed.length,
    compressedSize: totalSize,
    compressionMethod: 8,
    encrypted: false,
    modifiedAt: null,
  };
  const buffers = new Map<string, Buffer>([[innerName, decompressed]]);
  return {
    listing: {
      format: 'gz',
      totalSize,
      totalFiles: 1,
      totalFolders: 0,
      totalUncompressedSize: decompressed.length,
      hasEncryptedEntries: false,
      entries: [entry],
    },
    buffers,
  };
}
