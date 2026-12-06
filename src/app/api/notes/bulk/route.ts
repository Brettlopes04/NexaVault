import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { action, noteIds, targetFolderId, color, tags } = body;

    if (!action || !Array.isArray(noteIds) || noteIds.length === 0) {
      return NextResponse.json({ error: 'action and noteIds array are required' }, { status: 400 });
    }

    const baseWhere = {
      id: { in: noteIds },
      userId: user.userId,
    };

    let resultMessage = '';

    switch (action) {
      case 'pin':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isPinned: true, lastEditedAt: new Date() },
        });
        resultMessage = `Pinned ${noteIds.length} notes`;
        break;

      case 'unpin':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isPinned: false, lastEditedAt: new Date() },
        });
        resultMessage = `Unpinned ${noteIds.length} notes`;
        break;

      case 'favorite':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isFavorite: true, lastEditedAt: new Date() },
        });
        resultMessage = `Added ${noteIds.length} notes to favorites`;
        break;

      case 'unfavorite':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isFavorite: false, lastEditedAt: new Date() },
        });
        resultMessage = `Removed ${noteIds.length} notes from favorites`;
        break;

      case 'archive':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isArchived: true, isPinned: false, lastEditedAt: new Date() },
        });
        resultMessage = `Archived ${noteIds.length} notes`;
        break;

      case 'unarchive':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { isArchived: false, lastEditedAt: new Date() },
        });
        resultMessage = `Unarchived ${noteIds.length} notes`;
        break;

      case 'trash':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { deletedAt: new Date(), isPinned: false },
        });
        resultMessage = `Moved ${noteIds.length} notes to Trash`;
        break;

      case 'restore':
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { deletedAt: null, lastEditedAt: new Date() },
        });
        resultMessage = `Restored ${noteIds.length} notes from Trash`;
        break;

      case 'delete':
        await prisma.noteItem.deleteMany({
          where: baseWhere,
        });
        resultMessage = `Permanently deleted ${noteIds.length} notes`;
        break;

      case 'move':
        if (targetFolderId) {
          const folderExists = await prisma.noteFolder.findFirst({
            where: { id: targetFolderId, userId: user.userId },
          });
          if (!folderExists) {
            return NextResponse.json({ error: 'Target folder not found or unauthorized' }, { status: 404 });
          }
        }
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { folderId: targetFolderId || null, lastEditedAt: new Date() },
        });
        resultMessage = `Moved ${noteIds.length} notes`;
        break;

      case 'tag':
      case 'add_tags': {
        const tagsToAdd = Array.isArray(tags) ? tags : typeof tags === 'string' ? [tags] : [];
        if (tagsToAdd.length === 0) {
          return NextResponse.json({ error: 'tags array is required for tagging action' }, { status: 400 });
        }
        const notesToTag = await prisma.noteItem.findMany({
          where: baseWhere,
          select: { id: true, tags: true },
        });
        for (const n of notesToTag) {
          let existingTags: string[] = [];
          try {
            existingTags = JSON.parse(n.tags || '[]');
          } catch {}
          const merged = Array.from(new Set([...existingTags, ...tagsToAdd.map((t: string) => t.trim().replace(/^#/, ''))]));
          await prisma.noteItem.update({
            where: { id: n.id },
            data: { tags: JSON.stringify(merged), lastEditedAt: new Date() },
          });
        }
        resultMessage = `Tagged ${notesToTag.length} notes with ${tagsToAdd.join(', ')}`;
        break;
      }

      case 'untag':
      case 'remove_tags': {
        const tagsToRemove = Array.isArray(tags) ? tags : typeof tags === 'string' ? [tags] : [];
        if (tagsToRemove.length === 0) {
          return NextResponse.json({ error: 'tags array is required for untagging action' }, { status: 400 });
        }
        const notesToUntag = await prisma.noteItem.findMany({
          where: baseWhere,
          select: { id: true, tags: true },
        });
        for (const n of notesToUntag) {
          let existingTags: string[] = [];
          try {
            existingTags = JSON.parse(n.tags || '[]');
          } catch {}
          const filtered = existingTags.filter((t) => !tagsToRemove.includes(t));
          await prisma.noteItem.update({
            where: { id: n.id },
            data: { tags: JSON.stringify(filtered), lastEditedAt: new Date() },
          });
        }
        resultMessage = `Removed tags from ${notesToUntag.length} notes`;
        break;
      }

      case 'color':
        if (!color) {
          return NextResponse.json({ error: 'color is required for color action' }, { status: 400 });
        }
        await prisma.noteItem.updateMany({
          where: baseWhere,
          data: { color, lastEditedAt: new Date() },
        });
        resultMessage = `Updated color for ${noteIds.length} notes`;
        break;

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: resultMessage,
    });
  } catch (err: any) {
    console.error('Error in POST /api/notes/bulk:', err);
    return NextResponse.json({ error: 'Bulk action failed', details: err?.message }, { status: 500 });
  }
}
