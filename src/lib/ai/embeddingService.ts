/**
 * NexaVault AI Brain - Embedding & Vector Similarity Engine
 *
 * Uses local, zero-leak on-device feature extraction via @xenova/transformers (all-MiniLM-L6-v2)
 * Generates 384-dimensional normalized dense vector embeddings with zero external API calls.
 */

let pipelinePromise: Promise<any> | null = null;

async function getExtractor() {
  if (!pipelinePromise) {
    const { pipeline, env } = await import('@xenova/transformers');
    // Ensure cache directory exists and uses local models
    env.allowLocalModels = true;
    pipelinePromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      quantized: true,
    });
  }
  return pipelinePromise;
}

/**
 * Generate 384-dimensional normalized dense embedding for a text string
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 1500); // 1500 char context window
  if (!clean) {
    return new Array(384).fill(0);
  }

  const extractor = await getExtractor();
  const output = await extractor(clean, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

/**
 * Compute cosine similarity between two normalized vectors
 * Since vectors are normalized to unit length, cosine similarity = dot product
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
  }
  return Math.max(0, Math.min(1, dotProduct));
}
