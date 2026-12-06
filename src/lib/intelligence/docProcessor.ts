/**
 * NexaVault Document Intelligence Studio - Document Processing Pipeline Coordinator
 */

import prisma from '../prisma';
import { getStorageProvider } from '../storage';
import { extractDocumentText } from '../ai/textExtractor';
import { OfficeExtractor } from './officeExtractor';
import { OcrService } from './ocrService';
import { TemplateEngine } from './templateEngine';
import { DocumentTemplateType, DocumentMetadataInfo } from './types';
import { RagService } from '../ai/ragService';

export class DocProcessor {
  /**
   * Process a document end-to-end and populate intelligence metadata
   */
  static async processDocument(
    fileId: string,
    userId: string,
    customTemplateType?: DocumentTemplateType
  ): Promise<boolean> {
    try {
      // 1. Fetch file and verify authorization
      const file = await prisma.fileItem.findFirst({
        where: { id: fileId, userId, deletedAt: null },
        include: { physicalObject: true },
      });

      if (!file || !file.physicalObject) {
        throw new Error('File not found or inaccessible.');
      }

      // 2. Initialize or update Job state to PROCESSING
      const job = await prisma.docIntelligenceJob.upsert({
        where: { id: `docjob_${fileId}` },
        create: {
          id: `docjob_${fileId}`,
          fileId,
          userId,
          status: 'PROCESSING',
          progress: 10,
          stage: 'EXTRACTING',
        },
        update: {
          status: 'PROCESSING',
          progress: 10,
          stage: 'EXTRACTING',
          errorMessage: null,
        },
      });

      // 3. Download raw file content from storage
      const storage = getStorageProvider();
      const buffer = await storage.download(file.physicalObject.storageKey);

      const ext = file.extension.toLowerCase().replace(/^\./, '');
      const mime = file.mimeType.toLowerCase();

      let rawText = '';
      let pageCount = 1;
      let ocrPerformed = false;
      let ocrConfidence: number | null = null;
      let isScanned = false;

      // 4. Extraction Logic by format
      if (ext === 'pdf' || mime === 'application/pdf') {
        const pdfResult = await extractDocumentText(buffer, ext, mime);
        rawText = pdfResult.fullText;
        pageCount = pdfResult.pageCount || 1;
        isScanned = pdfResult.isLikelyScanned;

        // If digital PDF yielded virtually no selectable text, perform OCR
        if (rawText.length < 50 && isScanned) {
          await prisma.docIntelligenceJob.update({
            where: { id: job.id },
            data: { progress: 30, stage: 'OCR' },
          });

          const ocrRes = await OcrService.recognizeImage(buffer);
          if (ocrRes.text) {
            rawText = ocrRes.text;
            ocrPerformed = true;
            ocrConfidence = ocrRes.confidence;
          }
        }
      } else if (['png', 'jpg', 'jpeg', 'webp', 'tiff', 'bmp'].includes(ext) || mime.startsWith('image/')) {
        // Image document: Run OCR directly
        await prisma.docIntelligenceJob.update({
          where: { id: job.id },
          data: { progress: 30, stage: 'OCR' },
        });

        const ocrRes = await OcrService.recognizeImage(buffer);
        rawText = ocrRes.text;
        ocrPerformed = true;
        ocrConfidence = ocrRes.confidence;
        isScanned = true;
        pageCount = 1;
      } else if (['docx', 'doc'].includes(ext)) {
        rawText = await OfficeExtractor.extractDocx(buffer);
      } else {
        // Plain text / JSON / CSV / Markdown
        rawText = OfficeExtractor.extractPlainText(buffer);
      }

      await prisma.docIntelligenceJob.update({
        where: { id: job.id },
        data: { progress: 50, stage: 'ANALYZING_METADATA' },
      });

      // 5. Template Classification & Entity Extraction
      const classification = customTemplateType
        ? { type: customTemplateType, confidence: 95 }
        : TemplateEngine.classifyDocument(rawText);

      const entities = TemplateEngine.extractEntities(rawText, 1);

      await prisma.docIntelligenceJob.update({
        where: { id: job.id },
        data: { progress: 70, stage: 'TEMPLATE_MATCHING' },
      });

      // 6. Template Fields Extraction
      const fields = await TemplateEngine.extractTemplateFields(
        rawText,
        classification.type,
        pageCount
      );

      // 7. Structured Document Summary
      let summaryText = '';
      try {
        summaryText = await RagService.summarizeDocument(userId, fileId);
      } catch {
        summaryText = rawText.slice(0, 300) + '...';
      }

      // 8. Document Metadata Info
      const wordCount = rawText ? rawText.split(/\s+/).length : 0;
      const metadataInfo: DocumentMetadataInfo = {
        title: fields.find((f) => f.key === 'documentTitle' || f.key === 'contractTitle')?.value || file.name,
        pageCount,
        wordCount,
        characterCount: rawText.length,
        language: 'en',
        fileExtension: file.extension,
        fileSizeBytes: Number(file.size),
        isScanned,
      };

      // 9. Finalize and Mark COMPLETED
      await prisma.docIntelligenceJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          progress: 100,
          stage: 'DONE',
          documentType: classification.type,
          confidence: classification.confidence / 100,
          ocrPerformed,
          ocrConfidence,
          extractedTitle: metadataInfo.title,
          pageCount,
          rawText: rawText.slice(0, 50000), // store up to 50k chars for inspection
          summary: summaryText,
          entities: JSON.stringify(entities),
          fields: JSON.stringify(fields),
          metadata: JSON.stringify(metadataInfo),
          completedAt: new Date(),
        },
      });

      return true;
    } catch (err: any) {
      console.error(`Document processing failed for ${fileId}:`, err);
      await prisma.docIntelligenceJob.upsert({
        where: { id: `docjob_${fileId}` },
        create: {
          id: `docjob_${fileId}`,
          fileId,
          userId,
          status: 'FAILED',
          errorMessage: err.message || 'Processing failed',
        },
        update: {
          status: 'FAILED',
          errorMessage: err.message || 'Processing failed',
        },
      });
      return false;
    }
  }

  /**
   * Process all documents for a user in the background
   */
  static async processAllUserDocuments(userId: string): Promise<{ total: number; processed: number }> {
    const supportedExts = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'txt', 'md', 'csv', 'json'];

    const userFiles = await prisma.fileItem.findMany({
      where: {
        userId,
        deletedAt: null,
        extension: { in: supportedExts },
      },
      select: { id: true },
    });

    let processedCount = 0;
    for (const file of userFiles) {
      const ok = await this.processDocument(file.id, userId);
      if (ok) processedCount++;
    }

    return { total: userFiles.length, processed: processedCount };
  }
}
