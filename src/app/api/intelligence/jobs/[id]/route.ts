import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { TemplateEngine } from '@/lib/intelligence/templateEngine';
import { DocProcessor } from '@/lib/intelligence/docProcessor';
import { DocumentTemplateType, ExtractedField } from '@/lib/intelligence/types';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const job = await prisma.docIntelligenceJob.findFirst({
      where: { id, userId: user.userId },
      include: {
        file: {
          select: {
            id: true,
            name: true,
            extension: true,
            mimeType: true,
            size: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    let parsedEntities = null;
    let parsedFields: ExtractedField[] = [];
    let parsedMetadata = null;

    try {
      if (job.entities) parsedEntities = JSON.parse(job.entities);
    } catch {}

    try {
      if (job.fields) parsedFields = JSON.parse(job.fields);
    } catch {}

    try {
      if (job.metadata) parsedMetadata = JSON.parse(job.metadata);
    } catch {}

    return NextResponse.json({
      job: {
        id: job.id,
        fileId: job.fileId,
        fileName: job.file?.name,
        fileExtension: job.file?.extension,
        fileMimeType: job.file?.mimeType,
        fileSize: job.file?.size,
        status: job.status,
        progress: job.progress,
        stage: job.stage,
        documentType: job.documentType,
        confidence: job.confidence,
        ocrPerformed: job.ocrPerformed,
        ocrConfidence: job.ocrConfidence,
        extractedTitle: job.extractedTitle,
        pageCount: job.pageCount,
        rawText: job.rawText,
        summary: job.summary,
        entities: parsedEntities,
        fields: parsedFields,
        metadata: parsedMetadata,
        errorMessage: job.errorMessage,
        completedAt: job.completedAt,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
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

    const existingJob = await prisma.docIntelligenceJob.findFirst({
      where: { id, userId: user.userId },
    });

    if (!existingJob) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const {
      documentType,
      fields,
      extractedTitle,
      reextractWithTemplate,
    }: {
      documentType?: DocumentTemplateType;
      fields?: ExtractedField[];
      extractedTitle?: string;
      reextractWithTemplate?: boolean;
    } = body;

    let updatedFields = existingJob.fields;
    let targetDocType = documentType || (existingJob.documentType as DocumentTemplateType);

    if (reextractWithTemplate && documentType && existingJob.rawText) {
      // Re-run field extraction with selected template
      const newlyExtracted = await TemplateEngine.extractTemplateFields(
        existingJob.rawText,
        documentType,
        existingJob.pageCount
      );
      updatedFields = JSON.stringify(newlyExtracted);
    } else if (fields && Array.isArray(fields)) {
      // User manual edit: validate and mark status as manual for any modified field
      const parsedOld: ExtractedField[] = existingJob.fields ? JSON.parse(existingJob.fields) : [];
      const mergedFields = fields.map((f) => {
        const oldField = parsedOld.find((o) => o.key === f.key);
        const hasChanged = oldField && oldField.value !== f.value;
        return {
          ...f,
          status: hasChanged ? 'manual' : f.status || 'extracted',
          confidence: hasChanged ? 100 : f.confidence,
        };
      });
      updatedFields = JSON.stringify(mergedFields);
    }

    const updated = await prisma.docIntelligenceJob.update({
      where: { id },
      data: {
        documentType: targetDocType,
        fields: updatedFields,
        extractedTitle: extractedTitle !== undefined ? extractedTitle : existingJob.extractedTitle,
      },
    });

    return NextResponse.json({
      success: true,
      job: {
        ...updated,
        fields: updated.fields ? JSON.parse(updated.fields) : [],
        entities: updated.entities ? JSON.parse(updated.entities) : null,
      },
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { action, templateType } = body;

    const job = await prisma.docIntelligenceJob.findFirst({
      where: { id, userId: user.userId },
    });

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    if (action === 'cancel') {
      await prisma.docIntelligenceJob.update({
        where: { id },
        data: { status: 'CANCELLED', errorMessage: 'Job cancelled by user' },
      });
      return NextResponse.json({ success: true, message: 'Job cancelled' });
    }

    if (action === 'reprocess' || action === 'retry') {
      // Trigger document re-processing
      const success = await DocProcessor.processDocument(job.fileId, user.userId, templateType);
      return NextResponse.json({ success });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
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

    const job = await prisma.docIntelligenceJob.findFirst({
      where: { id, userId: user.userId },
    });

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    await prisma.docIntelligenceJob.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
