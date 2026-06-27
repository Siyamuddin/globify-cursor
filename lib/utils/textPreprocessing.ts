/**
 * 응답 텍스트 전처리 유틸리티
 * 음성 인식 오류, 한글/영어 혼합 등을 정리하여 가독성 향상
 */

/**
 * 응답 텍스트를 전처리하여 깔끔하게 표시
 * 스튜디오 표시용: 한글 노이즈 제거 및 영어 중심 정리
 */
export function preprocessResponseText(text: string): string {
  if (!text) return text;

  let processed = text;

  // 0. 한글 노이즈 제거
  // 영어가 포함되어 있으면 한글 제거, 한글만 있으면 빈 문자열 반환
  const hasEnglish = /[A-Za-z]/.test(processed);
  const hasKorean = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(processed);
  
  if (hasKorean) {
    if (hasEnglish) {
      // 영어와 한글이 혼합된 경우: 한글만 제거
      processed = processed
        .replace(/[가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')  // 한글 문자 제거
        // 구두점 정리 (한글 제거 후 바로)
        .replace(/\s+([.,!?])/g, '$1')  // 구두점 앞 공백 제거
        .replace(/([.,!?])\s+/g, '$1 ')  // 구두점 뒤 공백 하나만
        .replace(/\s+/g, ' ')  // 연속 공백 정리
        .trim()
        // 문장 시작 부분의 구두점 제거
        .replace(/^[.,!?,\s]+/, '')
        .trim();
      
      // 영어 문자나 숫자가 없는 경우 빈 문자열 반환
      if (!/[A-Za-z0-9]/.test(processed)) {
        processed = '';
      }
    } else {
      // 한글만 있는 경우: 빈 문자열 반환
      processed = '';
    }
  }

  // 1. 불필요한 공백 정리
  processed = processed.replace(/\s+/g, ' ').trim();

  // 2. 문장 시작 대문자 정리 (영어 문장)
  processed = processed.replace(/([.!?]\s+)([a-z])/g, (match, p1, p2) => {
    return p1 + p2.toUpperCase();
  });

  // 3. 일반적인 음성 인식 오류 수정
  const commonCorrections: Record<string, string> = {
    // 영어 오류
    ' i ': ' I ',
    ' i\'m ': ' I\'m ',
    ' i\'ve ': ' I\'ve ',
    ' i\'ll ': ' I\'ll ',
    ' i\'d ': ' I\'d ',
    // 문장 시작
    '^i ': 'I ',
    '^i\'m ': 'I\'m ',
    '^i\'ve ': 'I\'ve ',
    '^i\'ll ': 'I\'ll ',
    '^i\'d ': 'I\'d ',
  };

  Object.entries(commonCorrections).forEach(([wrong, correct]) => {
    const regex = new RegExp(wrong, 'gi');
    processed = processed.replace(regex, correct);
  });

  // 4. 반복되는 단어 제거 (예: "really really" -> "really")
  processed = processed.replace(/\b(\w+)(\s+\1)+\b/gi, '$1');

  // 5. 불필요한 "um", "uh", "like" 등 필러 단어 제거 (과도한 경우만)
  processed = processed.replace(/\b(um|uh|er|ah|like|you know)\s+/gi, '');
  processed = processed.replace(/\s+(um|uh|er|ah|like|you know)\b/gi, '');

  // 6. 연속된 구두점 정리
  processed = processed.replace(/[.,!?]{2,}/g, (match) => match[0]);

  // 7. 숫자와 단위 사이 공백 정리
  processed = processed.replace(/(\d)([a-zA-Z])/g, '$1 $2');
  processed = processed.replace(/([a-zA-Z])(\d)/g, '$1 $2');

  // 8. 문장 끝 마침표 정리 (없으면 추가하지 않음, 있으면 하나만)
  processed = processed.trim();

  // 9. 최종 공백 정리
  processed = processed.replace(/\s+/g, ' ').trim();

  return processed;
}

/**
 * 텍스트가 한글과 영어가 혼합되어 있는지 확인
 */
export function hasMixedLanguages(text: string): boolean {
  if (!text) return false;
  const hasKorean = /[가-힣]/.test(text);
  const hasEnglish = /[A-Za-z]/.test(text);
  return hasKorean && hasEnglish;
}

/**
 * 텍스트의 언어 감지 (주로 영어인지 한글인지)
 */
export function detectPrimaryLanguage(text: string): 'en' | 'ko' | 'mixed' {
  if (!text) return 'en';
  
  const koreanChars = (text.match(/[가-힣]/g) || []).length;
  const englishChars = (text.match(/[A-Za-z]/g) || []).length;
  const totalChars = text.length;

  if (koreanChars === 0 && englishChars > 0) return 'en';
  if (englishChars === 0 && koreanChars > 0) return 'ko';
  if (koreanChars > 0 && englishChars > 0) return 'mixed';
  
  return 'en'; // 기본값
}

