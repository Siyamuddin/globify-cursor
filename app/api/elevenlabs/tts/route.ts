import { NextRequest, NextResponse } from 'next/server';

const MODEL_IDS = [
  'eleven_flash_v2_5',
  'eleven_turbo_v2_5',
  'eleven_multilingual_v2',
] as const;

const VOICE_SETTINGS = {
  stability: 0.5,
  similarity_boost: 0.75,
};

async function fetchVoiceIdsOrdered(apiKey: string): Promise<{
  orderedIds: string[];
  totalListed: number;
  ok: boolean;
}> {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
  });
  if (!res.ok) return { orderedIds: [], totalListed: 0, ok: false };
  const data = (await res.json()) as {
    voices?: { voice_id?: string; category?: string }[];
  };
  const voices = (data.voices || []).filter((v) => v.voice_id);
  const rank = (cat: string | undefined) => {
    const c = (cat || '').toLowerCase();
    if (c === 'generated') return 0;
    if (c === 'cloned' || c === 'instant') return 1;
    if (c === 'professional') return 2;
    if (c === 'premade') return 100;
    return 10;
  };
  voices.sort((a, b) => rank(a.category) - rank(b.category));
  return {
    orderedIds: voices.map((v) => v.voice_id as string).slice(0, 24),
    totalListed: voices.length,
    ok: true,
  };
}

async function tryTts(
  text: string,
  apiKey: string,
  voiceId: string
): Promise<
  { ok: true; buffer: ArrayBuffer } | { ok: false; status: number; body: string }
> {
  let lastBody = '';
  let lastStatus = 0;
  for (const model_id of MODEL_IDS) {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          Accept: 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
        },
        body: JSON.stringify({
          text,
          model_id,
          voice_settings: VOICE_SETTINGS,
        }),
      }
    );
    if (!response.ok) {
      lastBody = await response.text();
      lastStatus = response.status;
      continue;
    }
    const buf = await response.arrayBuffer();
    if (buf.byteLength < 64) {
      lastBody = `Empty or invalid audio (${buf.byteLength} bytes) for model ${model_id}`;
      continue;
    }
    return { ok: true, buffer: buf };
  }
  return { ok: false, status: lastStatus, body: lastBody };
}

function isValidVoiceId(id: string): boolean {
  return /^[a-zA-Z0-9]{11,}$/.test(id);
}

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

    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: 'ELEVENLABS_API_KEY not configured' },
        { status: 500 }
      );
    }

    const envVoice = process.env.ELEVENLABS_VOICE_ID?.trim();
    const { orderedIds: accountVoices, totalListed, ok: listOk } =
      await fetchVoiceIdsOrdered(apiKey);

    const voiceCandidates: string[] = [];
    if (envVoice && isValidVoiceId(envVoice)) {
      voiceCandidates.push(envVoice);
    }
    for (const id of accountVoices) {
      if (!voiceCandidates.includes(id)) voiceCandidates.push(id);
    }

    // ElevenLabs는 voice_id 없이 TTS를 호출할 수 없음(경로 필수). 목록이 비면 임의 ID를 넣어도 무료+프리셋은 동일하게 거절됨.
    if (voiceCandidates.length === 0) {
      return NextResponse.json(
        {
          error:
            '사용할 voice_id가 없습니다. GET /v1/voices에 보이스가 없거나 조회에 실패했습니다. Voice Design으로 보이스를 만든 뒤 다시 시도하거나 .env에 ELEVENLABS_VOICE_ID를 넣으세요.',
          code: 'ELEVENLABS_NO_VOICE_CANDIDATES',
          httpStatus: 400,
        },
        { status: 400 }
      );
    }

    let lastErrorText = '';
    let lastStatus = 0;
    let audioBuffer: ArrayBuffer | null = null;

    for (const voiceId of voiceCandidates) {
      const result = await tryTts(text, apiKey, voiceId);
      if (result.ok) {
        audioBuffer = result.buffer;
        break;
      }
      lastErrorText = result.body;
      lastStatus = result.status;
    }

    if (!audioBuffer) {
      const isInvalidKey =
        lastStatus === 401 || /invalid_api_key/i.test(lastErrorText);

      let detailObj: { code?: string; message?: string } | null = null;
      try {
        const parsed = JSON.parse(lastErrorText) as {
          detail?: { code?: string; message?: string };
        };
        if (parsed?.detail && typeof parsed.detail === 'object') {
          detailObj = parsed.detail;
        }
      } catch {
        /* not JSON */
      }

      const isLibraryVoiceRequiresPaid =
        lastStatus === 402 &&
        (detailObj?.code === 'paid_plan_required' ||
          /library voices via the API/i.test(
            String(detailObj?.message || lastErrorText)
          ));

      const isQuota =
        lastStatus === 402 &&
        !isLibraryVoiceRequiresPaid &&
        (/quota|payment|credit|insufficient/i.test(lastErrorText) ||
          /payment_required/i.test(lastErrorText));

      const detail =
        lastErrorText.length > 800
          ? `${lastErrorText.slice(0, 800)}…`
          : lastErrorText;

      let code: string;
      let message: string;
      let httpStatus: number;

      if (isInvalidKey) {
        code = 'ELEVENLABS_INVALID_KEY';
        message =
          'ElevenLabs API 키가 잘못되었습니다. Developers → API Keys에서 복사한 값을 ELEVENLABS_API_KEY에 넣으세요.';
        httpStatus = 401;
      } else if (isLibraryVoiceRequiresPaid && accountVoices.length === 0) {
        code = 'ELEVENLABS_LIBRARY_VOICE_REQUIRES_PAID';
        message =
          '무료 플랜은 라이브러리 프리셋 보이스만 API에서 막힙니다. Voice Design 보이스를 만든 뒤 다시 시도하거나 유료 플랜으로 업그레이드하세요.';
        httpStatus = 402;
      } else if (isLibraryVoiceRequiresPaid) {
        code = 'ELEVENLABS_LIBRARY_VOICE_REQUIRES_PAID';
        message =
          '무료 플랜은 라이브러리 프리셋 보이스를 API로 쓸 수 없습니다. ELEVENLABS_VOICE_ID에 Voice Design 보이스를 지정하거나 유료 플랜으로 업그레이드하세요.';
        httpStatus = 402;
      } else if (isQuota || lastStatus === 402) {
        code = 'ELEVENLABS_QUOTA_OR_BILLING';
        message =
          'ElevenLabs: 크레딧이 부족하거나 결제(구독)가 필요합니다. 대시보드에서 확인하세요.';
        httpStatus = 402;
      } else {
        code = 'ELEVENLABS_TTS_FAILED';
        message = `ElevenLabs TTS API failed: ${lastErrorText || 'all models failed'}`;
        httpStatus = lastStatus || 502;
      }

      return NextResponse.json(
        {
          error: message,
          code,
          httpStatus: lastStatus || httpStatus,
          upstreamDetail: detail || undefined,
          voicesListed: listOk ? totalListed : undefined,
          voicesTriedOrder: voiceCandidates.length,
        },
        { status: httpStatus }
      );
    }

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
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
