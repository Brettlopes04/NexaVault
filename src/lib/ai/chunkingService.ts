/**
 * NexaVault AI Brain - Document Chunking Service
 *
 * Implements sliding window chunking with semantic boundary preservation and page tracking.
 */

import { ExtractedPage } from './textExtractor';

export interface ChunkItem {
  chunkIndex: number;
  pageNumber: number | null;
  text: string;
  tokenCount: number;
}

const TARGET_CHUNK_SIZE = 600;
const CHUNK_OVERLAP = 100;

export function chunkDocumentPages(pages: ExtractedPage[]): ChunkItem[] {
  const chunks: ChunkItem[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pageText = page.text.trim();
    if (!pageText) continue;

    // If page is smaller than target chunk size, keep it as single chunk
    if (pageText.length <= TARGET_CHUNK_SIZE) {
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: page.pageNumber,
        text: pageText,
        tokenCount: Math.ceil(pageText.length / 4),
      });
      continue;
    }

    // Split page text into paragraphs / sentences
    const paragraphs = pageText.split(/\n\s*\n/);
    let currentChunk = '';

    for (const para of paragraphs) {
      const cleanPara = para.trim();
      if (!cleanPara) continue;

      if ((currentChunk + '\n\n' + cleanPara).length <= TARGET_CHUNK_SIZE) {
        currentChunk = currentChunk ? currentChunk + '\n\n' + cleanPara : cleanPara;
      } else {
        // If current chunk has content, push it
        if (currentChunk.trim().length > 0) {
          chunks.push({
            chunkIndex: chunkIndex++,
            pageNumber: page.pageNumber,
            text: currentChunk.trim(),
            tokenCount: Math.ceil(currentChunk.length / 4),
          });

          // Retain overlap from end of previous chunk
          const words = currentChunk.split(/\s+/);
          const overlapWords = words.slice(-Math.min(words.length, 15)).join(' ');
          currentChunk = overlapWords + '\n\n' + cleanPara;
        } else {
          currentChunk = cleanPara;
        }

        // If single paragraph is abnormally large, slice it into sliding windows
        while (currentChunk.length > TARGET_CHUNK_SIZE) {
          const sliceEnd = currentChunk.lastIndexOf(' ', TARGET_CHUNK_SIZE);
          const validEnd = sliceEnd > 200 ? sliceEnd : TARGET_CHUNK_SIZE;

          const textSlice = currentChunk.slice(0, validEnd).trim();
          chunks.push({
            chunkIndex: chunkIndex++,
            pageNumber: page.pageNumber,
            text: textSlice,
            tokenCount: Math.ceil(textSlice.length / 4),
          });

          currentChunk = currentChunk.slice(Math.max(0, validEnd - CHUNK_OVERLAP)).trim();
        }
      }
    }

    if (currentChunk.trim().length > 0) {
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: page.pageNumber,
        text: currentChunk.trim(),
        tokenCount: Math.ceil(currentChunk.length / 4),
      });
    }
  }

  return chunks;
}
