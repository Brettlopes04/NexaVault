import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Retrieve all folders & notebooks for current user with note count
    const folders = await prisma.noteFolder.findMany({
      where: { userId: user.userId },
      orderBy: [
        { isNotebook: 'desc' },
        { name: 'asc' }
      ],
      include: {
        _count: {
          select: {
            notes: {
              where: { deletedAt: null }
            }
          }
        }
      }
    });

    // Structure subfolder trees if any
    const folderMap = new Map();
    const rootFolders: any[] = [];

    folders.forEach((f) => {
      folderMap.set(f.id, {
        ...f,
        notesCount: f._count.notes,
        subfolders: [],
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      });
    });

    folderMap.forEach((folder) => {
      if (folder.parentId && folderMap.has(folder.parentId)) {
        folderMap.get(folder.parentId).subfolders.push(folder);
      } else {
        rootFolders.push(folder);
      }
    });

    return NextResponse.json({
      folders: rootFolders,
      allFolders: Array.from(folderMap.values()),
    });
  } catch (err: any) {
    console.error('Error in GET /api/notes/folders:', err);
    return NextResponse.json({ error: 'Failed to fetch note folders', details: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      name,
      parentId,
      color = '#6366f1',
      icon = 'folder',
      isNotebook = false
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Folder name is required' }, { status: 400 });
    }

    // If parentId is specified, verify ownership
    if (parentId) {
      const parent = await prisma.noteFolder.findFirst({
        where: { id: parentId, userId: user.userId }
      });
      if (!parent) {
        return NextResponse.json({ error: 'Parent folder not found' }, { status: 404 });
      }
    }

    const folder = await prisma.noteFolder.create({
      data: {
        userId: user.userId,
        name: name.trim(),
        parentId: parentId || null,
        color,
        icon,
        isNotebook: Boolean(isNotebook),
      }
    });

    return NextResponse.json({
      folder: {
        ...folder,
        notesCount: 0,
        subfolders: [],
        createdAt: folder.createdAt.toISOString(),
        updatedAt: folder.updatedAt.toISOString(),
      }
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes/folders:', err);
    return NextResponse.json({ error: 'Failed to create note folder', details: err?.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { folderId, name, color, icon, parentId } = body;

    if (!folderId) {
      return NextResponse.json({ error: 'folderId is required' }, { status: 400 });
    }

    const existing = await prisma.noteFolder.findFirst({
      where: { id: folderId, userId: user.userId }
    });

    if (!existing) {
      return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name.trim();
    if (color !== undefined) updateData.color = color;
    if (icon !== undefined) updateData.icon = icon;
    
    // Circular folder hierarchy validation
    if (parentId !== undefined) {
      if (parentId === folderId) {
        return NextResponse.json({ error: 'Cannot set a folder as its own parent' }, { status: 400 });
      }

      if (parentId !== null) {
        // Verify parent exists and belongs to user
        const targetParent = await prisma.noteFolder.findFirst({
          where: { id: parentId, userId: user.userId },
        });

        if (!targetParent) {
          return NextResponse.json({ error: 'Target parent folder not found' }, { status: 404 });
        }

        // Trace up the ancestor tree to prevent circular references
        let currAncestor: any = targetParent;
        const visitedIds = new Set<string>();

        while (currAncestor && currAncestor.parentId) {
          if (currAncestor.parentId === folderId || currAncestor.id === folderId) {
            return NextResponse.json(
              { error: 'Circular folder hierarchy detected: Cannot move a folder into its own subfolder' },
              { status: 400 }
            );
          }
          if (visitedIds.has(currAncestor.id)) {
            break;
          }
          visitedIds.add(currAncestor.id);
          currAncestor = await prisma.noteFolder.findFirst({
            where: { id: currAncestor.parentId, userId: user.userId },
          });
        }
      }

      updateData.parentId = parentId || null;
    }

    const updated = await prisma.noteFolder.update({
      where: { id: folderId },
      data: updateData,
      include: {
        _count: {
          select: {
            notes: { where: { deletedAt: null } }
          }
        }
      }
    });

    return NextResponse.json({
      folder: {
        ...updated,
        notesCount: updated._count.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      }
    });
  } catch (err: any) {
    console.error('Error in PUT /api/notes/folders:', err);
    return NextResponse.json({ error: 'Failed to update folder', details: err?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const folderId = searchParams.get('folderId');

    if (!folderId) {
      return NextResponse.json({ error: 'folderId query param is required' }, { status: 400 });
    }

    const folder = await prisma.noteFolder.findFirst({
      where: { id: folderId, userId: user.userId }
    });

    if (!folder) {
      return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
    }

    // Set notes folderId to null so notes are not deleted
    await prisma.noteItem.updateMany({
      where: { folderId },
      data: { folderId: null }
    });

    // Delete folder (cascade handles subfolders)
    await prisma.noteFolder.delete({
      where: { id: folderId }
    });

    return NextResponse.json({
      success: true,
      message: 'Folder deleted and contained notes moved to Uncategorized',
    });
  } catch (err: any) {
    console.error('Error in DELETE /api/notes/folders:', err);
    return NextResponse.json({ error: 'Failed to delete folder', details: err?.message }, { status: 500 });
  }
}
