import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { PhotoService } from '@/lib/services/photoService';

export async function GET() {
  try {
    const user = await requireAuth();
    const albums = await PhotoService.getAlbums(user.userId);
    return NextResponse.json({ albums });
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
    const { action } = body;

    if (action === 'CREATE_ALBUM') {
      const album = await PhotoService.createAlbum(user.userId, body.name, body.description);
      return NextResponse.json({ album });
    }

    if (action === 'ADD_PHOTOS') {
      await PhotoService.addPhotosToAlbum(user.userId, body.albumId, body.fileIds);
      return NextResponse.json({ success: true });
    }

    if (action === 'REMOVE_PHOTO') {
      await PhotoService.removePhotoFromAlbum(user.userId, body.albumId, body.fileId);
      return NextResponse.json({ success: true });
    }

    if (action === 'DELETE_ALBUM') {
      await PhotoService.deleteAlbum(user.userId, body.albumId);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid album action' }, { status: 400 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
