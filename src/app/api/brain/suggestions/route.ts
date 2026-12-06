import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();

    // Fetch up to 5 indexed documents for user
    const indexedFiles = await prisma.brainDocumentIndex.findMany({
      where: { userId: user.userId, status: 'COMPLETED' },
      include: {
        file: {
          select: {
            id: true,
            name: true,
            extension: true,
          },
        },
      },
      take: 5,
      orderBy: { updatedAt: 'desc' },
    });

    const suggestions: Array<{ question: string; category: string; fileId?: string }> = [];

    if (indexedFiles.length > 0) {
      const topFile = indexedFiles[0].file;
      suggestions.push({
        question: `Summarize the main findings in ${topFile.name}`,
        category: 'Summarization',
        fileId: topFile.id,
      });

      suggestions.push({
        question: `What are the key dates, figures, and milestones in ${topFile.name}?`,
        category: 'Facts & Figures',
        fileId: topFile.id,
      });

      if (indexedFiles.length > 1) {
        suggestions.push({
          question: `Compare the key topics between ${indexedFiles[0].file.name} and ${indexedFiles[1].file.name}`,
          category: 'Comparison',
        });
      }

      suggestions.push({
        question: 'Which of my documents discuss financial reports or performance metrics?',
        category: 'Discovery',
      });
    } else {
      suggestions.push(
        { question: 'What documents are currently in my vault?', category: 'Overview' },
        { question: 'How do I index my PDFs for intelligent search?', category: 'Help' },
        { question: 'Find all files related to annual reports or audits', category: 'Discovery' }
      );
    }

    return NextResponse.json({ suggestions });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
