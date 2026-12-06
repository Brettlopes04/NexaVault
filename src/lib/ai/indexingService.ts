/**
 * NexaVault AI Brain - Indexing Pipeline Service
 */

import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { extractDocumentText } from './textExtractor';
import { chunkDocumentPages } from './chunkingService';
import { generateEmbedding } from './embeddingService';

export class IndexingService {
  /**
   * Index a specific file for a user
   */
  static async indexFile(fileId: string, userId: string): Promise<boolean> {
    try {
      // 1. Fetch file record and verify ownership
      const file = await prisma.fileItem.findFirst({
        where: { id: fileId, userId, deletedAt: null },
        include: { physicalObject: true },
      });

      if (!file || !file.physicalObject) {
        throw new Error('File not found or inaccessible.');
      }

      // 2. Mark indexing as PROCESSING
      await prisma.brainDocumentIndex.upsert({
        where: { fileId },
        create: {
          fileId,
          userId,
          status: 'PROCESSING',
        },
        update: {
          status: 'PROCESSING',
          errorMessage: null,
        },
      });

      // 3. Download file content from storage provider
      const storage = getStorageProvider();
      const buffer = await storage.download(file.physicalObject.storageKey);

      // 4. Extract document pages
      const extraction = await extractDocumentText(buffer, file.extension, file.mimeType);

      if (!extraction.supported || extraction.pages.length === 0) {
        // Not a text/PDF document, mark COMPLETED with 0 chunks
        await prisma.brainDocumentIndex.upsert({
          where: { fileId },
          create: {
            fileId,
            userId,
            status: 'COMPLETED',
            pageCount: 0,
            chunkCount: 0,
            indexedAt: new Date(),
          },
          update: {
            status: 'COMPLETED',
            pageCount: 0,
            chunkCount: 0,
            errorMessage: extraction.supported ? 'No readable text found' : 'Unsupported format',
            indexedAt: new Date(),
          },
        });
        return true;
      }

      // 5. Chunk pages into semantic passages
      const chunks = chunkDocumentPages(extraction.pages);

      // Limit large documents to first 120 chunks to ensure reasonable resource usage
      const chunksToProcess = chunks.slice(0, 120);

      // 6. Delete old chunks for idempotency
      await prisma.documentChunk.deleteMany({
        where: { fileId },
      });

      // 7. Generate vector embeddings and persist in batches
      for (const chunk of chunksToProcess) {
        const embedding = await generateEmbedding(chunk.text);

        await prisma.documentChunk.create({
          data: {
            fileId,
            userId,
            chunkIndex: chunk.chunkIndex,
            pageNumber: chunk.pageNumber,
            text: chunk.text,
            embedding: JSON.stringify(embedding),
            tokenCount: chunk.tokenCount,
          },
        });
      }

      // 8. Update index record to COMPLETED
      await prisma.brainDocumentIndex.upsert({
        where: { fileId },
        create: {
          fileId,
          userId,
          status: 'COMPLETED',
          pageCount: extraction.pageCount,
          chunkCount: chunksToProcess.length,
          indexedAt: new Date(),
        },
        update: {
          status: 'COMPLETED',
          pageCount: extraction.pageCount,
          chunkCount: chunksToProcess.length,
          errorMessage: extraction.isLikelyScanned
            ? 'Document may be a scanned image with minimal selectable text'
            : null,
          indexedAt: new Date(),
        },
      });

      return true;
    } catch (err: any) {
      console.error(`Failed to index file ${fileId}:`, err);
      await prisma.brainDocumentIndex.upsert({
        where: { fileId },
        create: {
          fileId,
          userId,
          status: 'FAILED',
          errorMessage: err.message || 'Indexing failed',
        },
        update: {
          status: 'FAILED',
          errorMessage: err.message || 'Indexing failed',
        },
      });
      return false;
    }
  }

  /**
   * Delete index and chunks when a file is permanently removed
   */
  static async removeFileIndex(fileId: string): Promise<void> {
    try {
      await prisma.documentChunk.deleteMany({ where: { fileId } });
      await prisma.brainDocumentIndex.deleteMany({ where: { fileId } });
    } catch (err) {
      console.error(`Failed to clean up index for file ${fileId}:`, err);
    }
  }

  /**
   * Index all unindexed documents for a user
   */
  static async indexAllUserDocuments(userId: string): Promise<{ total: number; indexed: number }> {
    const supportedExtensions = ['pdf', 'txt', 'md', 'json', 'csv', 'log', 'ts', 'js', 'html', 'py'];

    const userFiles = await prisma.fileItem.findMany({
      where: {
        userId,
        deletedAt: null,
        extension: { in: supportedExtensions },
      },
      select: { id: true, name: true },
    });

    let indexedCount = 0;
    for (const file of userFiles) {
      const existing = await prisma.brainDocumentIndex.findUnique({
        where: { fileId: file.id },
      });

      if (!existing || existing.status !== 'COMPLETED') {
        const ok = await this.indexFile(file.id, userId);
        if (ok) indexedCount++;
      }
    }

    return { total: userFiles.length, indexed: indexedCount };
  }
}
