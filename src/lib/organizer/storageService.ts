/**
 * NexaVault Smart Vault Organizer - Storage Insights & Analytics Service
 * Real storage measurements, duplicate waste tracking, and category distribution
 */

import prisma from '../prisma';
import { StorageInsights, StorageCategoryBreakdown } from './types';
import { DuplicateDetector } from './duplicateDetector';

export class StorageService {
  static async getStorageInsights(userId: string): Promise<StorageInsights> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { usedStorageBytes: true, storageQuotaBytes: true },
    });

    const files = await prisma.fileItem.findMany({
      where: { userId, deletedAt: null },
      include: {
        folder: { select: { name: true } },
      },
      orderBy: { size: 'desc' },
    });

    const folderCount = await prisma.folder.count({
      where: { userId, deletedAt: null },
    });

    // 1. Calculate Real Measured Storage
    const measuredUsedBytes = files.reduce((acc, f) => acc + Number(f.size), 0);
    const quotaBytes = user?.storageQuotaBytes || 10995116277760; // 10 TB default
    const usagePercentage = Math.min(100, (measuredUsedBytes / quotaBytes) * 100);

    // 2. Category Distribution
    const categoryMap: Record<
      string,
      { label: string; bytes: number; count: number; color: string }
    > = {
      DOCUMENTS: { label: 'Documents', bytes: 0, count: 0, color: '#6366f1' }, // indigo
      IMAGES: { label: 'Images', bytes: 0, count: 0, color: '#06b6d4' }, // cyan
      VIDEOS: { label: 'Videos', bytes: 0, count: 0, color: '#8b5cf6' }, // violet
      AUDIO: { label: 'Audio', bytes: 0, count: 0, color: '#ec4899' }, // pink
      CODE: { label: 'Code & Data', bytes: 0, count: 0, color: '#10b981' }, // emerald
      ARCHIVES: { label: 'Archives', bytes: 0, count: 0, color: '#f59e0b' }, // amber
      OTHER: { label: 'Other', bytes: 0, count: 0, color: '#64748b' }, // slate
    };

    for (const file of files) {
      const ext = file.extension.toLowerCase();
      const mime = file.mimeType.toLowerCase();
      const sz = Number(file.size);

      if (
        ['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'pages', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext) ||
        mime.includes('pdf') ||
        mime.includes('word') ||
        mime.includes('officedocument')
      ) {
        categoryMap.DOCUMENTS.bytes += sz;
        categoryMap.DOCUMENTS.count++;
      } else if (
        ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'tiff', 'heic'].includes(ext) ||
        mime.startsWith('image/')
      ) {
        categoryMap.IMAGES.bytes += sz;
        categoryMap.IMAGES.count++;
      } else if (
        ['mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv'].includes(ext) ||
        mime.startsWith('video/')
      ) {
        categoryMap.VIDEOS.bytes += sz;
        categoryMap.VIDEOS.count++;
      } else if (
        ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'].includes(ext) ||
        mime.startsWith('audio/')
      ) {
        categoryMap.AUDIO.bytes += sz;
        categoryMap.AUDIO.count++;
      } else if (
        ['js', 'ts', 'jsx', 'tsx', 'py', 'json', 'csv', 'sql', 'html', 'css', 'md'].includes(ext)
      ) {
        categoryMap.CODE.bytes += sz;
        categoryMap.CODE.count++;
      } else if (
        ['zip', 'tar', 'gz', '7z', 'rar', 'bz2', 'iso'].includes(ext)
      ) {
        categoryMap.ARCHIVES.bytes += sz;
        categoryMap.ARCHIVES.count++;
      } else {
        categoryMap.OTHER.bytes += sz;
        categoryMap.OTHER.count++;
      }
    }

    const breakdown: StorageCategoryBreakdown[] = Object.entries(categoryMap)
      .map(([key, data]) => ({
        category: key,
        label: data.label,
        bytes: data.bytes,
        percentage: measuredUsedBytes > 0 ? (data.bytes / measuredUsedBytes) * 100 : 0,
        fileCount: data.count,
        color: data.color,
      }))
      .filter((b) => b.fileCount > 0);

    // 3. Top Largest Files
    const largestFiles = files.slice(0, 8).map((f) => ({
      id: f.id,
      name: f.name,
      extension: f.extension,
      size: Number(f.size),
      folderName: f.folder ? f.folder.name : null,
      createdAt: f.createdAt.toISOString(),
    }));

    // 4. Duplicate Waste
    const dupRes = await DuplicateDetector.findDuplicates(userId);

    // 5. Recent Storage Growth (by Month)
    const monthGrowthMap = new Map<string, { bytes: number; count: number }>();
    for (const f of files) {
      const d = new Date(f.createdAt);
      const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!monthGrowthMap.has(period)) {
        monthGrowthMap.set(period, { bytes: 0, count: 0 });
      }
      const entry = monthGrowthMap.get(period)!;
      entry.bytes += Number(f.size);
      entry.count++;
    }

    const recentGrowth = Array.from(monthGrowthMap.entries())
      .map(([period, data]) => ({
        period,
        bytesAdded: data.bytes,
        filesAdded: data.count,
      }))
      .sort((a, b) => b.period.localeCompare(a.period))
      .slice(0, 6);

    return {
      measuredUsedBytes,
      storageQuotaBytes: quotaBytes,
      usagePercentage,
      totalFileCount: files.length,
      totalFolderCount: folderCount,
      duplicateWastedBytes: dupRes.totalReclaimableBytes,
      duplicateGroupCount: dupRes.groups.length,
      breakdown,
      largestFiles,
      recentGrowth,
    };
  }
}
