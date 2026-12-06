/**
 * NexaVault Document Intelligence Studio - OCR & Image Preprocessing Service
 */

import sharp from 'sharp';

export interface OcrResult {
  text: string;
  confidence: number;
  wordCount: number;
}

export class OcrService {
  /**
   * Preprocess document image using sharp: auto-orient, grayscale, normalize contrast
   */
  static async preprocessImage(
    buffer: Buffer,
    options: { rotateDeg?: number; crop?: { left: number; top: number; width: number; height: number } } = {}
  ): Promise<Buffer> {
    try {
      let pipeline = sharp(buffer);

      // Explicit rotation if provided (e.g. 90, 180, 270)
      if (options.rotateDeg) {
        pipeline = pipeline.rotate(options.rotateDeg);
      } else {
        pipeline = pipeline.rotate(); // auto-rotate based on EXIF orientation
      }

      // Crop if specified
      if (options.crop) {
        pipeline = pipeline.extract(options.crop);
      }

      // Enhance text readability: grayscale + normalize contrast
      return await pipeline
        .grayscale()
        .normalize()
        .toBuffer();
    } catch (err) {
      console.warn('Image preprocessing warning, using raw buffer:', err);
      return buffer;
    }
  }

  /**
   * Perform optical character recognition using Tesseract.js
   */
  static async recognizeImage(buffer: Buffer): Promise<OcrResult> {
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');

      // Preprocess image for OCR contrast
      const processedBuffer = await this.preprocessImage(buffer);

      const ret = await worker.recognize(processedBuffer);
      await worker.terminate();

      const text = ret.data.text.trim();
      const confidence = Math.round(ret.data.confidence || 0);
      const wordCount = text ? text.split(/\s+/).length : 0;

      return {
        text,
        confidence,
        wordCount,
      };
    } catch (err) {
      console.error('Tesseract OCR execution error:', err);
      return {
        text: '',
        confidence: 0,
        wordCount: 0,
      };
    }
  }

  /**
   * Rotate an image buffer by given degrees (90, 180, 270) and return optimized PNG/JPEG
   */
  static async rotateImage(buffer: Buffer, degrees: number): Promise<Buffer> {
    return await sharp(buffer)
      .rotate(degrees)
      .toBuffer();
  }
}
