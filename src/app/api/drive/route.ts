import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { DriveService } from '@/lib/services/driveService';

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const folderId = searchParams.get('folderId') || null;

    const data = await DriveService.getFolderContents(user.userId, folderId);
    return NextResponse.json(data);
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_FOLDER') {
      const folder = await DriveService.createFolder(user.userId, body.name, body.parentId);
      return NextResponse.json({ folder });
    }

    if (action === 'RENAME_FOLDER') {
      await DriveService.renameFolder(user.userId, body.folderId, body.name);
      return NextResponse.json({ success: true });
    }

    if (action === 'RENAME_FILE') {
      await DriveService.renameFile(user.userId, body.fileId, body.name);
      return NextResponse.json({ success: true });
    }

    if (action === 'TOGGLE_FAVORITE') {
      const res = await DriveService.toggleFavorite(user.userId, body.type, body.id);
      return NextResponse.json({ item: res });
    }

    if (action === 'MOVE_ITEMS') {
      await DriveService.moveItems(user.userId, body.fileIds || [], body.folderIds || [], body.targetFolderId || null);
      return NextResponse.json({ success: true });
    }

    if (action === 'COPY_ITEMS') {
      const result = await DriveService.copyItems(
        user.userId,
        body.fileIds || [],
        body.targetFolderId ?? null,
        body.folderIds || []
      );
      return NextResponse.json({ success: true, files: result.files, folders: result.folders });
    }

    if (action === 'DUPLICATE_ITEMS') {
      const result = await DriveService.copyItems(
        user.userId,
        body.fileIds || [],
        body.currentFolderId ?? null,
        body.folderIds || []
      );
      return NextResponse.json({ success: true, files: result.files, folders: result.folders });
    }

    if (action === 'GET_FOLDER_TREE') {
      const folders = await DriveService.getFolderTree(user.userId);
      return NextResponse.json({ folders });
    }

    if (action === 'CREATE_TEXT_FILE') {
      const { UploadService } = await import('@/lib/services/uploadService');
      const rawName = String(body.name || 'New Text Document.txt').trim();
      const safeName = rawName.includes('.') ? rawName : `${rawName}.txt`;
      const content = String(body.content || '');
      const buf = Buffer.from(content, 'utf8');
      const fileItem = await UploadService.processAndStoreFile({
        userId: user.userId,
        filename: safeName,
        mimeType: safeName.endsWith('.md') ? 'text/markdown' : 'text/plain',
        size: buf.length,
        folderId: body.folderId || null,
        buffer: buf,
      });
      return NextResponse.json({
        success: true,
        file: { ...fileItem, size: Number(fileItem.size) },
      });
    }

    if (action === 'DELETE_FOLDER') {
      await DriveService.moveToTrash(user.userId, 'folder', body.folderId || body.id);
      return NextResponse.json({ success: true });
    }

    if (action === 'DELETE_FILE') {
      await DriveService.moveToTrash(user.userId, 'file', body.fileId || body.id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown drive action' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
