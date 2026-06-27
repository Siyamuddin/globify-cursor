import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text } = body;

    if (!text) {
      return NextResponse.json(
        { error: 'Text is required' },
        { status: 400 }
      );
    }

    // Google Cloud TTS API 사용
    // GEMINI_API_KEY가 같은 Google Cloud 프로젝트에서 발급된 키라면 사용 가능
    // 단, Google Cloud Console에서 Text-to-Speech API가 활성화되어 있어야 함
    const apiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GOOGLE_CLOUD_TTS_API_KEY, GEMINI_API_KEY or GOOGLE_AI_API_KEY not configured' },
        { status: 500 }
      );
    }

    // Google Cloud Text-to-Speech API REST 호출
    const ttsResponse = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input: { text: text },
          voice: {
            languageCode: 'en-US',
            name: 'en-US-Neural2-F', // 자연스러운 여성 목소리
            ssmlGender: 'FEMALE',
          },
          audioConfig: {
            audioEncoding: 'MP3',
            speakingRate: 1.05, // 5% 빠르게 읽기 (자연스러운 속도)
            pitch: 0,
            volumeGainDb: 0,
          },
        }),
      }
    );

    if (!ttsResponse.ok) {
      const errorText = await ttsResponse.text();
      return NextResponse.json(
        { error: `Google Cloud TTS API failed: ${errorText}` },
        { status: ttsResponse.status }
      );
    }

    const ttsData = await ttsResponse.json();
    const audioContent = ttsData.audioContent; // Base64 encoded MP3

    // Base64 인코딩된 오디오를 바이너리로 변환하여 직접 반환 (속도 향상)
    const audioBuffer = Buffer.from(audioContent, 'base64');
    
    // 바이너리 데이터를 직접 반환 (Base64 인코딩 오버헤드 제거)
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mp3',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server error occurred' },
      { status: 500 }
    );
  }
}

