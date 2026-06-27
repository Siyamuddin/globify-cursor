export type SurveyPurpose = 
  | 'product_decision'    // 제품 개선/유지/단종 결정
  | 'message_decision'   // 마케팅 메시지 결정
  | 'portfolio_decision'; // 라인업 포지션 결정

export interface Campaign {
  slug: string;
  brandName: string;
  brandLogoUrl?: string;
  productName: string;
  productImageUrl?: string;
  introLine?: string;
  purpose?: SurveyPurpose;  // 설문 목적
  productKeyBenefits?: string[];  // 제품 주요 장점
  productIngredients?: string[];  // 주요 성분
  productTargetSkinType?: string;  // 타겟 피부 타입
  estimatedTime?: number;  // 예상 시간 (초)
}

export type SurveyTurnType = 'voice' | 'choice' | 'numeric' | 'summaryConfirm';

export interface SurveyTurn {
  id: string;
  type: SurveyTurnType;
  text: string;
  choices?: string[]; // for 'choice' type
  min?: number; // for 'numeric' type
  max?: number; // for 'numeric' type
  collectionIntent?: string; // 질문의 수집 의도 (collection_intent)
}

export interface SurveyRuntime {
  currentTurnIndex: number;
  progressValue0to1: number;
  followupUsed: boolean;
  transcriptBuffer: string;
  summaryText?: string;
  currentQuestionText?: string; // Gemini가 동적으로 생성한 질문
  error?: string; // 에러 메시지
}

export type SurveyState =
  | 'prestart'
  | 'transitioning_start'
  | 'playing_question_tts'
  | 'idle_ready_to_record'
  | 'recording'
  | 'processing_response'
  | 'asking_followup'
  | 'summary_confirm'
  | 'completion_ready'
  | 'completing'
  | 'error';

export type SurveyEvent =
  | { type: 'START' }
  | { type: 'TTS_STARTED'; questionText?: string; isCompletion?: boolean }
  | { type: 'TTS_EARLY_ACTIVATION' }
  | { type: 'TTS_ENDED' }
  | { type: 'RECORD_TOGGLE_ON' }
  | { type: 'RECORD_TOGGLE_OFF' }
  | { type: 'TRANSCRIPT_PARTIAL'; text: string; confidence?: number }
  | { type: 'RESPONSE_FINAL'; text: string; extracted?: any }
  | { type: 'FOLLOWUP_REQUIRED'; questionText: string }
  | { type: 'FOLLOWUP_NONE' }
  | { type: 'SUMMARY_READY'; summaryText: string }
  | { type: 'CONFIRM_YES' }
  | { type: 'CONFIRM_NO' }
  | { type: 'COMPLETION_READY' }
  | { type: 'SAVE_SUCCESS' }
  | { type: 'SAVE_FAIL' }
  | { type: 'REALTIME_DISCONNECTED' }
  | { type: 'REALTIME_RECONNECTED' }
  | { type: 'ERROR'; error: string };

