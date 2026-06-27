import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { audio } = body;

    if (!audio) {
      return NextResponse.json(
        { error: 'Audio data is required' },
        { status: 400 }
      );
    }

    console.log(`[TRANSCRIBE API] Received audio data: ${audio.length} characters (base64)`);

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY or GOOGLE_AI_API_KEY not configured' },
        { status: 500 }
      );
    }

    const audioBuffer = Buffer.from(audio, 'base64');

    if (audioBuffer.length === 0) {
      return NextResponse.json(
        { error: 'Invalid audio data' },
        { status: 400 }
      );
    }

    const transcriptionPrompt = `Transcribe speech to text. Ignore background noise, focus on human voice. Infer unclear words from context. Return transcribed text only, or "UNKNOWN" if silent.`;

    const contents: unknown[] = [
      {
        role: 'user',
        parts: [
          { text: transcriptionPrompt },
          {
            inlineData: {
              mimeType: 'audio/webm',
              data: audio,
            },
          },
        ],
      },
    ];

    let availableModels: string[] = [];
    try {
      const modelsResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
      );
      if (modelsResponse.ok) {
        const modelsData = await modelsResponse.json();
        const allModels = modelsData.models || [];
        availableModels = allModels
          .filter((m: { supportedGenerationMethods?: string[]; name?: string }) => {
            const supports = m.supportedGenerationMethods?.includes('generateContent');
            const isGemini = m.name?.includes('gemini');
            return supports && isGemini;
          })
          .map((m: { name?: string }) => (m.name?.replace('models/', '') || ''))
          .filter(Boolean);
      }
    } catch {
      /* 목록 실패 시 아래 기본 목록 사용 */
    }

    const defaultTranscribeModels = [
      'gemini-2.0-flash',
      'gemini-2.0-flash-exp',
      'gemini-1.5-flash-latest',
      'gemini-1.5-flash',
      'gemini-1.5-pro-latest',
      'gemini-1.5-pro',
      'gemini-pro',
    ].filter((id) => !id.includes('tts'));

    const nonTtsAvailable = availableModels.filter((m) => !m.includes('tts'));
    const ordered = defaultTranscribeModels.filter((m) => nonTtsAvailable.includes(m));
    const rest = nonTtsAvailable.filter((m) => !ordered.includes(m));
    const modelsToTry =
      ordered.length > 0
        ? [...ordered, ...rest]
        : nonTtsAvailable.length > 0
          ? nonTtsAvailable
          : defaultTranscribeModels;

    const requestPayload = {
      contents,
      generationConfig: {
        temperature: 0.0,
        maxOutputTokens: 1000,
        topP: 0.8,
        topK: 40,
        candidateCount: 1,
      },
    };

    let lastErrorText = '';
    let response: Response | null = null;
    let data: {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    } | null = null;

    for (const model of modelsToTry) {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
      });
      if (response.ok) {
        data = await response.json();
        break;
      }
      lastErrorText = await response.text();
    }

    if (!response?.ok || data == null) {
      return NextResponse.json(
        { error: `Gemini API failed: ${lastErrorText || 'no model succeeded'}` },
        { status: 502 }
      );
    }

    let responseText =
      data.candidates?.[0]?.content?.parts?.find((part) => part.text)?.text || '';

    console.log(`[TRANSCRIBE API] Raw transcription: "${responseText}" (length: ${responseText.length})`);

    responseText = responseText.trim();
    if (
      responseText === '.' ||
      responseText === '' ||
      responseText.length === 0 ||
      responseText.toUpperCase() === 'UNKNOWN' ||
      responseText === 'UNKNOWN'
    ) {
      console.warn(
        '[TRANSCRIBE API] Empty or invalid transcription received (only ".", "UNKNOWN", or empty)'
      );
      responseText = '';
    }

    const audioResponse = data.candidates?.[0]?.content?.parts?.find((part) =>
      part.inlineData?.mimeType?.startsWith('audio/')
    );

    return NextResponse.json({
      text: responseText,
      audio: audioResponse?.inlineData?.data || null,
      audioMimeType: audioResponse?.inlineData?.mimeType || null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server error occurred' },
      { status: 500 }
    );
  }
}
