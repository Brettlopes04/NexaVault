import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SmartFolderService } from '@/lib/organizer/smartFolderService';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const files = await SmartFolderService.getMatchingFiles(user.userId, id);
    const folder = await prisma.smartFolder.findFirst({
      where: { id, userId: user.userId },
    });

    if (!folder) {
      return NextResponse.json({ error: 'Smart folder not found' }, { status: 404 });
    }

    return NextResponse.json({
      smartFolder: {
        ...folder,
        rules: JSON.parse(folder.rules || '[]'),
      },
      files,
      matchCount: files.length,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { name, icon, color, rules, sortField, sortOrder } = body;

    const existing = await prisma.smartFolder.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Smart folder not found' }, { status: 404 });
    }

    const updated = await prisma.smartFolder.update({
      where: { id },
      data: {
        name: name !== undefined ? name : existing.name,
        icon: icon !== undefined ? icon : existing.icon,
        color: color !== undefined ? color : existing.color,
        rules: rules !== undefined ? JSON.stringify(rules) : existing.rules,
        sortField: sortField !== undefined ? sortField : existing.sortField,
        sortOrder: sortOrder !== undefined ? sortOrder : existing.sortOrder,
      },
    });

    return NextResponse.json({
      success: true,
      smartFolder: {
        ...updated,
        rules: JSON.parse(updated.rules || '[]'),
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const existing = await prisma.smartFolder.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Smart folder not found' }, { status: 404 });
    }

    await prisma.smartFolder.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
