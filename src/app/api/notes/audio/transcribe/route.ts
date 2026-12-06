import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getStorageProvider } from '@/lib/storage';
import { SharingService } from '@/lib/services/sharing/sharingService';
import { AudioTranscriptionService } from '@/lib/services/audio/transcriptionService';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const { audioBase64, fileId, recordingId, language } = body;

    let audioBuffer: Buffer;
    let mimeType = 'audio/webm';

    if (fileId) {
      // Validate file authorization
      const auth = await SharingService.checkFilePermission(fileId, user.userId, 'VIEW');
      if (!auth.granted || !auth.file) {
        return NextResponse.json({ error: 'Forbidden: Access to audio file denied' }, { status: 403 });
      }

      const storage = getStorageProvider();
      audioBuffer = await storage.download(auth.file.physicalObject.storageKey);
      mimeType = auth.file.mimeType || 'audio/webm';
    } else if (audioBase64) {
      const match = audioBase64.match(/^data:(audio\/[a-zA-Z0-9.-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        audioBuffer = Buffer.from(match[2], 'base64');
      } else {
        audioBuffer = Buffer.from(audioBase64.replace(/^data:audio\/\w+;base64,/, ''), 'base64');
      }
    } else {
      return NextResponse.json({ error: 'audioBase64 or fileId is required for transcription' }, { status: 400 });
    }

    if (audioBuffer.length === 0) {
      return NextResponse.json({ error: 'Audio payload is empty' }, { status: 400 });
    }

    // Run modular speech-to-text
    const result = await AudioTranscriptionService.transcribeAudio({
      audioBuffer,
      mimeType,
      language,
    });

    return NextResponse.json({
      success: true,
      recordingId: recordingId || `audio_${Date.now()}`,
      status: 'completed',
      providerName: result.providerName,
      transcript: result.segments,
      rawTranscriptText: result.text,
      language: result.language,
    });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Audio transcription error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
