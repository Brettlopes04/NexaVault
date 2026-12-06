/**
 * NexaVault Smart Vault Organizer - Smart Folders Engine
 * User-configurable virtual folders based on dynamic criteria rules
 */

import prisma from '../prisma';
import { SmartFolderDefinition, SmartFolderRule } from './types';

export class SmartFolderService {
  /**
   * System default presets created for every user
   */
  static readonly PRESETS: Omit<SmartFolderDefinition, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[] = [
    {
      name: 'All Invoices & Receipts',
      icon: 'Receipt',
      color: 'emerald',
      rules: [
        { field: 'category', operator: 'equals', value: 'FINANCIAL' },
      ],
      sortField: 'createdAt',
      sortOrder: 'desc',
    },
    {
      name: 'Contracts & Legal Agreements',
      icon: 'FileText',
      color: 'indigo',
      rules: [
        { field: 'category', operator: 'equals', value: 'LEGAL' },
      ],
      sortField: 'createdAt',
      sortOrder: 'desc',
    },
    {
      name: 'Academic Credentials & Certificates',
      icon: 'GraduationCap',
      color: 'violet',
      rules: [
        { field: 'category', operator: 'equals', value: 'ACADEMIC' },
      ],
      sortField: 'createdAt',
      sortOrder: 'desc',
    },
    {
      name: 'Large Files (> 10 MB)',
      icon: 'HardDrive',
      color: 'amber',
      rules: [
        { field: 'size', operator: 'gt', value: 10 * 1024 * 1024 },
      ],
      sortField: 'size',
      sortOrder: 'desc',
    },
    {
      name: 'Starred & Pinned Files',
      icon: 'Star',
      color: 'yellow',
      rules: [
        { field: 'isFavorite', operator: 'equals', value: true },
      ],
      sortField: 'updatedAt',
      sortOrder: 'desc',
    },
    {
      name: 'All PDF Documents',
      icon: 'BookOpen',
      color: 'rose',
      rules: [
        { field: 'extension', operator: 'equals', value: 'pdf' },
      ],
      sortField: 'createdAt',
      sortOrder: 'desc',
    },
  ];

