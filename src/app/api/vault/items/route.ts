import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const folderId = searchParams.get('folderId');
    const isFavorite = searchParams.get('favorite');
    const inTrash = searchParams.get('trash') === 'true';

    const where: any = {
      userId: user.userId,
    };

    if (inTrash) {
      where.deletedAt = { not: null };
    } else {
      where.deletedAt = null;
    }

    if (category && category !== 'ALL') {
      where.category = category.toUpperCase();
    }

    if (folderId) {
      where.folderId = folderId;
    }

    if (isFavorite === 'true') {
      where.isFavorite = true;
    }

    const items = await prisma.vaultItem.findMany({
      where,
      include: {
        folder: true,
        linkedFile: {
          select: {
            id: true,
            name: true,
            extension: true,
            mimeType: true,
            size: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json({
      items: items.map((item) => ({
        id: item.id,
        category: item.category,
        title: item.title,
        encryptedData: item.encryptedData,
        iv: item.iv,
        isFavorite: item.isFavorite,
        folderId: item.folderId,
        folderName: item.folder?.name || null,
        linkedFileId: item.linkedFileId,
        linkedFile: item.linkedFile,
        deletedAt: item.deletedAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const { category, title, encryptedData, iv, folderId, linkedFileId, isFavorite } = body;

    if (!category || !title || !encryptedData || !iv) {
      return NextResponse.json(
        { error: 'Category, title, encryptedData, and iv are required.' },
        { status: 400 }
      );
    }

    const item = await prisma.vaultItem.create({
      data: {
        userId: user.userId,
        category: category.toUpperCase(),
        title: title.trim(),
        encryptedData,
        iv,
        folderId: folderId || null,
        linkedFileId: linkedFileId || null,
        isFavorite: !!isFavorite,
      },
      include: {
        folder: true,
        linkedFile: true,
      },
    });

    // Create initial version snapshot
    await prisma.vaultItemVersion.create({
      data: {
        vaultItemId: item.id,
        encryptedData,
        iv,
      },
    });

    // Audit log
    await prisma.securityAuditLog.create({
      data: {
        userId: user.userId,
        eventType: 'ITEM_CREATED',
        details: `Created vault item "${title}" (${category})`,
      },
    });

    return NextResponse.json({ success: true, item });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { id, category, title, encryptedData, iv, folderId, linkedFileId, isFavorite } = body;

    if (!id) {
      return NextResponse.json({ error: 'Item ID is required.' }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.vaultItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Item not found or forbidden.' }, { status: 404 });
    }

    const updated = await prisma.vaultItem.update({
      where: { id },
      data: {
        category: category !== undefined ? category.toUpperCase() : undefined,
        title: title !== undefined ? title.trim() : undefined,
        encryptedData: encryptedData !== undefined ? encryptedData : undefined,
        iv: iv !== undefined ? iv : undefined,
        folderId: folderId !== undefined ? folderId : undefined,
        linkedFileId: linkedFileId !== undefined ? linkedFileId : undefined,
        isFavorite: isFavorite !== undefined ? !!isFavorite : undefined,
      },
      include: {
        folder: true,
        linkedFile: true,
      },
    });

    // If payload changed, store a version snapshot
    if (encryptedData && iv && (encryptedData !== existing.encryptedData || iv !== existing.iv)) {
      await prisma.vaultItemVersion.create({
        data: {
          vaultItemId: id,
          encryptedData,
          iv,
        },
      });
    }

    await prisma.securityAuditLog.create({
      data: {
        userId: user.userId,
        eventType: 'ITEM_UPDATED',
        details: `Updated vault item "${updated.title}"`,
      },
    });

    return NextResponse.json({ success: true, item: updated });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const permanent = searchParams.get('permanent') === 'true';
    const restore = searchParams.get('restore') === 'true';

    if (!id) {
      return NextResponse.json({ error: 'Item ID is required.' }, { status: 400 });
    }

    const existing = await prisma.vaultItem.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Item not found or forbidden.' }, { status: 404 });
    }

    if (restore) {
      // Restore from trash
      await prisma.vaultItem.update({
        where: { id },
        data: { deletedAt: null },
      });
      return NextResponse.json({ success: true, action: 'RESTORED' });
    }

    if (permanent) {
      // Permanently remove item and all version snapshots
      await prisma.vaultItem.delete({
        where: { id },
      });
      await prisma.securityAuditLog.create({
        data: {
          userId: user.userId,
          eventType: 'ITEM_PERMANENTLY_DELETED',
          details: `Permanently deleted item "${existing.title}"`,
        },
      });
      return NextResponse.json({ success: true, action: 'PERMANENTLY_DELETED' });
    } else {
      // Soft-delete to trash
      await prisma.vaultItem.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await prisma.securityAuditLog.create({
        data: {
          userId: user.userId,
          eventType: 'ITEM_TRASHED',
          details: `Moved item "${existing.title}" to trash`,
        },
      });
      return NextResponse.json({ success: true, action: 'TRASHED' });
    }
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
