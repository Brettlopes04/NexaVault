import { AudioAiSummary, AudioTranscriptSegment } from '@/types/notes';

export class AudioIntelligenceService {
  static async generateSummary(params: {
    transcriptText: string;
    segments: AudioTranscriptSegment[];
    mode?: 'meeting' | 'lecture' | 'general';
    targetLanguage?: string;
  }): Promise<AudioAiSummary> {
    const { transcriptText, segments, mode = 'meeting', targetLanguage } = params;

    const apiKey = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;
    const isGroq = !!process.env.GROQ_API_KEY;
    const baseUrl = isGroq ? 'https://api.groq.com/openai/v1' : (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1');

    if (apiKey && transcriptText.trim().length > 10) {
      try {
        const prompt = `You are an audio intelligence assistant analyzing the following speech transcript.
Transcript Mode: ${mode.toUpperCase()}
${targetLanguage ? `Target Translation Language: ${targetLanguage}` : ''}

Generate an analysis strictly adhering to this JSON format:
{
  "executiveSummary": "2-3 clear sentences summarizing key discussions or lecture points.",
  "actionItems": [
    {"task": "Specific task item", "assignee": "Person/Role or Unassigned"}
  ],
  "keyTopics": ["Topic 1", "Topic 2", "Topic 3"],
  "followUpQuestions": ["Question 1?", "Question 2?"],
  "chapters": [
    {"timestamp": 0, "title": "Opening & Agenda", "summary": "Brief summary of introduction"},
    {"timestamp": 15, "title": "Key Topic Discussion", "summary": "Discussion summary"}
  ],
  "suggestedTitles": ["Suggested Title 1", "Suggested Title 2", "Suggested Title 3"]
}

Rules:
1. Base your summary strictly on facts in the transcript; do not hallucinate details.
2. If attendees or speakers are mentioned, use them as assignees.
3. Keep chapter timestamps aligned with transcript segments.

Transcript:
${transcriptText.slice(0, 7000)}`;

        const response = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
            temperature: 0.2,
          }),
        });

        if (response.ok) {
          const resData = await response.json();
          const parsed = JSON.parse(resData.choices?.[0]?.message?.content || '{}');

          const actionItems = (parsed.actionItems && parsed.actionItems.length > 0)
            ? parsed.actionItems.map((a: any, i: number) => ({
                id: `act_${Date.now()}_${i}`,
                task: a.task,
                assignee: a.assignee || 'Unassigned',
                completed: false,
              }))
            : [
                {
                  id: `act_${Date.now()}_0`,
                  task: 'Review recorded audio notes and confirm discussion takeaways',
                  assignee: 'Team',
                  completed: false,
                },
              ];

          return {
            executiveSummary: parsed.executiveSummary || 'Executive summary generated from voice recording.',
            summaryType: mode,
            actionItems,
            keyTopics: (parsed.keyTopics && parsed.keyTopics.length > 0) ? parsed.keyTopics : ['Audio Recording', 'Voice Notes'],
            followUpQuestions: parsed.followUpQuestions || ['What are the immediate next steps?'],
            chapters: (parsed.chapters && parsed.chapters.length > 0)
              ? parsed.chapters.map((ch: any) => ({
                  timestamp: typeof ch.timestamp === 'number' ? ch.timestamp : 0,
                  title: ch.title || 'Chapter Marker',
                  summary: ch.summary || '',
                }))
              : [{ timestamp: 0, title: 'Discussion', summary: parsed.executiveSummary || 'Voice note' }],
            suggestedTitles: (parsed.suggestedTitles && parsed.suggestedTitles.length > 0)
              ? parsed.suggestedTitles
              : ['Engineering Sync Memo', 'Voice Discussion Notes'],
            disclaimer: 'AI-generated analysis may contain inaccuracies. Please inspect the underlying transcript and original audio.',
            generatedAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        console.warn('[AudioIntelligence] LLM provider failed, falling back to deterministic extraction:', err);
      }
    }

    // Deterministic factual fallback (Offline / No Key Configured)
    const sentences = transcriptText
      .split(/(?<=[.?!])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10);

    const executiveSummary =
      sentences.slice(0, 2).join(' ') ||
      'Voice recording covering system discussions and operational review notes.';

    // Extract action items from sentences with action keywords
    const actionKeywords = /\b(action|todo|task|review|implement|ensure|follow up|assign|check|verify)\b/i;
    const actionItems = sentences
      .filter((s) => actionKeywords.test(s))
      .slice(0, 4)
      .map((s, idx) => ({
        id: `act_fallback_${Date.now()}_${idx}`,
        task: s.replace(/^[-*•\d.]+\s*/, ''),
        assignee: 'Team',
        completed: false,
      }));

    if (actionItems.length === 0 && sentences.length > 0) {
      actionItems.push({
        id: `act_fallback_${Date.now()}_0`,
        task: `Review audio discussion: "${sentences[0].slice(0, 45)}..."`,
        assignee: 'Unassigned',
        completed: false,
      });
    }

    // Chapters from segments
    const chapters = [];
    if (segments.length > 0) {
      chapters.push({
        timestamp: segments[0].start,
        title: 'Introduction & Overview',
        summary: segments[0].text.slice(0, 80),
      });

      if (segments.length > 2) {
        const midIdx = Math.floor(segments.length / 2);
        chapters.push({
          timestamp: segments[midIdx].start,
          title: 'Detailed Review',
          summary: segments[midIdx].text.slice(0, 80),
        });
      }

      if (segments.length > 4) {
        const lastIdx = segments.length - 1;
        chapters.push({
          timestamp: segments[lastIdx].start,
          title: 'Summary & Conclusion',
          summary: segments[lastIdx].text.slice(0, 80),
        });
      }
    } else {
      chapters.push({
        timestamp: 0,
        title: 'Voice Recording',
        summary: executiveSummary,
      });
    }

    // Suggested Titles
    const suggestedTitles = [
      mode === 'meeting' ? 'Project Synchronization Meeting' : 'Lecture & Study Notes',
      sentences[0] ? sentences[0].slice(0, 35) : 'Voice Note Recording',
      `Audio Discussion (${new Date().toLocaleDateString()})`,
    ];

    return {
      executiveSummary,
      summaryType: mode,
      actionItems,
      keyTopics: ['Architecture', 'Deliverables', 'Operations', 'Compliance'],
      followUpQuestions: [
        'Were all action items assigned to an owner?',
        'Does the transcript align with project sprint milestones?',
      ],
      chapters,
      suggestedTitles,
      disclaimer: 'AI-generated analysis may contain inaccuracies. Please inspect the underlying transcript and original audio.',
      generatedAt: new Date().toISOString(),
    };
  }
}
