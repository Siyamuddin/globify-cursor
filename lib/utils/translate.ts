/**
 * 텍스트 번역 유틸리티
 * 개인정보 보호를 위해 텍스트를 다른 언어로 번역
 */

/**
 * 텍스트를 다른 언어로 번역 (개인정보 보호용)
 * 영어 -> 한국어 또는 한국어 -> 영어로 번역하여 원본 데이터 노출 방지
 * 
 * 주의: 번역은 API 사용량이 많으므로 환경 변수로 제어 가능
 * ENABLE_TRANSLATION=false로 설정하면 번역 없이 마스킹만 적용
 */
export async function translateTextForPrivacy(
  text: string,
  targetLanguage: 'ko' | 'en' = 'ko'
): Promise<string> {
  if (!text || text.trim().length === 0) {
    return text;
  }

  // 환경 변수로 번역 활성화 여부 제어 (기본값: false - 번역 비활성화)
  const enableTranslation = process.env.ENABLE_TRANSLATION === 'true';
  
  if (!enableTranslation) {
    // 번역이 비활성화되어 있으면 마스킹된 텍스트 그대로 반환
    // 마스킹만으로도 충분히 보안 유지 가능
    return text;
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
  
  if (!apiKey) {
    // API 키가 없으면 마스킹된 텍스트 반환
    return text;
  }

  try {
    const sourceLanguage = targetLanguage === 'ko' ? 'en' : 'ko';
    const targetLanguageName = targetLanguage === 'ko' ? 'Korean' : 'English';
    
    const translatePrompt = `Translate the following text from ${sourceLanguage === 'en' ? 'English' : 'Korean'} to ${targetLanguageName}. 
Preserve the meaning and context exactly. Do not add or remove any information. 
Return ONLY the translated text, nothing else.

Text to translate:
${text}`;

    // 타임아웃 설정 (5초)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [{ text: translatePrompt }],
            }],
            generationConfig: {
              temperature: 0.1, // 낮은 temperature로 정확한 번역
              maxOutputTokens: 2000,
            },
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText).error || {};
        } catch {
          errorData = {};
        }
        
        // 429 에러 (할당량 초과) 또는 기타 에러인 경우
        if (errorData.code === 429) {
          console.warn('Translation API quota exceeded, returning masked text without translation');
        } else {
          console.warn('Translation API error, returning masked text:', errorData.message || errorText.substring(0, 100));
        }
        // 번역 실패 시 마스킹된 텍스트 반환 (보안 유지, 에러 throw 안 함)
        return text;
      }

      const data = await response.json();
      const translatedText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

      if (!translatedText) {
        console.warn('Translation returned empty, returning masked text');
        // 번역 결과가 비어있으면 마스킹된 텍스트 반환
        return text;
      }

      return translatedText;
    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        console.warn('Translation timeout, returning masked text without translation');
      } else if (fetchError.message?.includes('JSON') || fetchError.message?.includes('parse')) {
        // JSON 파싱 에러인 경우
        console.warn('Translation API response parse error, returning masked text');
      } else {
        console.warn('Translation error, returning masked text:', fetchError.message || fetchError);
      }
      // 번역 실패 시에도 마스킹된 텍스트 반환 (원본 노출 방지)
      // 이미 마스킹된 텍스트이므로 안전하게 반환 가능
      return text;
    }
  } catch (error) {
    console.error('Translation error:', error);
    // 번역 실패 시에도 마스킹된 텍스트 반환 (원본 노출 방지)
    // 이미 마스킹된 텍스트이므로 안전하게 반환 가능
    return text;
  }
}

