import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { AudioIntelligenceService } from '@/lib/services/audio/audioIntelligenceService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const { transcriptText = '', segments = [], mode = 'meeting', targetLanguage } = body;

    if (!transcriptText && segments.length === 0) {
      return NextResponse.json({ error: 'transcriptText or segments are required' }, { status: 400 });
    }

    const textToAnalyze = transcriptText || segments.map((s: any) => s.text).join(' ');

    const aiSummary = await AudioIntelligenceService.generateSummary({
      transcriptText: textToAnalyze,
      segments,
      mode,
      targetLanguage,
    });

    return NextResponse.json({
      success: true,
      aiSummary,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Audio intelligence error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
