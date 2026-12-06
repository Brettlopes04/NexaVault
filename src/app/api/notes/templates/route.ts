import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { NoteTemplateService } from '@/lib/services/notes/noteTemplateService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const templateId = searchParams.get('id');

    if (templateId) {
      const template = await NoteTemplateService.getTemplateById(templateId, user.userId);
      if (!template) {
        return NextResponse.json({ error: 'Template not found' }, { status: 404 });
      }
      return NextResponse.json({ template });
    }

    const templates = await NoteTemplateService.getAllTemplates(user.userId);
    return NextResponse.json({ templates });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { action, templateId, name, description, category, content, style } = body;

    if (action === 'duplicate') {
      if (!templateId) {
        return NextResponse.json({ error: 'templateId is required to duplicate' }, { status: 400 });
      }
      const duplicated = await NoteTemplateService.duplicateCustomTemplate(user.userId, templateId);
      return NextResponse.json({ success: true, template: duplicated });
    }

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Template name is required' }, { status: 400 });
    }

    const created = await NoteTemplateService.createCustomTemplate(user.userId, {
      name,
      description,
      category,
      content: content || {
        schemaVersion: 2,
        bodyHtml: '<p>Start typing custom template content...</p>',
        plainText: 'Custom template content',
        drawings: [],
        audioRecordings: [],
        attachments: [],
        checklists: [],
      },
      style,
    });

    return NextResponse.json({ success: true, template: created }, { status: 201 });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { id, name, description, category, content, style } = body;

    if (!id) {
      return NextResponse.json({ error: 'Template id is required' }, { status: 400 });
    }

    const updated = await NoteTemplateService.updateCustomTemplate(user.userId, id, {
      name,
      description,
      category,
      content,
      style,
    });

    return NextResponse.json({ success: true, template: updated });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Template id query parameter is required' }, { status: 400 });
    }

    await NoteTemplateService.deleteCustomTemplate(user.userId, id);
    return NextResponse.json({ success: true, message: 'Template deleted' });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
