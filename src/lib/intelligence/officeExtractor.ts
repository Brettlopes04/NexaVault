/**
 * NexaVault Document Intelligence Studio - Office & Text Document Extractor
 */

export class OfficeExtractor {
  /**
   * Extract raw text from DOCX document buffer
   */
  static async extractDocx(buffer: Buffer): Promise<string> {
    try {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return result.value || '';
    } catch (err) {
      console.error('Failed to parse docx:', err);
      return '';
    }
  }

  /**
   * Extract plain text from UTF-8 buffers
   */
  static extractPlainText(buffer: Buffer): string {
    return buffer.toString('utf-8');
  }
}
