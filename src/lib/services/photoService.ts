import prisma from '../prisma';
import { format, isToday, isYesterday, isThisWeek } from 'date-fns';

export interface PhotoTimelineGroup {
  title: string;
  dateKey: string;
  items: Array<any>;
}

export class PhotoService {
  /** Get chronological photo & video timeline */
  static async getPhotoTimeline(userId: string): Promise<PhotoTimelineGroup[]> {
    const items = await prisma.fileItem.findMany({
      where: {
        userId,
        deletedAt: null,
        OR: [{ isPhoto: true }, { isVideo: true }],
      },
      include: {
        photoMetadata: true,
        physicalObject: true,
      },
      orderBy: { capturedAt: 'desc' },
    });

    const groupsMap = new Map<string, { title: string; dateKey: string; items: any[] }>();

    for (const item of items) {
      const date = item.capturedAt || item.createdAt;
      let dateKey = format(date, 'yyyy-MM-dd');
      let title = format(date, 'MMMM d, yyyy');

      if (isToday(date)) {
        title = 'Today';
      } else if (isYesterday(date)) {
        title = 'Yesterday';
      } else if (isThisWeek(date)) {
        title = 'This Week';
      }

      if (!groupsMap.has(dateKey)) {
        groupsMap.set(dateKey, { title, dateKey, items: [] });
      }

      const formattedItem = {
        ...item,
        size: Number(item.size),
      };

      groupsMap.get(dateKey)!.items.push(formattedItem);
    }

    return Array.from(groupsMap.values());
  }

  /** Get user albums */
  static async getAlbums(userId: string) {
    const albums = await prisma.album.findMany({
      where: { userId },
      include: {
        items: {
          take: 1,
          include: {
            file: {
              include: { photoMetadata: true },
            },
          },
        },
        _count: {
          select: { items: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return albums.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      itemCount: a._count.items,
      coverPhoto: a.items[0]?.file || null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    }));
  }

  /** Create album */
  static async createAlbum(userId: string, name: string, description?: string) {
    return await prisma.album.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        userId,
      },
    });
  }

  /** Add photos to album */
  static async addPhotosToAlbum(userId: string, albumId: string, fileIds: string[]) {
    const album = await prisma.album.findFirst({ where: { id: albumId, userId } });
    if (!album) throw new Error('Album not found');

    for (const fileId of fileIds) {
      try {
        await prisma.albumItem.create({
          data: { albumId, fileId },
        });
      } catch {
        // Skip duplicates safely
      }
    }

    return true;
  }

  /** Remove photo from album */
  static async removePhotoFromAlbum(userId: string, albumId: string, fileId: string) {
    const album = await prisma.album.findFirst({ where: { id: albumId, userId } });
    if (!album) throw new Error('Album not found');

    await prisma.albumItem.deleteMany({
      where: { albumId, fileId },
    });

    return true;
  }

  /** Delete album */
  static async deleteAlbum(userId: string, albumId: string) {
    return await prisma.album.deleteMany({
      where: { id: albumId, userId },
    });
  }
}