  /**
   * List smart folders for user (auto-seeds presets if user has none)
   */
  static async listSmartFolders(userId: string): Promise<SmartFolderDefinition[]> {
    let folders = await prisma.smartFolder.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    if (folders.length === 0) {
      // Seed default presets for this user
      for (const preset of this.PRESETS) {
        await prisma.smartFolder.create({
          data: {
            userId,
            name: preset.name,
            icon: preset.icon,
            color: preset.color,
            rules: JSON.stringify(preset.rules),
            sortField: preset.sortField || 'updatedAt',
            sortOrder: preset.sortOrder || 'desc',
          },
        });
      }

      folders = await prisma.smartFolder.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });
    }

    // Get user's active files to calculate live match counts
    const files = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      include: {
        folder: { select: { id: true, name: true } },
      },
    });

    return folders.map((f) => {
      let rules: SmartFolderRule[] = [];
      try {
        rules = JSON.parse(f.rules);
      } catch {}

      const matchCount = files.filter((file) => this.matchesRules(file, rules)).length;

      return {
        id: f.id,
        userId: f.userId,
        name: f.name,
        icon: f.icon,
        color: f.color,
        rules,
        sortField: f.sortField,
        sortOrder: f.sortOrder as 'asc' | 'desc',
        matchCount,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Create new smart folder
   */
  static async createSmartFolder(
    userId: string,
    data: {
      name: string;
      icon?: string;
      color?: string;
      rules: SmartFolderRule[];
      sortField?: string;
      sortOrder?: 'asc' | 'desc';
    }
  ): Promise<SmartFolderDefinition> {
    const created = await prisma.smartFolder.create({
      data: {
        userId,
        name: data.name,
        icon: data.icon || 'Folder',
        color: data.color || 'indigo',
        rules: JSON.stringify(data.rules || []),
        sortField: data.sortField || 'updatedAt',
        sortOrder: data.sortOrder || 'desc',
      },
    });

    return {
      id: created.id,
      userId: created.userId,
      name: created.name,
      icon: created.icon,
      color: created.color,
      rules: data.rules,
      sortField: created.sortField,
      sortOrder: created.sortOrder as 'asc' | 'desc',
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  /**
   * Evaluate a smart folder and return all matching files
   */
  static async getMatchingFiles(userId: string, smartFolderId: string): Promise<any[]> {
    const folder = await prisma.smartFolder.findFirst({
      where: { id: smartFolderId, userId },
    });

    if (!folder) throw new Error('Smart folder not found');

    let rules: SmartFolderRule[] = [];
    try {
      rules = JSON.parse(folder.rules);
    } catch {}

    const files = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      include: {
        folder: { select: { id: true, name: true } },
      },
    });

    const matching = files.filter((f) => this.matchesRules(f, rules));

    // Sort matching files
    const sortField = folder.sortField || 'updatedAt';
    const sortOrder = folder.sortOrder || 'desc';

    matching.sort((a: any, b: any) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (valA instanceof Date) valA = valA.getTime();
      if (valB instanceof Date) valB = valB.getTime();

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return matching.map((f) => ({
      id: f.id,
      name: f.name,
      extension: f.extension,
      mimeType: f.mimeType,
      size: Number(f.size),
      folderId: f.folderId,
      folderName: f.folder ? f.folder.name : null,
      isFavorite: f.isFavorite,
      tags: f.tags ? f.tags.split(',').map((t) => t.trim()) : [],
      category: f.category,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    }));
  }

  /**
   * Evaluate whether a file matches an array of criteria rules (AND logic)
   */
  static matchesRules(file: any, rules: SmartFolderRule[]): boolean {
    if (!rules || rules.length === 0) return true;

    for (const rule of rules) {
      const fileVal = file[rule.field];

      switch (rule.operator) {
        case 'equals':
          if (typeof fileVal === 'string' && typeof rule.value === 'string') {
            if (fileVal.toLowerCase() !== rule.value.toLowerCase()) return false;
          } else {
            if (fileVal !== rule.value) return false;
          }
          break;

        case 'not_equals':
          if (typeof fileVal === 'string' && typeof rule.value === 'string') {
            if (fileVal.toLowerCase() === rule.value.toLowerCase()) return false;
          } else {
            if (fileVal === rule.value) return false;
          }
          break;

        case 'contains':
          if (!fileVal || !String(fileVal).toLowerCase().includes(String(rule.value).toLowerCase())) {
            return false;
          }
          break;

        case 'not_contains':
          if (fileVal && String(fileVal).toLowerCase().includes(String(rule.value).toLowerCase())) {
            return false;
          }
          break;

        case 'starts_with':
          if (!fileVal || !String(fileVal).toLowerCase().startsWith(String(rule.value).toLowerCase())) {
            return false;
          }
          break;

        case 'ends_with':
          if (!fileVal || !String(fileVal).toLowerCase().endsWith(String(rule.value).toLowerCase())) {
            return false;
          }
          break;

        case 'gt':
          if (Number(fileVal) <= Number(rule.value)) return false;
          break;

        case 'gte':
          if (Number(fileVal) < Number(rule.value)) return false;
          break;

        case 'lt':
          if (Number(fileVal) >= Number(rule.value)) return false;
          break;

        case 'lte':
          if (Number(fileVal) > Number(rule.value)) return false;
          break;

        case 'in':
          if (Array.isArray(rule.value)) {
            if (!rule.value.map((v) => String(v).toLowerCase()).includes(String(fileVal).toLowerCase())) {
              return false;
            }
          }
          break;

        default:
          break;
      }
    }

    return true;
  }
}
