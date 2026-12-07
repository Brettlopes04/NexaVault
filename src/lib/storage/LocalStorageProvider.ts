import fs from 'fs/promises';
import { existsSync, createReadStream } from 'fs';
import path from 'path';
import { StorageProvider, MultipartPart, ObjectMetadata } from './StorageProvider';

export function getLocalStorageBaseDir(): string {
  const configured =
    process.env.LOCAL_STORAGE_DIR ||
    (process.env.VERCEL ? '/tmp/nexavault-uploads' : './uploads');
  return path.resolve(/*turbopackIgnore: true*/ configured);
}

export class LocalStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir
      ? path.resolve(/*turbopackIgnore: true*/ baseDir)
      : getLocalStorageBaseDir();
  }

  private async ensureBaseDir() {
    if (!existsSync(this.baseDir)) {
      await fs.mkdir(this.baseDir, { recursive: true });
    }
  }

  private getFilePath(key: string): string {
    const safeKey = path.normalize(key).replace(/^(\.\.[\/\\])+/, '');
    return path.join(this.baseDir, safeKey);
  }

  async upload(key: string, buffer: Buffer, _mimeType: string): Promise<void> {
    const filePath = this.getFilePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  async download(key: string): Promise<Buffer> {
    const filePath = this.getFilePath(key);
    return await fs.readFile(filePath);
  }

  async delete(key: string): Promise<void> {
    const filePath = this.getFilePath(key);
    if (existsSync(filePath)) {
      await fs.unlink(filePath);
    }
  }

  async copy(sourceKey: string, destKey: string): Promise<void> {
    const srcPath = this.getFilePath(sourceKey);
    const destPath = this.getFilePath(destKey);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.copyFile(srcPath, destPath);
  }

  async move(sourceKey: string, destKey: string): Promise<void> {
    const srcPath = this.getFilePath(sourceKey);
    const destPath = this.getFilePath(destKey);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.rename(srcPath, destPath);
  }

  async getSignedUrl(key: string, operation: 'read' | 'write', expiresInSeconds: number = 3600): Promise<string> {
    // For local storage, route via internal API endpoint `/api/storage/local`
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3005';
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return `${baseUrl}/api/storage/local?key=${encodeURIComponent(key)}&op=${operation}&expires=${expires}`;
  }

  async createMultipartUpload(key: string, _mimeType: string): Promise<{ uploadId: string; key: string }> {
    const uploadId = `local_mp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const tempDir = path.join(this.baseDir, '.temp_multipart', uploadId);
    await fs.mkdir(tempDir, { recursive: true });
    return { uploadId, key };
  }

  async getSignedPartUrl(key: string, uploadId: string, partNumber: number): Promise<string> {
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3005';
    return `${baseUrl}/api/storage/local/part?key=${encodeURIComponent(key)}&uploadId=${uploadId}&partNumber=${partNumber}`;
  }

  async completeMultipartUpload(key: string, uploadId: string, parts: MultipartPart[]): Promise<void> {
    const tempDir = path.join(this.baseDir, '.temp_multipart', uploadId);
    const filePath = this.getFilePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    // Sort parts by part number
    const sortedParts = parts.sort((a, b) => a.PartNumber - b.PartNumber);
    const targetHandle = await fs.open(filePath, 'w');

    try {
      for (const part of sortedParts) {
        const partPath = path.join(tempDir, `part_${part.PartNumber}`);
        if (existsSync(partPath)) {
          const partBuffer = await fs.readFile(partPath);
          await targetHandle.write(partBuffer);
        }
      }
    } finally {
      await targetHandle.close();
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  async abortMultipartUpload(_key: string, uploadId: string): Promise<void> {
    const tempDir = path.join(this.baseDir, '.temp_multipart', uploadId);
    if (existsSync(tempDir)) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  async exists(key: string): Promise<boolean> {
    const filePath = this.getFilePath(key);
    return existsSync(filePath);
  }

  async getMetadata(key: string): Promise<ObjectMetadata> {
    const filePath = this.getFilePath(key);
    const stat = await fs.stat(filePath);
    return {
      size: stat.size,
      updatedAt: stat.mtime,
    };
  }
}
