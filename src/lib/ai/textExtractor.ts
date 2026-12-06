/**
 * NexaVault AI Brain - Text Extraction & Document Normalizer
 */

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractionResult {
  pages: ExtractedPage[];
  fullText: string;
  pageCount: number;
  isLikelyScanned: boolean;
  supported: boolean;
}

/**
 * Normalize raw extracted text: cleans control codes, standardizes whitespace
 */
export function normalizeDocumentText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/**
 * Extract text from arbitrary document buffer based on file extension and MIME type
 */
export async function extractDocumentText(
  buffer: Buffer,
  extension: string,
  mimeType: string
): Promise<ExtractionResult> {
  const ext = extension.toLowerCase().replace(/^\./, '');
  const mime = mimeType.toLowerCase();

  // 1. PDF Extraction via pdf-parse with custom page renderer
  if (ext === 'pdf' || mime === 'application/pdf') {
    try {
      const pdfMod = await import('pdf-parse/lib/pdf-parse.js');
      const pdf = pdfMod.default || pdfMod;
      const pages: ExtractedPage[] = [];

      const options = {
        pagerender: function (pageData: any) {
          return pageData.getTextContent().then(function (textContent: any) {
            let pageText = '';
            for (const item of textContent.items) {
              pageText += item.str + ' ';
            }
            const clean = normalizeDocumentText(pageText);
            if (clean) {
              pages.push({
                pageNumber: pageData.pageIndex + 1,
                text: clean,
              });
            }
            return pageText;
          });
        },
      };

      const parsed = await (pdf as any)(buffer, options);

      // Sort pages by page number in case callbacks resolved out of order
      pages.sort((a, b) => a.pageNumber - b.pageNumber);

      const fullText = normalizeDocumentText(parsed.text || '');
      const pageCount = parsed.numpages || pages.length || 1;
      const isLikelyScanned = pageCount > 0 && fullText.length / pageCount < 40;

      return {
        pages: pages.length > 0 ? pages : [{ pageNumber: 1, text: fullText }],
        fullText,
        pageCount,
        isLikelyScanned,
        supported: true,
      };
    } catch (err) {
      console.error('PDF extraction failed:', err);
      return {
        pages: [],
        fullText: '',
        pageCount: 0,
        isLikelyScanned: false,
        supported: true,
      };
    }
  }

  // 2. Text-based files (txt, md, json, csv, log, js, ts, html, xml, env, sh, py, sql, etc.)
  const textExtensions = [
    'txt',
    'md',
    'json',
    'csv',
    'log',
    'js',
    'ts',
    'tsx',
    'jsx',
    'html',
    'xml',
    'css',
    'yaml',
    'yml',
    'py',
    'sh',
    'sql',
    'env',
    'conf',
    'ini',
  ];

  if (textExtensions.includes(ext) || mime.startsWith('text/') || mime === 'application/json') {
    const rawText = buffer.toString('utf-8');
    const cleanText = normalizeDocumentText(rawText);

    return {
      pages: [{ pageNumber: 1, text: cleanText }],
      fullText: cleanText,
      pageCount: 1,
      isLikelyScanned: false,
      supported: true,
    };
  }

  // Unsupported file type for direct text extraction (e.g. binary media, zip)
  return {
    pages: [],
    fullText: '',
    pageCount: 0,
    isLikelyScanned: false,
    supported: false,
  };
}
