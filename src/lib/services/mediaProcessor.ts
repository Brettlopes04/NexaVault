import sharp from 'sharp';
import exifr from 'exifr';

export interface ExtractedMediaMetadata {
  width?: number;
  height?: number;
  cameraMake?: string;
  cameraModel?: string;
  exposureTime?: string;
  fNumber?: number;
  iso?: number;
  focalLength?: number;
  latitude?: number;
  longitude?: number;
  takenAt?: Date;
}

export class MediaProcessor {
  /** Check if mime type is an image */
  static isImage(mimeType: string): boolean {
    return mimeType.startsWith('image/') && !mimeType.includes('svg');
  }

  /** Check if mime type is a video */
  static isVideo(mimeType: string): boolean {
    return mimeType.startsWith('video/');
  }

  /** Extract EXIF & metadata from an image buffer */
  static async extractImageMetadata(buffer: Buffer): Promise<ExtractedMediaMetadata> {
    try {
      const sharpInstance = sharp(buffer);
      const sharpMeta = await sharpInstance.metadata();

      let exifData: any = {};
      try {
        exifData = (await exifr.parse(buffer, {
          pick: [
            'Make',
            'Model',
            'ExposureTime',
            'FNumber',
            'ISO',
            'FocalLength',
            'DateTimeOriginal',
            'CreateDate',
            'latitude',
            'longitude',
          ],
        })) || {};
      } catch {
        exifData = {};
      }

      const takenAt =
        exifData.DateTimeOriginal || exifData.CreateDate ? new Date(exifData.DateTimeOriginal || exifData.CreateDate) : undefined;

      return {
        width: sharpMeta.width,
        height: sharpMeta.height,
        cameraMake: exifData.Make,
        cameraModel: exifData.Model,
        exposureTime: exifData.ExposureTime ? String(exifData.ExposureTime) : undefined,
        fNumber: exifData.FNumber,
        iso: exifData.ISO,
        focalLength: exifData.FocalLength,
        latitude: exifData.latitude,
        longitude: exifData.longitude,
        takenAt: takenAt && !isNaN(takenAt.getTime()) ? takenAt : undefined,
      };
    } catch (err) {
      console.error('Error processing media metadata:', err);
      return {};
    }
  }

  /** Generate WebP thumbnail buffer (e.g., 300x300 fit) */
  static async generateThumbnail(buffer: Buffer, width: number = 300, height: number = 300): Promise<Buffer> {
    return await sharp(buffer)
      .resize(width, height, { fit: 'cover', position: 'center' })
      .toFormat('webp', { quality: 80 })
      .toBuffer();
  }

  /** Generate WebP optimized web preview (max 1280px) */
  static async generatePreview(buffer: Buffer): Promise<Buffer> {
    return await sharp(buffer)
      .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
      .toFormat('webp', { quality: 85 })
      .toBuffer();
  }
}
