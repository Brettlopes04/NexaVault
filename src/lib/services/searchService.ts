import prisma from '../prisma';

export interface SearchQueryOptions {
  query?: string;
  category?: 'all' | 'images' | 'videos' | 'documents' | 'pdfs' | 'audio' | 'archives';
  folderId?: string;
  isFavorite?: boolean;
}

export class SearchService {
  static async search(userId: string, options: SearchQueryOptions) {
    const { query, category, isFavorite } = options;

    const fileWhere: any = {
      userId,
      deletedAt: null,
    };

    const folderWhere: any = {
      userId,
      deletedAt: null,
    };

    if (isFavorite) {
      fileWhere.isFavorite = true;
      folderWhere.isFavorite = true;
    }

    if (query && query.trim().length > 0) {
      const q = query.trim();
      fileWhere.OR = [
        { name: { contains: q } },
        { extension: { contains: q } },
        { mimeType: { contains: q } },
      ];
      folderWhere.name = { contains: q };
    }

    if (category && category !== 'all') {
      switch (category) {
        case 'images':
          fileWhere.isPhoto = true;
          break;
        case 'videos':
          fileWhere.isVideo = true;
          break;
        case 'documents':
          fileWhere.extension = {
            in: ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'xls', 'xlsx', 'csv', 'ppt', 'pptx'],
          };
          break;
        case 'pdfs':
          fileWhere.extension = 'pdf';
          break;
        case 'audio':
          fileWhere.mimeType = { startsWith: 'audio/' };
          break;
        case 'archives':
          fileWhere.extension = { in: ['zip', 'tar', 'gz', 'rar', '7z'] };
          break;
      }
    }

    const files = await prisma.fileItem.findMany({
      where: fileWhere,
      include: { photoMetadata: true },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    const folders =
      category && category !== 'all'
        ? []
        : await prisma.folder.findMany({
            where: folderWhere,
            orderBy: { name: 'asc' },
            take: 50,
          });

    return {
      folders,
      files: files.map((f) => ({
        ...f,
        size: Number(f.size),
      })),
    };
  }
}
