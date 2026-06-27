import { NextRequest, NextResponse } from 'next/server';
import { generateLogSystemPrompt } from '@/lib/log/systemPrompt';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    let { message, conversationHistory = [], surveyTurns = [], purpose, campaign } = body;

    // 메시지 정리: "UNKNOWN"이나 빈 문자열 처리
    if (message) {
      message = message.trim();
      if (message.toUpperCase() === 'UNKNOWN' || message === '') {
        message = '[No audio detected. Please ask the user to repeat.]';
      }
    }

    if (!message) {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    // 시스템 프롬프트 생성 (목적 및 제품 정보 포함)
    // TODO: When multi-domain support is active, get domain from survey/campaign and pass it here
    const systemPrompt = await generateLogSystemPrompt(surveyTurns, purpose, campaign, 'beauty');

    // Gemini API 호출
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY or GOOGLE_AI_API_KEY not configured' },
        { status: 500 }
      );
    }

    // Gemini API 요청 구성
    // v1beta에서는 systemInstruction 사용 가능
    const contents: any[] = [];
    
    // 대화 히스토리 추가
    conversationHistory.forEach((msg: { role: string; content: string }) => {
      contents.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      });
    });

    // 현재 사용자 메시지 추가
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });

    // 먼저 사용 가능한 모델 목록 조회
    let availableModels: string[] = [];
    try {
      const modelsResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
      );
      if (modelsResponse.ok) {
        const modelsData = await modelsResponse.json();
        
        // 모든 모델 정보 확인
        const allModels = modelsData.models || [];
        
        // generateContent를 지원하는 모델 찾기
        availableModels = allModels
          .filter((m: any) => {
            const supportsGenerateContent = m.supportedGenerationMethods?.includes('generateContent');
            const isGemini = m.name?.includes('gemini');
            return supportsGenerateContent && isGemini;
          })
          .map((m: any) => {
            // 모델 이름에서 'models/' 제거
            const modelName = m.name?.replace('models/', '') || '';
            return modelName;
          })
          .filter((m: string) => m);
      }
    } catch (error) {
      // 모델 목록 조회 실패 시 기본 모델 사용
    }
    
    // TTS 모델을 우선적으로 사용 (오디오 자동 반환)
    const ttsModels = availableModels.filter(m => m.includes('tts'));
    const otherModels = availableModels.filter(m => !m.includes('tts'));
    
    // 성능 최적화: 가장 빠른 모델부터 시도
    const defaultModels = [
      'gemini-2.0-flash-exp',           // 가장 빠름 (우선 시도)
      'gemini-1.5-flash-latest',        // 빠름
      'gemini-2.5-flash-preview-tts',   // TTS 모델 (오디오 자동 반환)
      'gemini-1.5-flash',                // 안정적
      'gemini-2.5-pro-preview-tts',     // TTS 모델 (느리지만 정확)
      'gemini-1.5-pro-latest',          // 느리지만 정확
      'gemini-1.5-pro',                  // 안정적
      'gemini-pro',                      // 폴백
    ];
    
    // 텍스트 질문이 우선. TTS 전용 모델을 먼저 쓰면 MAX_TOKENS에 텍스트가 비는 경우가 있어 비-TTS 먼저.
    const modelsToTry =
      otherModels.length > 0 && ttsModels.length > 0
        ? [...otherModels, ...ttsModels]
        : otherModels.length > 0
          ? otherModels
          : ttsModels.length > 0
            ? ttsModels
            : defaultModels;
    
    const modelConfigs = modelsToTry.map(model => {
      // 모델 이름으로 버전 판단
      // TTS 모델은 v1beta만 지원, 2.5/2.0/1.5 모델도 v1beta 사용
      const isV1Beta = model.includes('tts') || model.includes('1.5') || model.includes('2.0') || model.includes('2.5') || model.includes('latest');
      return {
        version: isV1Beta ? 'v1beta' : 'v1',
        model: model,
        useSystemInstruction: isV1Beta,
        isTTS: model.includes('tts'),
      };
    });
    
    let lastError: any = null;
    let response: Response | null = null;
    let data: any = null;
    
    // 각 모델을 순차적으로 시도
    for (const config of modelConfigs) {
      try {
        const apiUrl = `https://generativelanguage.googleapis.com/${config.version}/models/${config.model}:generateContent?key=${apiKey}`;
        
        const requestBody: any = {
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 2048,
            topP: 0.95,
            topK: 40,
          },
        };
        
        // TTS 모델은 자동으로 오디오를 반환하므로 별도 파라미터 불필요
        // responseModality는 지원되지 않음
        // TTS 모델의 경우 responseModality를 audio로 설정 시도 (지원되는 경우)
        // TTS 모델은 자동으로 audio를 반환하지만, 명시적으로 요청할 수도 있음
        // Note: responseModality는 아직 공식적으로 지원되지 않을 수 있음
        
        // v1beta에서는 systemInstruction 사용, v1에서는 첫 메시지에 포함
        if (config.useSystemInstruction) {
          requestBody.systemInstruction = {
            parts: [{ text: systemPrompt }],
          };
        } else {
          // v1에서는 시스템 프롬프트를 첫 메시지로 포함
          if (contents.length === 0 || contents[0].role !== 'user' || !contents[0].parts[0].text.includes(systemPrompt)) {
            contents.unshift({
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\nLet's start the conversation.` }],
            });
          }
        }
        
        response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        });
        
        if (response.ok) {
          data = await response.json();
          break; // 성공하면 루프 종료
        } else {
          const errorText = await response.text();
          lastError = { version: config.version, model: config.model, error: errorText };
          // 다음 모델 시도
          continue;
        }
      } catch (error) {
        lastError = { version: config.version, model: config.model, error: error instanceof Error ? error.message : String(error) };
        continue;
      }
    }
    
    // 모든 모델이 실패한 경우
    if (!response || !response.ok || !data) {
      return NextResponse.json(
        { error: `All Gemini models failed. Last error: ${JSON.stringify(lastError)}` },
        { status: 500 }
      );
    }
    
    // 텍스트와 오디오 추출
    const parts = data.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p: any) => p.text);
    const audioPart = parts.find((p: any) => 
      p.inlineData?.mimeType?.startsWith('audio/')
    );
    
    let responseText = textPart?.text || '';
    const audioData = audioPart?.inlineData?.data || null;
    const audioMimeType = audioPart?.inlineData?.mimeType || null;
    
    // 응답이 완전하지 않은 경우 체크 (끊긴 질문 감지)
    const finishReason = data.candidates?.[0]?.finishReason;
    if (finishReason === 'MAX_TOKENS' || finishReason === 'LENGTH') {
      console.warn('[GEMINI CHAT] ⚠️ Response may be incomplete (truncated):', {
        finishReason,
        responseLength: responseText.length,
        responsePreview: responseText.substring(0, 100)
      });
      // 응답이 끊긴 경우, 다음 질문으로 넘어가도록 빈 응답 대신 기본 응답 사용
      // 또는 사용자에게 다시 말해달라고 요청
      if (responseText.trim().length < 20) {
        responseText = "I'd like to hear more about that. Can you tell me more?";
      }
    }

    return NextResponse.json({
      response: responseText,
      audio: audioData,
      audioMimeType: audioMimeType,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server error occurred' },
      { status: 500 }
    );
  }
}

