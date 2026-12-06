/**
 * NexaVault AI Brain - Hybrid Retrieval Engine
 *
 * Combines dense vector similarity (cosine) and lexical token matching (BM25 style)
 * via Reciprocal Rank Fusion to deliver high-precision document passages.
 */

import prisma from '../prisma';
import { generateEmbedding, cosineSimilarity } from './embeddingService';

export interface SearchFilterOptions {
  folderId?: string | null;
  fileType?: string | null;
  fileIds?: string[];
  startDate?: Date | null;
  endDate?: Date | null;
  limit?: number;
}

export interface SearchResultChunk {
  chunkId: string;
  fileId: string;
  fileName: string;
  fileExtension: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  semanticScore: number;
  keywordScore: number;
  hybridScore: number;
  highlightSnippet: string;
}

/**
 * Tokenize a search string into unique lowercase keywords, omitting short stop words
 */
function tokenizeQuery(query: string): string[] {
  const stopWords = new Set([
    'a', 'an', 'the', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from',
    'is', 'are', 'was', 'were', 'it', 'this', 'that', 'what', 'which', 'who', 'how', 'when',
    'where', 'why', 'can', 'could', 'find', 'show', 'tell', 'me', 'my', 'all', 'any'
  ]);

  return query
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

/**
 * Extract a high-relevance snippet with matching query terms highlighted
 */
function generateHighlightSnippet(text: string, queryTokens: string[], maxLength: number = 220): string {
  if (!text) return '';
  const lowerText = text.toLowerCase();

  // Find earliest index of any query token
  let bestPos = -1;
  for (const token of queryTokens) {
    const idx = lowerText.indexOf(token);
    if (idx !== -1 && (bestPos === -1 || idx < bestPos)) {
      bestPos = idx;
    }
  }

  let start = 0;
  if (bestPos > 60) {
    start = bestPos - 40;
    // Walk back to word boundary
    const spaceIdx = text.lastIndexOf(' ', start);
    if (spaceIdx !== -1 && spaceIdx >= start - 15) {
      start = spaceIdx + 1;
    }
  }

  let snippet = text.slice(start, start + maxLength).trim();
  if (start > 0) snippet = '...' + snippet;
  if (start + maxLength < text.length) snippet = snippet + '...';

  return snippet;
}

export class HybridSearchService {
  /**
   * Execute Hybrid Retrieval across user's authorized document chunks
   */
  static async search(
    userId: string,
    query: string,
    filters: SearchFilterOptions = {}
  ): Promise<SearchResultChunk[]> {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];

    const { folderId, fileType, fileIds, startDate, endDate, limit = 10 } = filters;

    // 1. Build File filter predicate
    const fileWhere: any = {
      userId,
      deletedAt: null,
    };

    if (folderId) fileWhere.folderId = folderId;
    if (fileType) fileWhere.extension = fileType.toLowerCase().replace(/^\./, '');
    if (fileIds && fileIds.length > 0) fileWhere.id = { in: fileIds };
    if (startDate || endDate) {
      fileWhere.createdAt = {};
      if (startDate) fileWhere.createdAt.gte = startDate;
      if (endDate) fileWhere.createdAt.lte = endDate;
    }

    // 2. Fetch accessible file IDs
    const matchingFiles = await prisma.fileItem.findMany({
      where: fileWhere,
      select: { id: true, name: true, extension: true },
    });

    if (matchingFiles.length === 0) return [];

    const fileMap = new Map<string, { name: string; extension: string }>();
    matchingFiles.forEach((f) => fileMap.set(f.id, { name: f.name, extension: f.extension }));

    const targetFileIds = Array.from(fileMap.keys());

    // 3. Fetch candidate chunks
    const chunks = await prisma.documentChunk.findMany({
      where: {
        userId,
        fileId: { in: targetFileIds },
      },
      select: {
        id: true,
        fileId: true,
        chunkIndex: true,
        pageNumber: true,
        text: true,
        embedding: true,
      },
    });

    if (chunks.length === 0) return [];

    // 4. Compute Query Embedding for Semantic Search
    const queryEmbedding = await generateEmbedding(cleanQuery);
    const queryTokens = tokenizeQuery(cleanQuery);

    // 5. Score every candidate chunk
    const scoredChunks: SearchResultChunk[] = [];

    for (const chunk of chunks) {
      const fileInfo = fileMap.get(chunk.fileId);
      if (!fileInfo) continue;

      // A. Semantic Vector Score (Cosine Similarity)
      let semanticScore = 0;
      try {
        const chunkVector: number[] = JSON.parse(chunk.embedding);
        semanticScore = cosineSimilarity(queryEmbedding, chunkVector);
      } catch {
        semanticScore = 0;
      }

      // B. Lexical Keyword Score
      let keywordScore = 0;
      const lowerChunkText = chunk.text.toLowerCase();
      const lowerFileName = fileInfo.name.toLowerCase();

      // Exact phrase bonus
      if (lowerChunkText.includes(cleanQuery.toLowerCase())) {
        keywordScore += 0.5;
      }

      // Token frequency score
      if (queryTokens.length > 0) {
        let tokenMatches = 0;
        for (const token of queryTokens) {
          if (lowerChunkText.includes(token)) {
            tokenMatches++;
          }
          if (lowerFileName.includes(token)) {
            tokenMatches += 0.5; // File name relevance boost
          }
        }
        keywordScore += (tokenMatches / (queryTokens.length * 1.5)) * 0.5;
      }

      keywordScore = Math.min(1, keywordScore);

      // C. Reciprocal Rank Fusion / Weighted Hybrid Score
      // 60% semantic + 40% lexical keyword
      const hybridScore = 0.6 * semanticScore + 0.4 * keywordScore;

      // Filter out low-relevance noise
      if (hybridScore >= 0.25 || keywordScore >= 0.3) {
        scoredChunks.push({
          chunkId: chunk.id,
          fileId: chunk.fileId,
          fileName: fileInfo.name,
          fileExtension: fileInfo.extension,
          pageNumber: chunk.pageNumber,
          chunkIndex: chunk.chunkIndex,
          text: chunk.text,
          semanticScore: Math.round(semanticScore * 100) / 100,
          keywordScore: Math.round(keywordScore * 100) / 100,
          hybridScore: Math.round(hybridScore * 100) / 100,
          highlightSnippet: generateHighlightSnippet(chunk.text, queryTokens),
        });
      }
    }

    // 6. Sort by hybrid score descending and take top N
    scoredChunks.sort((a, b) => b.hybridScore - a.hybridScore);
    return scoredChunks.slice(0, limit);
  }
}
