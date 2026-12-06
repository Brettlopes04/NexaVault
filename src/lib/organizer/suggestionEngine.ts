/**
 * NexaVault Smart Vault Organizer - Smart Suggestion Engine
 * Provides reviewable suggestions:
 *  - Automatic file type classification & category detection
 *  - Suggested folder placement (e.g. Invoices -> Financial, Certificates -> Academics)
 *  - Suggested standardized file names
 *  - Suggested metadata tags
 *  - Related-file associations
 */

import prisma from '../prisma';
import { OrgSuggestionItem, OrgSuggestionType } from './types';

export class SuggestionEngine {
  /**
   * Run suggestion generation for user's files and persist to database
   */
  static async generateSuggestions(userId: string): Promise<OrgSuggestionItem[]> {
    // 1. Fetch user's active files with their folder and doc intelligence
    const files = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      include: {
        folder: true,
        docIntelligenceJobs: {
          where: { status: 'COMPLETED' },
          take: 1,
        },
      },
    });

    // 2. Fetch user's existing folders
    const existingFolders = await prisma.folder.findMany({
      where: { userId, deletedAt: null },
    });

    const suggestionsToCreate: {
      userId: string;
      fileId: string;
      type: OrgSuggestionType;
      currentValue: string | null;
      suggestedValue: string;
      reason: string;
      confidence: number;
    }[] = [];

    for (const file of files) {
      const docJob = file.docIntelligenceJobs[0];
      const docType = docJob?.documentType;
      const lowerName = file.name.toLowerCase();
      const ext = file.extension.toLowerCase();

      // --- A. CATEGORY DETECTION ---
      let detectedCategory: string | null = null;
      let categoryReason = '';

      if (
        docType === 'INVOICE' ||
        lowerName.includes('invoice') ||
        lowerName.includes('receipt') ||
        lowerName.includes('bill') ||
        lowerName.includes('tax') ||
        lowerName.includes('annualreport') ||
        lowerName.includes('annual_report')
      ) {
        detectedCategory = 'FINANCIAL';
        categoryReason = 'Identified as financial record / billing document';
      } else if (
        docType === 'ACADEMIC_CERTIFICATE' ||
        docType === 'OFFER_LETTER' ||
        lowerName.includes('marksheet') ||
        lowerName.includes('certificate') ||
        lowerName.includes('transcript') ||
        lowerName.includes('degree') ||
        lowerName.includes('diploma')
      ) {
        detectedCategory = 'ACADEMIC';
        categoryReason = 'Identified as academic credential / certificate';
      } else if (
        docType === 'CONTRACT' ||
        docType === 'INSURANCE' ||
        docType === 'WARRANTY' ||
        lowerName.includes('contract') ||
        lowerName.includes('agreement') ||
        lowerName.includes('nda') ||
        lowerName.includes('policy')
      ) {
        detectedCategory = 'LEGAL';
        categoryReason = 'Identified as legal agreement / policy document';
      } else if (
        docType === 'PASSPORT_ID' ||
        lowerName.includes('passport') ||
        lowerName.includes('license') ||
        lowerName.includes('licence') ||
        lowerName.includes('identity') ||
        lowerName.includes('id_card')
      ) {
        detectedCategory = 'IDENTITY';
        categoryReason = 'Identified as personal identity document';
      } else if (
        ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext) ||
        file.isPhoto
      ) {
        detectedCategory = 'MEDIA';
        categoryReason = 'Visual image / media asset';
      } else if (
        ['zip', 'tar', 'gz', '7z', 'rar', 'bak'].includes(ext)
      ) {
        detectedCategory = 'ARCHIVE';
        categoryReason = 'Compressed archive or backup';
      }

      // If category not yet assigned or different, create category suggestion
      if (detectedCategory && file.category !== detectedCategory) {
        suggestionsToCreate.push({
          userId,
          fileId: file.id,
          type: 'CATEGORY',
          currentValue: file.category,
          suggestedValue: detectedCategory,
          reason: categoryReason,
          confidence: docType ? 0.95 : 0.85,
        });
      }

      // --- B. SUGGESTED FOLDER PLACEMENT ---
      // If file is currently in root (folderId === null) or generic folder
      if (!file.folderId && detectedCategory) {
        const targetFolderName = this.getRecommendedFolderName(detectedCategory);
        if (targetFolderName) {
          suggestionsToCreate.push({
            userId,
            fileId: file.id,
            type: 'MOVE_FOLDER',
            currentValue: 'Root Drive',
            suggestedValue: targetFolderName,
            reason: `Group with other ${detectedCategory.toLowerCase()} files in "${targetFolderName}"`,
            confidence: 0.9,
          });
        }
      }

      // --- C. SUGGESTED STANDARDIZED FILENAME ---
      const cleanName = this.generateCleanFileName(file.name, docJob?.extractedTitle, detectedCategory);
      if (cleanName && cleanName !== file.name) {
        suggestionsToCreate.push({
          userId,
          fileId: file.id,
          type: 'RENAME',
          currentValue: file.name,
          suggestedValue: cleanName,
          reason: 'Standardized naming format with category and readable title',
          confidence: 0.85,
        });
      }

      // --- D. SUGGESTED TAGS ---
      const suggestedTags = this.generateSuggestedTags(file, docJob, detectedCategory);
      const existingTags = file.tags ? file.tags.split(',').map((t) => t.trim()) : [];
      const newTags = suggestedTags.filter((t) => !existingTags.includes(t));

      if (newTags.length > 0) {
        suggestionsToCreate.push({
          userId,
          fileId: file.id,
          type: 'TAG',
          currentValue: file.tags,
          suggestedValue: [...existingTags, ...newTags].join(', '),
          reason: `Auto-generated topic tags: ${newTags.join(', ')}`,
          confidence: 0.88,
        });
      }
    }

    // Persist suggestions (avoid duplicates if pending suggestion already exists)
    for (const sug of suggestionsToCreate) {
      const existing = await prisma.orgSuggestion.findFirst({
        where: {
          userId,
          fileId: sug.fileId,
          type: sug.type,
          status: 'PENDING',
        },
      });

      if (!existing) {
        await prisma.orgSuggestion.create({
          data: {
            userId,
            fileId: sug.fileId,
            type: sug.type,
            currentValue: sug.currentValue,
            suggestedValue: sug.suggestedValue,
            reason: sug.reason,
            confidence: sug.confidence,
            status: 'PENDING',
          },
        });
      }
    }

    return await this.getSuggestions(userId);
  }

  /**
   * Retrieve all suggestions for user
   */
  static async getSuggestions(userId: string, status?: string): Promise<OrgSuggestionItem[]> {
    const where: any = { userId };
    if (status && status !== 'ALL') {
      where.status = status;
    }

    const suggestions = await prisma.orgSuggestion.findMany({
      where,
      include: {
        file: {
          select: {
            id: true,
            name: true,
            extension: true,
            size: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return suggestions.map((s) => ({
      id: s.id,
      userId: s.userId,
      fileId: s.fileId,
      fileName: s.file?.name || 'Unknown File',
      fileExtension: s.file?.extension || '',
      fileSize: Number(s.file?.size || 0),
      type: s.type as OrgSuggestionType,
      currentValue: s.currentValue,
      suggestedValue: s.suggestedValue,
      reason: s.reason,
      confidence: s.confidence,
      status: s.status as any,
      appliedAt: s.appliedAt ? s.appliedAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
    }));
  }

  /**
   * Get recommended folder name for a category
   */
  private static getRecommendedFolderName(category: string): string {
    switch (category) {
      case 'FINANCIAL':
        return 'Financial & Receipts';
      case 'ACADEMIC':
        return 'Academic & Certificates';
      case 'LEGAL':
        return 'Contracts & Legal';
      case 'IDENTITY':
        return 'Identity Documents';
      case 'WORK':
        return 'Career & Work';
      case 'MEDIA':
        return 'Media & Graphics';
      case 'ARCHIVE':
        return 'Archives & Backups';
      default:
        return 'Organized Documents';
    }
  }

  /**
   * Generate clean standardized file name
   */
  private static generateCleanFileName(
    originalName: string,
    extractedTitle?: string | null,
    category?: string | null
  ): string | null {
    const extMatch = originalName.match(/\.([^/.]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const nameWithoutExt = originalName.replace(/\.[^/.]+$/, '');

    // If all uppercase or with ugly underscores like CARTRADE_ANNUALREPORT_2025
    if (/^[A-Z0-9_-]+$/.test(nameWithoutExt) && nameWithoutExt.length > 5) {
      // Split by underscore or hyphen
      const parts = nameWithoutExt
        .split(/[_-]+/)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase());
      return `${parts.join('_')}.${ext}`;
    }

    // If extracted title is clean and informative
    if (extractedTitle && extractedTitle.length > 3 && extractedTitle !== originalName) {
      const cleanTitle = extractedTitle
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      return `${cleanTitle}.${ext}`;
    }

    return null;
  }

  /**
   * Generate suggested tags based on document properties
   */
  private static generateSuggestedTags(
    file: any,
    docJob?: any,
    category?: string | null
  ): string[] {
    const tags = new Set<string>();

    if (category) {
      tags.add(category.charAt(0) + category.slice(1).toLowerCase());
    }

    // Year tag from filename or current year
    const yearMatch = file.name.match(/\b(20\d\d)\b/);
    if (yearMatch) {
      tags.add(yearMatch[1]);
    }

    if (docJob?.documentType) {
      const formattedType = docJob.documentType
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c: string) => c.toUpperCase());
      tags.add(formattedType);
    }

    return Array.from(tags).slice(0, 4);
  }
}
