/**
 * 음성 분석 유틸리티
 * 브라우저와 서버 양쪽에서 사용 가능
 */

export interface VoiceFeatures {
  speechRate: {
    wpm: number; // words per minute
    category: 'fast' | 'normal' | 'slow';
  };
  pause: {
    avgDuration: number; // 평균 휴지 시간 (초)
    frequency: number; // 휴지 횟수
    category: 'low' | 'medium' | 'high';
  };
  hesitation: {
    fillerWords: number; // "um", "uh" 등
    repetitions: number; // 반복 횟수
    score: number; // 0-1, hesitation score
    category: 'low' | 'medium' | 'high';
  };
  pitch?: {
    avg: number; // 평균 피치 (Hz)
    variation: number; // 피치 변동성
    range: [number, number]; // 피치 범위
  };
  emotion?: {
    positive: number; // 0-1
    neutral: number; // 0-1
    negative: number; // 0-1
    dominant: 'positive' | 'neutral' | 'negative';
    confidence: number; // 0-1
  };
  emphasis?: {
    score: number; // 0-1, 강조 점수
    emphasizedWords: string[]; // 강조된 단어들
  };
  quality?: {
    snr: number; // 신호 대 잡음비 (0-1)
    clarity: number; // 명확도 (0-1)
    category: 'high' | 'medium' | 'low';
  };
}

/**
 * 텍스트와 오디오 길이로 말하는 속도 계산
 */
export function calculateSpeechRate(
  transcript: string,
  audioDuration: number // 초 단위
): VoiceFeatures['speechRate'] {
  const words = transcript.trim().split(/\s+/).length;
  const wpm = (words / audioDuration) * 60;

  let category: 'fast' | 'normal' | 'slow';
  if (wpm > 180) {
    category = 'fast';
  } else if (wpm < 120) {
    category = 'slow';
  } else {
    category = 'normal';
  }

  return { wpm, category };
}

/**
 * 텍스트에서 filler words 추출
 */
export function extractFillerWords(transcript: string): string[] {
  const fillerPatterns = [
    /\b(um|uh|er|ah|hmm|huh)\b/gi,
    /\b(like|you know|well|so|actually|basically)\b/gi,
  ];

  const fillers: string[] = [];
  fillerPatterns.forEach(pattern => {
    const matches = transcript.match(pattern);
    if (matches) {
      fillers.push(...matches);
    }
  });

  return fillers;
}

/**
 * 텍스트에서 반복 감지
 */
export function detectRepetitions(transcript: string): number {
  const words = transcript.toLowerCase().split(/\s+/);
  let repetitions = 0;

  for (let i = 1; i < words.length; i++) {
    if (words[i] === words[i - 1]) {
      repetitions++;
    }
  }

  return repetitions;
}

/**
 * Hesitation score 계산
 */
export function calculateHesitationScore(
  transcript: string,
  totalWords: number
): VoiceFeatures['hesitation'] {
  const fillerWords = extractFillerWords(transcript);
  const repetitions = detectRepetitions(transcript);
  
  // self-correction 감지 (간단한 방법)
  const corrections = (transcript.match(/\b(no|wait|I mean|actually)\b/gi) || []).length;
  
  const totalHesitation = fillerWords.length + repetitions + corrections;
  const score = totalWords > 0 ? totalHesitation / totalWords : 0;

  let category: 'low' | 'medium' | 'high';
  if (score < 0.05) {
    category = 'low';
  } else if (score > 0.15) {
    category = 'high';
  } else {
    category = 'medium';
  }

  return {
    fillerWords: fillerWords.length,
    repetitions,
    score,
    category,
  };
}

/**
 * 기본 음성 특성 분석 (텍스트 기반)
 * 오디오 파일이 없어도 텍스트로 일부 분석 가능
 */
export function analyzeVoiceFromText(
  transcript: string,
  audioDuration: number
): Partial<VoiceFeatures> {
  const words = transcript.trim().split(/\s+/);
  const totalWords = words.length;

  return {
    speechRate: calculateSpeechRate(transcript, audioDuration),
    hesitation: calculateHesitationScore(transcript, totalWords),
    // pause는 오디오 파일이 필요하므로 여기서는 계산 불가
    // pitch, emotion, emphasis도 오디오 분석 필요
  };
}

/**
 * 휴지 시간 분석 (오디오 파일 필요)
 * TODO: 오디오 파일 분석 구현
 */
export async function analyzePauses(
  audioBuffer: ArrayBuffer
): Promise<VoiceFeatures['pause']> {
  // TODO: Web Audio API 또는 서버 사이드 라이브러리로 구현
  // 현재는 더미 데이터 반환
  return {
    avgDuration: 0.8,
    frequency: 12,
    category: 'medium',
  };
}

/**
 * 피치 분석 (오디오 파일 필요)
 * TODO: 오디오 파일 분석 구현
 */
export async function analyzePitch(
  audioBuffer: ArrayBuffer
): Promise<VoiceFeatures['pitch']> {
  // TODO: FFT로 기본 주파수 추출
  // 현재는 더미 데이터 반환
  return {
    avg: 180,
    variation: 25,
    range: [150, 210],
  };
}

/**
 * 음성 감정 분석 (오디오 파일 필요)
 * TODO: 외부 API 또는 모델 사용
 */
export async function analyzeEmotion(
  audioBuffer: ArrayBuffer
): Promise<VoiceFeatures['emotion']> {
  // TODO: AssemblyAI, Google Cloud Speech-to-Text 등 활용
  // 또는 자체 ML 모델 사용
  // 현재는 더미 데이터 반환
  return {
    positive: 0.3,
    neutral: 0.5,
    negative: 0.2,
    dominant: 'neutral',
    confidence: 0.85,
  };
}

