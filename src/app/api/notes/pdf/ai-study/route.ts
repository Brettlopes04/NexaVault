import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface FlashcardResult {
  id: string;
  question: string;
  answer: string;
}

interface QuestionResult {
  question: string;
  expectedAnswer?: string;
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const { text, title = 'Document', mode = 'all' } = body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return NextResponse.json({ error: 'Text content is required for study analysis' }, { status: 400 });
    }

    const cleanText = text.trim().slice(0, 8000); // safety boundary

    const apiKey = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1';

    let summary = '';
    let keyTakeaways: string[] = [];
    let questions: QuestionResult[] = [];
    let flashcards: FlashcardResult[] = [];

    if (apiKey) {
      try {
        const prompt = `You are a study assistant analyzing the following document text from "${title}".
CRITICAL: Only use facts explicitly stated in the provided text. Never fabricate or invent information.

Provide a JSON response strictly matching this format:
{
  "summary": "2-3 sentence executive summary",
  "keyTakeaways": ["key point 1", "key point 2", "key point 3", "key point 4"],
  "questions": [
    {"question": "Review question 1?", "expectedAnswer": "Answer based on text"},
    {"question": "Review question 2?", "expectedAnswer": "Answer based on text"}
  ],
  "flashcards": [
    {"question": "Key concept 1", "answer": "Explanation from text"},
    {"question": "Key concept 2", "answer": "Explanation from text"}
  ]
}

Document Text:
${cleanText}`;

        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: process.env.GROQ_API_KEY ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
            temperature: 0.2,
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
          summary = parsed.summary || '';
          keyTakeaways = parsed.keyTakeaways || [];
          questions = parsed.questions || [];
          flashcards = (parsed.flashcards || []).map((f: any, idx: number) => ({
            id: `fc_${Date.now()}_${idx}`,
            question: f.question,
            answer: f.answer,
          }));
        }
      } catch (aiErr) {
        console.warn('AI provider request failed, using deterministic extractive fallback:', aiErr);
      }
    }

    // Deterministic factual fallback if no API key or API call failed
    if (!summary || keyTakeaways.length === 0) {
      const sentences = cleanText
        .split(/(?<=[.?!])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 20 && s.length < 250);

      // Form summary from top sentences
      summary = sentences.slice(0, 2).join(' ') || cleanText.slice(0, 200);

      // Extract bullet points
      keyTakeaways = sentences.slice(2, 6);
      if (keyTakeaways.length === 0 && sentences.length > 0) {
        keyTakeaways = [sentences[0]];
      }

      // Generate questions and flashcards from definitions or key clauses
      const definitionSentences = sentences.filter(
        (s) =>
          /\b(is|are|means|refers to|defined as|consists of|responsible for|used for|includes)\b/i.test(s) &&
          !s.startsWith('?')
      );

      const targetSentences = definitionSentences.length >= 2 ? definitionSentences : sentences;

      targetSentences.slice(0, 4).forEach((s, idx) => {
        const parts = s.split(/\b(?:is|are|means|refers to|defined as)\b/i);
        if (parts.length > 1 && parts[0].trim().length > 3) {
          const subject = parts[0].trim().replace(/^[-*•\d.]+\s*/, '');
          const explanation = parts.slice(1).join(' ').trim();
          flashcards.push({
            id: `fc_${Date.now()}_${idx}`,
            question: `What is ${subject}?`,
            answer: explanation.endsWith('.') ? explanation : `${explanation}.`,
          });
          questions.push({
            question: `How does the text define "${subject}"?`,
            expectedAnswer: explanation,
          });
        } else {
          flashcards.push({
            id: `fc_${Date.now()}_${idx}`,
            question: `Key Takeaway #${idx + 1}`,
            answer: s,
          });
          questions.push({
            question: `What is discussed regarding: "${s.slice(0, 45)}..."?`,
            expectedAnswer: s,
          });
        }
      });
    }

    return NextResponse.json({
      success: true,
      title,
      summary,
      keyTakeaways,
      questions,
      flashcards,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('AI Study analysis error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
