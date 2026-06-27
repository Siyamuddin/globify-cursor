'use client';

import { useState, useEffect, useReducer, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { SurveyState, SurveyEvent, SurveyTurn, SurveyRuntime, Campaign } from '@/lib/log/types';
import { GeminiAdapter, RealtimeAdapter } from '@/lib/log/realtimeAdapter';
import { 
  createAndStoreToken, 
  getStoredToken, 
  updateTokenProgress, 
  removeToken
} from '@/lib/storage/surveyToken';
import { supabase } from '@/lib/supabase/client';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import SurveyShell from '@/components/log/SurveyShell';
import ProductHeader from '@/components/log/ProductHeader';
import ProgressBar from '@/components/log/ProgressBar';
import QuestionCard from '@/components/log/QuestionCard';
import TranscriptPeek from '@/components/log/TranscriptPeek';
import RecordButton from '@/components/log/RecordButton';
import ChoiceButtons from '@/components/log/ChoiceButtons';
import NumericScale from '@/components/log/NumericScale';
import SummaryConfirm from '@/components/log/SummaryConfirm';

type SurveyAction = SurveyEvent;

type SurveyReducerState = {
  state: SurveyState;
  runtime: SurveyRuntime;
};

function surveyReducer(state: SurveyReducerState, action: SurveyAction): SurveyReducerState {
  const { state: currentState, runtime } = state;

  switch (action.type) {
    case 'START':
      if (currentState === 'prestart') {
        return {
          state: 'transitioning_start',
          runtime: { ...runtime, progressValue0to1: 0.05 },
        };
      }
      return state;

    case 'TTS_STARTED':
      // Realtime API is speaking the question
      // 질문 텍스트를 항상 업데이트하고, 상태에 따라 처리
      const updatedRuntime = {
        ...runtime,
        currentQuestionText: action.questionText || runtime.currentQuestionText,
      };
      
      // 종료 멘트인 경우 (물음표가 없음) 무조건 completion_ready 상태로 전환
      // 어떤 상태에서든 종료 멘트가 오면 completion_ready로 전환
      if (action.isCompletion) {
        return { 
          state: 'completion_ready', 
          runtime: updatedRuntime,
        };
      }
      
      // completion_ready 상태에서는 더 이상 일반 질문으로 전환하지 않음
      if (currentState === 'completion_ready') {
        return { state: 'completion_ready', runtime: updatedRuntime };
      }
      
      if (currentState === 'transitioning_start' || currentState === 'idle_ready_to_record' || currentState === 'processing_response') {
        return { 
          state: 'playing_question_tts', 
          runtime: updatedRuntime,
        };
      }
      
      // TTS_EARLY_ACTIVATION: TTS 시작 후 1초 후 버튼 활성화
    case 'TTS_EARLY_ACTIVATION':
      // TTS 재생 중이지만 1초가 지나서 버튼 활성화
      if (currentState === 'playing_question_tts') {
        return { 
          state: 'idle_ready_to_record', 
          runtime,
        };
      }
      return state;
      // 다른 상태에서도 질문 텍스트는 업데이트
      return { state: currentState, runtime: updatedRuntime };

    case 'TTS_ENDED':
      // Realtime API finished speaking - ready to record
      // Intentional pause: 400ms after TTS ends for calm rhythm
      if (currentState === 'playing_question_tts' || currentState === 'transitioning_start' || currentState === 'processing_response') {
        // Delay handled in useEffect - return current state to maintain pause
        return { state: 'idle_ready_to_record', runtime };
      }
      // completion_ready 상태에서 TTS가 끝나면 그대로 유지
      if (currentState === 'completion_ready') {
        return { state: 'completion_ready', runtime };
      }
      return state;

    case 'RECORD_TOGGLE_ON':
      // completion_ready 상태에서는 녹음을 시작하지 않음
      if (currentState === 'completion_ready') {
        return state; // 녹음 시작 불가
      }
      if (currentState === 'idle_ready_to_record') {
        return { state: 'recording', runtime };
      }
      return state;

    case 'RECORD_TOGGLE_OFF':
      if (currentState === 'recording') {
        return { state: 'processing_response', runtime };
      }
      return state;

    case 'TRANSCRIPT_PARTIAL':
      return {
        state: currentState,
        runtime: { ...runtime, transcriptBuffer: action.text },
      };

    case 'RESPONSE_FINAL':
      // completion_ready 상태에서는 더 이상 응답을 받지 않음
      if (currentState === 'completion_ready') {
        return state;
      }
      // 사용자 응답 후 진행률 업데이트
      const newProgress = Math.min(0.92, runtime.progressValue0to1 + 0.10);
      return {
        state: 'processing_response', // 처리 중 상태로 변경
        runtime: {
          ...runtime,
          progressValue0to1: newProgress,
          transcriptBuffer: '',
        },
      };

    case 'FOLLOWUP_REQUIRED':
      const followupProgress = Math.min(0.92, runtime.progressValue0to1 + 0.05);
      return {
        state: 'asking_followup',
        runtime: {
          ...runtime,
          progressValue0to1: followupProgress,
          followupUsed: true,
        },
      };

    case 'FOLLOWUP_NONE':
      return {
        state: 'idle_ready_to_record',
        runtime: {
          ...runtime,
          currentTurnIndex: runtime.currentTurnIndex + 1,
          progressValue0to1: Math.min(0.92, runtime.progressValue0to1 + 0.10),
        },
      };

    case 'COMPLETION_READY':
      // 이 케이스는 더 이상 사용하지 않음 (TTS_STARTED에서 처리)
      // 하지만 호환성을 위해 유지
      if (currentState === 'playing_question_tts' || currentState === 'transitioning_start' || currentState === 'processing_response') {
        return { state: 'completion_ready', runtime };
      }
      return state;

    case 'SUMMARY_READY':
      return {
        state: 'summary_confirm',
        runtime: { ...runtime, summaryText: action.summaryText },
      };

    case 'CONFIRM_YES':
    case 'CONFIRM_NO':
      return {
        state: 'completing',
        runtime: { ...runtime, progressValue0to1: 1.0 },
      };

    case 'SAVE_SUCCESS':
      return { state: 'completing', runtime };

    case 'REALTIME_DISCONNECTED':
      return { state: 'error', runtime };

    case 'REALTIME_RECONNECTED':
      if (currentState === 'error') {
        return { state: 'idle_ready_to_record', runtime };
      }
      return state;

    case 'ERROR':
      return { 
        state: 'error', 
        runtime: { ...runtime, error: action.error } 
      };

    default:
      return state;
  }
}

export default function VoiceSurveyPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [turns, setTurns] = useState<SurveyTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [responseId, setResponseId] = useState<string | null>(null);
  const [surveyId, setSurveyId] = useState<string | null>(null);
  // Use Gemini Adapter (REST API, no WebSocket auth issues)
  const [adapter] = useState<RealtimeAdapter>(new GeminiAdapter());

  // 토큰 기반 진행 상태 복원
  const [initialState, setInitialState] = useState<SurveyReducerState>({
    state: 'prestart' as SurveyState,
    runtime: {
      currentTurnIndex: 0,
      progressValue0to1: 0,
      followupUsed: false,
      transcriptBuffer: '',
    } as SurveyRuntime,
  });

  const [{ state, runtime }, dispatch] = useReducer(surveyReducer, initialState);
  
  // 디버깅: Embed 환경에서 state 변경 추적
  useEffect(() => {
    if (typeof window !== 'undefined' && 
        (window.self !== window.top || document.documentElement.classList.contains('embedded'))) {
      console.log('[EMBED DEBUG] State changed:', state, 'Runtime:', {
        currentTurnIndex: runtime.currentTurnIndex,
        currentQuestionText: runtime.currentQuestionText?.substring(0, 50) + '...',
        error: runtime.error,
      });
      
      // 에러 상태일 때 상세 정보 출력
      if (state === 'error') {
        console.error('[EMBED DEBUG] ERROR STATE DETECTED!', {
          error: runtime.error,
          state: state,
          runtime: runtime,
        });
      }
    }
  }, [state, runtime]);

  const [isCompact, setIsCompact] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingTimer, setRecordingTimer] = useState<NodeJS.Timeout | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const dialog = useDialog();
  
  // TTS API 응답 시간 추적 (UX 최적화)
  const ttsResponseTimeRef = useRef<number[]>([]);
  const averageTtsResponseTimeRef = useRef<number>(1500); // 초기값: 1.5초
  
  // 질문 재생 중인지 추적 (겹침 방지)
  const isQuestionPlayingRef = useRef<boolean>(false);
  // TTS 시작 후 1초 타이머 (버튼 활성화용)
  const ttsEarlyActivationTimerRef = useRef<NodeJS.Timeout | null>(null);
  // 현재 재생 중인 오디오 추적 (중복 재생 방지 및 중지용)
  const currentAudioElementRef = useRef<HTMLAudioElement | null>(null);

  // Survey 및 토큰 로드
  useEffect(() => {
    // slug가 변경되면 로딩 상태로 재설정
    setLoading(true);
    
    async function loadSurveyAndToken() {
      try {
        // Slug에서 Survey ID 추출 (survey-{id} 형식 또는 {id} 형식)
        let partialId: string;
        if (slug.startsWith('survey-')) {
          const surveyIdMatch = slug.match(/^survey-([a-f0-9]{8})/);
          if (!surveyIdMatch) {
            setLoading(false);
            router.push('/');
            return;
          }
          partialId = surveyIdMatch[1];
        } else {
          // survey- 접두사 없이도 작동하도록 (8자리 hex 문자열)
          if (!/^[a-f0-9]{8}$/i.test(slug)) {
            setLoading(false);
            router.push('/');
            return;
          }
          partialId = slug;
        }
        

        // Survey 정보 조회 (ID의 앞 8자리로 검색)
        // 성능 최적화: 최근 surveys만 조회 (생성일 기준 최근 100개)
        const startTime = performance.now();
        
        let allSurveys: any[] | null = null;
        let surveyError: any = null;
        
        try {
          const result = await supabase
          .from('surveys')
          .select('*')
          .order('created_at', { ascending: false })
            .limit(100);
          
          allSurveys = result.data;
          surveyError = result.error;
        } catch (error) {
          surveyError = error;
          allSurveys = null;
        }
        
        
        if (surveyError) {
          dispatch({ 
            type: 'ERROR', 
            error: `Failed to load survey: ${surveyError.message || 'Unknown error'}` 
          });
          setLoading(false);
          return;
        }

        // 클라이언트 사이드에서 UUID의 앞 8자리로 필터링
        const surveys = (allSurveys || []).filter(s => 
          s.id.substring(0, 8).toLowerCase() === partialId.toLowerCase()
        );

        if (!surveys || surveys.length === 0) {
          dispatch({ 
            type: 'ERROR', 
            error: 'Survey not found. Please check the survey link.' 
          });
          setLoading(false);
          return;
        }

        // 정확한 ID 매칭 (이미 필터링된 결과 중 첫 번째)
        const surveyData = surveys[0];
        
        if (!surveyData) {
          dispatch({ 
            type: 'ERROR', 
            error: 'Survey data not found. Please check the survey link.' 
          });
          setLoading(false);
          return;
        }
        
        // active 상태가 아니면 에러 상태로 설정 (메시지 표시를 위해)
        if (surveyData.status !== 'active') {
          const errorMessage = `This survey is currently ${surveyData.status}. Please contact the survey administrator.`;
          dispatch({ 
            type: 'ERROR', 
            error: errorMessage
          });
          setLoading(false);
          return;
        }
        

        // 병렬 처리: Survey turns, Brand 정보, Product 정보를 동시에 조회
        
        let turnsResult, brandResult, productResult;
        
        try {
          
          const results = await Promise.all([
            (async () => {
              const result = await supabase
            .from('survey_turns')
            .select('*')
            .eq('survey_id', surveyData.id)
                .order('turn_number', { ascending: true });
              return result;
            })(),
          surveyData.brand_id 
              ? (async () => {
                  const result = await supabase
                .from('brands')
                .select('id, name, logo_url')
                .eq('id', surveyData.brand_id)
                    .maybeSingle();
                  return result;
                })()
            : Promise.resolve({ data: null, error: null }),
          surveyData.product_id
              ? (async () => {
                  const result = await supabase
                .from('products')
                .select('id, name, image_url, description')
                .eq('id', surveyData.product_id)
                    .maybeSingle();
                  return result;
                })()
            : Promise.resolve({ data: null, error: null })
        ]);
          
          turnsResult = results[0];
          brandResult = results[1];
          productResult = results[2];
        } catch (error) {
          dispatch({ 
            type: 'ERROR', 
            error: `Failed to load survey data: ${error instanceof Error ? error.message : String(error)}` 
          });
          setLoading(false);
          return;
        }

        const { data: turnsData, error: turnsError } = turnsResult;
        const { data: brand, error: brandError } = brandResult;
        const { data: product, error: productError } = productResult;

        if (turnsError) {
          dispatch({ 
            type: 'ERROR', 
            error: `Failed to load survey questions: ${turnsError.message || 'Unknown error'}` 
          });
          setLoading(false);
          return;
        }

        if (!turnsData || turnsData.length === 0) {
          dispatch({ 
            type: 'ERROR', 
            error: 'This survey has no questions configured. Please contact the survey administrator.' 
          });
          setLoading(false);
          return;
        }

        const surveyTurns: SurveyTurn[] = turnsData.map((turn: {
          id: string;
          collection_intent?: string;
          question_type: string;
          question_text: string;
          turn_number: number;
        }) => ({
          id: turn.id, // 실제 survey_turn ID 저장
          collectionIntent: turn.collection_intent || `q${turn.turn_number}`, // collection_intent는 이미 코어 의도로 저장됨
          type: turn.question_type === 'number' ? 'numeric' : 'voice',
          text: turn.question_text,
          turnNumber: turn.turn_number,
        }));

        // Brand 정보 처리
        let brandData: {
          id: string;
          name: string;
          logo_url?: string | null;
          primary_color?: string | null;
        } | null = null;
        if (brand) {
          brandData = brand;
        }

        // Product 정보 파싱 (description에서 keyBenefits, ingredients, targetSkinType 추출)
        let productKeyBenefits: string[] = [];
        let productIngredients: string[] = [];
        let productTargetSkinType = '';
        
        if (product?.description) {
          try {
            const desc = typeof product.description === 'string' ? JSON.parse(product.description) : product.description;
            productKeyBenefits = desc.keyBenefits || [];
            productIngredients = desc.ingredients || [];
            productTargetSkinType = desc.targetSkinType || '';
          } catch (e) {
            // JSON 파싱 실패 시 무시
          }
        }

        const campaignObj: Campaign = {
          slug: slug,
          brandName: brandData?.name || '',
          brandLogoUrl: brandData?.logo_url || undefined,
          productName: surveyData.name,
          productImageUrl: product?.image_url || undefined,
          purpose: surveyData.purposes?.[0],
          productKeyBenefits,
          productIngredients,
          productTargetSkinType,
          estimatedTime: surveyData.estimated_time || undefined,
        };

        setCampaign(campaignObj);
        setTurns(surveyTurns);
        setSurveyId(surveyData.id);

        // 설문 시작 시 기존 토큰이 있으면 삭제하고 새 토큰 생성
        // 설문이 중간에 종료되거나 나간 경우에도 새로 시작할 수 있도록
        const storedToken = getStoredToken(surveyData.id);
        
        if (storedToken) {
          // 기존 토큰 삭제 (새로 시작하기 위해)
          removeToken(surveyData.id);
        }
        
        // 세션/리스폰스 ID는 스타트 버튼 클릭 시 생성하도록 변경
        // 여기서는 생성하지 않음 (새로고침 시 불필요한 세션 생성 방지)

        setLoading(false);
      } catch (error) {
        dispatch({ 
          type: 'ERROR', 
          error: `An unexpected error occurred: ${error instanceof Error ? error.message : String(error)}` 
        });
        setLoading(false);
        // 에러 발생 시 홈으로 리다이렉트하지 않고 에러 메시지 표시
      }
    }

    if (slug) {
      loadSurveyAndToken();
    } else {
      setLoading(false);
      dispatch({ 
        type: 'ERROR', 
        error: 'Invalid survey link. Please check the URL.' 
      });
    }
  }, [slug, router]);

  // 진행 상태 저장 (주기적으로)
  useEffect(() => {
    if (surveyId && sessionId && state !== 'prestart' && state !== 'completing') {
      const timer = setTimeout(() => {
        updateTokenProgress(surveyId, {
          currentTurnIndex: runtime.currentTurnIndex,
          completed: false,
        });
      }, 1000); // 1초마다 저장

      return () => clearTimeout(timer);
    }
  }, [runtime.currentTurnIndex, state, surveyId, sessionId]);

  // 설문 완료 시 토큰 삭제 - 이제 handleCompletion에서 직접 처리하므로 제거됨

  // Initialize adapter (but don't connect until START is clicked)
  useEffect(() => {
    adapter.onConnectionState((connected) => {
      // Embed 환경에서는 연결 상태 변경을 무시 (아직 연결하지 않았으므로)
      const isEmbedded = typeof window !== 'undefined' && 
                        (window.self !== window.top || 
                         document.documentElement.classList.contains('embedded'));
      
      // Embed 환경이고 prestart 상태면 연결 상태 변경 무시
      if (isEmbedded && state === 'prestart') {
        console.log('[EMBED DEBUG] Ignoring connection state change in prestart:', connected);
        return;
      }
      
      if (!connected) {
        dispatch({ type: 'REALTIME_DISCONNECTED' });
      } else {
        dispatch({ type: 'REALTIME_RECONNECTED' });
      }
    });
    adapter.onPartialTranscript((text, confidence) => {
      dispatch({ type: 'TRANSCRIPT_PARTIAL', text, confidence });
    });
    
    // 오디오 재생 헬퍼 함수
    const playAudio = (base64Audio: string, mimeType: string, textForFallback: string, onEnded: () => void) => {
      try {
        // Base64 오디오를 디코딩하여 재생
        const audioData = atob(base64Audio);
        const audioArray = new Uint8Array(audioData.length);
        for (let i = 0; i < audioData.length; i++) {
          audioArray[i] = audioData.charCodeAt(i);
        }
        const audioBlob = new Blob([audioArray], { type: mimeType });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audioElement = new Audio(audioUrl);
        
        audioElement.onended = () => {
          URL.revokeObjectURL(audioUrl);
          // Intentional pause: 400ms after TTS ends for calm rhythm
          setTimeout(() => {
            onEnded();
          }, 400);
        };
        
        audioElement.onerror = (error) => {
          URL.revokeObjectURL(audioUrl);
          // 재생 실패 시 텍스트 길이 기반 딜레이로 폴백
          const textLength = textForFallback.length;
          const estimatedTime = Math.max(2000, textLength * 60);
          setTimeout(() => {
            onEnded();
          }, estimatedTime);
        };
        
        audioElement.play().catch((error) => {
          // 재생 실패 시 텍스트 길이 기반 딜레이로 폴백
          const textLength = textForFallback.length;
          const estimatedTime = Math.max(2000, textLength * 60);
          setTimeout(() => {
            onEnded();
          }, estimatedTime);
        });
      } catch (error) {
        // 디코딩 실패 시 텍스트 길이 기반 딜레이로 폴백
        const textLength = textForFallback.length;
        const estimatedTime = Math.max(2000, textLength * 60);
        setTimeout(() => {
          onEnded();
        }, estimatedTime);
      }
    };
    
    // currentAudioElementRef 사용 (컴포넌트 전체에서 접근 가능)
    
    // Realtime API will automatically speak questions - listen for assistant messages
    adapter.onAssistantMessage((text, audio, audioMimeType) => {
      // Gemini API assistant message received (question being asked)
      
      // 종료 멘트 감지: 특정 종료 구문이 포함되어 있을 때만 종료로 인식
      // 시스템 프롬프트에서 종료 시 반드시 이 구문을 사용하도록 명시되어 있음
      const completionPhrase = "Thank you for completing this survey. Your feedback has been recorded.";
      const hasCompletionPhrase = text.includes(completionPhrase) || 
                                   text.toLowerCase().includes("thank you for completing") ||
                                   text.toLowerCase().includes("your feedback has been recorded");
      
      // 종료 조건: 종료 구문이 포함되어 있을 때만 종료로 처리
      const isCompletionMessage = hasCompletionPhrase;
      
      // 이전 오디오가 재생 중이면 중지
      if (currentAudioElementRef.current) {
        currentAudioElementRef.current.pause();
        currentAudioElementRef.current = null;
      }
      
      // 질문 재생 시작 표시
      isQuestionPlayingRef.current = true;
      
      // TTS API 호출은 즉시 시작하지만, 텍스트 표시는 1초 후에 (TTS와 동기화)
      // 먼저 TTS만 시작 (텍스트는 나중에 표시)
      const ttsStartTime = performance.now();
      
      // 텍스트 표시를 1초 후로 지연 (TTS와 동기화)
      // TTS 시작 알림 (즉시 표시하여 사용자 경험 개선)
      // 종료 멘트인 경우 questionText에 플래그 포함하여 전달
      dispatch({ type: 'TTS_STARTED', questionText: text, isCompletion: isCompletionMessage });
      
      // Gemini에서 받은 오디오가 있으면 재생, 없으면 ElevenLabs TTS 사용
      if (audio && audioMimeType) {
        playAudio(audio, audioMimeType, text, () => {
          isQuestionPlayingRef.current = false;
          currentAudioElementRef.current = null;
          
          // Intentional pause: 400ms after TTS ends for calm rhythm
          setTimeout(() => {
            dispatch({ type: 'TTS_ENDED' });
          }, 400);
        });
      } else {
        // Gemini에서 audio가 없으므로 ElevenLabs TTS 사용
        const ttsStartTime = performance.now();
        fetch('/api/elevenlabs/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        })
          .then(async res => {
            if (!res.ok) {
              const errBody = await res.text().catch(() => '');
              console.warn(
                '[Survey TTS] ElevenLabs failed:',
                res.status,
                errBody.slice(0, 400)
              );
              try {
                const j = JSON.parse(errBody) as { code?: string };
                if (j.code === 'ELEVENLABS_LIBRARY_VOICE_REQUIRES_PAID') {
                  console.warn(
                    '[Survey TTS] Free plan: library preset voices (default Rachel id) are blocked via API. Upgrade to a paid plan (e.g. Starter) or set ELEVENLABS_VOICE_ID to a Voice Design voice.'
                  );
                } else if (res.status === 402) {
                  console.warn(
                    '[Survey TTS] ElevenLabs 402: credits/billing or plan — check elevenlabs.io dashboard.'
                  );
                }
              } catch {
                if (res.status === 402) {
                  console.warn(
                    '[Survey TTS] ElevenLabs 402 — see response body (plan vs credits).'
                  );
                }
              }
              isQuestionPlayingRef.current = false;
              currentAudioElementRef.current = null;
              if (ttsEarlyActivationTimerRef.current) {
                clearTimeout(ttsEarlyActivationTimerRef.current);
                ttsEarlyActivationTimerRef.current = null;
              }
              if ((window as { __completionTTSFinished?: () => void }).__completionTTSFinished) {
                (window as { __completionTTSFinished?: () => void }).__completionTTSFinished?.();
                (window as { __completionTTSFinished?: null }).__completionTTSFinished = null;
                return null;
              }
              const textLength = text.length;
              const estimatedTime = Math.max(2000, (textLength / 12.6) * 1000);
              setTimeout(() => {
                setTimeout(() => {
                  dispatch({ type: 'TTS_ENDED' });
                }, 400);
              }, estimatedTime);
              return null;
            }
            return res.blob();
          })
          .then(audioBlob => {
            // 에러 발생 시 null이 반환될 수 있음
            if (!audioBlob) {
              return;
            }
            // TTS API 응답 시간 측정 및 평균 계산
            const ttsResponseTime = performance.now() - ttsStartTime;
            ttsResponseTimeRef.current.push(ttsResponseTime);
            
            // 최근 5개 응답 시간의 평균 계산 (너무 오래된 데이터 제외)
            if (ttsResponseTimeRef.current.length > 5) {
              ttsResponseTimeRef.current.shift();
            }
            const avgResponseTime = ttsResponseTimeRef.current.reduce((a, b) => a + b, 0) / ttsResponseTimeRef.current.length;
            averageTtsResponseTimeRef.current = avgResponseTime;
            
            
            // TTS 오디오를 adapter에 저장 (답변 저장 시 사용)
            // 현재 질문의 turn number를 추정 (runtime.currentTurnIndex + 1)
            if (adapter instanceof GeminiAdapter && adapter.setQuestionAudio) {
              const currentTurnNumber = runtime.currentTurnIndex + 1;
              adapter.setQuestionAudio(currentTurnNumber, audioBlob);
            }
            
            const audioUrl = URL.createObjectURL(audioBlob);
            const audioElement = new Audio(audioUrl);
            currentAudioElementRef.current = audioElement;
            
            // 오디오 재생 속도는 TTS API에서 이미 speed: 1.05로 설정됨
            
            audioElement.onended = () => {
              URL.revokeObjectURL(audioUrl);
              isQuestionPlayingRef.current = false;
              currentAudioElementRef.current = null;
              
              // 종료 멘트인 경우 TTS 재생 완료 후 처리
              if ((window as any).__completionTTSFinished) {
                (window as any).__completionTTSFinished();
                (window as any).__completionTTSFinished = null;
                return; // TTS_ENDED는 dispatch하지 않음 (이미 completing 상태로 전환됨)
              }
              
              // Intentional pause: 400ms after TTS ends for calm rhythm
              setTimeout(() => {
                dispatch({ type: 'TTS_ENDED' });
              }, 400);
            };
            
            audioElement.onerror = (error) => {
              URL.revokeObjectURL(audioUrl);
              isQuestionPlayingRef.current = false;
              currentAudioElementRef.current = null;
              
              // TTS_EARLY_ACTIVATION 타이머 클리어
              if (ttsEarlyActivationTimerRef.current) {
                clearTimeout(ttsEarlyActivationTimerRef.current);
                ttsEarlyActivationTimerRef.current = null;
              }
              
              const textLength = text.length;
              const estimatedTime = Math.max(2000, textLength * 57); // 1.05배 빠르게 조정 (60/1.05≈57)
              setTimeout(() => {
                // Intentional pause: 400ms after TTS ends for calm rhythm
                setTimeout(() => {
                  dispatch({ type: 'TTS_ENDED' });
                }, 400);
              }, estimatedTime);
            };
            
            // 즉시 재생 시도
            audioElement.play().catch((error) => {
              URL.revokeObjectURL(audioUrl);
              isQuestionPlayingRef.current = false;
              currentAudioElementRef.current = null;
              
              // TTS_EARLY_ACTIVATION 타이머 클리어
              if (ttsEarlyActivationTimerRef.current) {
                clearTimeout(ttsEarlyActivationTimerRef.current);
                ttsEarlyActivationTimerRef.current = null;
              }
              
              const textLength = text.length;
              const estimatedTime = Math.max(2000, textLength * 57); // 1.05배 빠르게 조정
              setTimeout(() => {
                // Intentional pause: 400ms after TTS ends for calm rhythm
                setTimeout(() => {
                  dispatch({ type: 'TTS_ENDED' });
                }, 400);
              }, estimatedTime);
            });
          })
          .catch((error) => {
            // 네트워크 에러 등은 조용히 처리
            // TTS 실패 시 텍스트 길이 기반 딜레이로 진행 (설문은 계속 진행)
            isQuestionPlayingRef.current = false;
            currentAudioElementRef.current = null;
            
            const textLength = text.length;
            // 평균 읽기 속도: 150 words/min = 약 2.5 words/sec = 약 12 chars/sec
            const estimatedTime = Math.max(2000, (textLength / 12.6) * 1000);
            setTimeout(() => {
              // Intentional pause: 400ms after TTS ends for calm rhythm
              setTimeout(() => {
                dispatch({ type: 'TTS_ENDED' });
              }, 400);
            }, estimatedTime);
          });
      }
    });

    return () => {
      adapter.disconnect();
      // 컴포넌트 언마운트 시 타이머 클리어
      if (ttsEarlyActivationTimerRef.current) {
        clearTimeout(ttsEarlyActivationTimerRef.current);
        ttsEarlyActivationTimerRef.current = null;
      }
    };
  }, [adapter, dispatch]);

  // Handle recording timer
  useEffect(() => {
    if (state === 'recording') {
      const timer = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
      setRecordingTimer(timer);
    } else {
      if (recordingTimer) {
        clearInterval(recordingTimer);
        setRecordingTimer(null);
      }
      setRecordingDuration(0);
    }

    return () => {
      if (recordingTimer) {
        clearInterval(recordingTimer);
      }
    };
  }, [state]);

  // Handle transcript display timeout
  const transcriptBufferRef = useRef<string>('');
  useEffect(() => {
    transcriptBufferRef.current = runtime.transcriptBuffer || '';
  }, [runtime.transcriptBuffer]);

  useEffect(() => {
    const currentBuffer = transcriptBufferRef.current;
    if (currentBuffer && state === 'processing_response') {
      setShowTranscript(true);
      const timeout = setTimeout(() => {
        setShowTranscript(false);
      }, 5000); // 타이핑 효과를 위해 시간 연장
      return () => {
        clearTimeout(timeout);
      };
    } else if (!currentBuffer) {
      setShowTranscript(false);
    }
  }, [state]);

  // Handle summary
  useEffect(() => {
    if (turns.length > 0) {
      const isLastTurn = runtime.currentTurnIndex >= turns.length - 1;
      if (isLastTurn && state === 'idle_ready_to_record' && runtime.currentTurnIndex >= turns.length) {
        const summary = "You mentioned that you love the texture and how it feels on your skin, and that your skin feels smoother and more hydrated. Is this correct?";
        dispatch({ type: 'SUMMARY_READY', summaryText: summary });
      }
    }
  }, [state, runtime.currentTurnIndex, turns.length, dispatch]);

  // Handle completion - 이제 handleCompletion에서 직접 처리하므로 제거

  const handleStart = useCallback(async () => {
    if (!campaign || !surveyId) return;
    
    console.log('[SURVEY] handleStart called - starting survey');
    dispatch({ type: 'START' });
    setIsCompact(true);
    
    // Connect to Realtime API and start the interview
    try {
      // 1. sessionId와 responseId 생성 (스타트 버튼 클릭 시 생성)
      let createdSessionId = sessionId;
      let createdResponseId = responseId;
      
      // 세션이 없으면 생성
      if (!createdSessionId && surveyId) {
        const timestamp = Date.now();
        const randomStr = Math.random().toString(36).substring(2, 11);
        const newSessionId = `session_${timestamp}_${randomStr}`;
        createdSessionId = newSessionId;
        setSessionId(newSessionId);
        
        // 토큰 저장
        createAndStoreToken(surveyId, surveyId, newSessionId);
      }
      
      // Session 레코드 생성
      if (createdSessionId) {
        try {
      const sessionRes = await fetch('/api/log/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
              session_id: createdSessionId,
          device_info: {
                userAgent: typeof window !== 'undefined' ? navigator.userAgent : '',
                language: typeof window !== 'undefined' ? navigator.language : 'en',
                screenWidth: typeof window !== 'undefined' ? window.screen.width : 0,
                screenHeight: typeof window !== 'undefined' ? window.screen.height : 0,
          },
        }),
      });

      if (!sessionRes.ok) {
        // 계속 진행 (세션 저장 실패해도 설문은 진행 가능)
          }
        } catch (sessionError) {
          // 세션 저장 실패해도 계속 진행
        }
      }

      // 2. Response 레코드 생성 (응답 저장을 위해) - 반드시 생성되어야 함
      // responseId가 없으면 response_turns가 저장되지 않으므로 반드시 확보해야 함
      if (!createdResponseId && createdSessionId && surveyId) {
        try {
          const responseRes = await fetch('/api/log/save-response', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              survey_id: surveyId,
              session_id: createdSessionId,
              transcript: '',
              response_turns: [],
              extracted_slots: {},
              device_info: {
                userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
                language: typeof navigator !== 'undefined' ? navigator.language : 'en',
              },
            }),
          });

          if (responseRes.ok) {
            try {
              const responseData = await responseRes.json();
              if (responseData?.response_id) {
                createdResponseId = responseData.response_id;
                setResponseId(createdResponseId);
              }
            } catch (jsonError) {
            }
          } else {
            const errorText = await responseRes.text().catch(() => 'Unknown error');
            
            // 최종 시도: 다시 한 번 조회
            try {
              const { data: existingResponse } = await supabase
                .from('responses')
                .select('id')
                .eq('session_id', createdSessionId)
                .eq('survey_id', surveyId)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
              
              if (existingResponse?.id) {
                createdResponseId = existingResponse.id;
                setResponseId(createdResponseId);
              }
            } catch (queryError) {
            }
          }
        } catch (fetchError) {
          // 최종 시도: 다시 한 번 조회
          try {
            const { data: existingResponse } = await supabase
              .from('responses')
              .select('id')
              .eq('session_id', createdSessionId)
              .eq('survey_id', surveyId)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            
            if (existingResponse?.id) {
              createdResponseId = existingResponse.id;
              setResponseId(createdResponseId);
            }
          } catch (queryError) {
          }
        }
      }
      
      // responseId가 없으면 설문을 진행할 수 없음 (response_turns 저장 불가)
      if (!createdResponseId) {
        dispatch({ type: 'ERROR', error: 'Failed to initialize survey. Please refresh the page.' });
        return;
      }
      

      // 2. Pass survey turns to adapter for natural conversation
      // Set survey turns, purpose, and campaign for GeminiAdapter
      if (adapter instanceof GeminiAdapter) {
        if (adapter.setSurveyTurns) {
          adapter.setSurveyTurns(turns);
        }
        if (adapter.setPurpose && campaign.purpose) {
          adapter.setPurpose(campaign.purpose);
        }
        if (adapter.setCampaign) {
          adapter.setCampaign(campaign);
        }
        // Set session info for saving turns - 반드시 호출되어야 함
        // responseId가 없으면 위에서 이미 에러 처리했으므로 여기서는 반드시 있어야 함
        if (!createdSessionId || !createdResponseId) {
          dispatch({ type: 'ERROR', error: 'Failed to initialize survey. Please refresh the page.' });
          return;
        }
        
        if (!adapter.setSessionInfo) {
          dispatch({ type: 'ERROR', error: 'Survey adapter error. Please refresh the page.' });
          return;
        }
        
        // 반드시 호출되어야 함 (이미 세션 시작 시 호출했을 수 있지만, 확실히 하기 위해 다시 호출)
        adapter.setSessionInfo(createdSessionId, createdResponseId);
      }
      
      // 4. Connect to adapter
      try {
        await adapter.connect();
        // Realtime API will automatically start the conversation
        // It will naturally weave in core questions during the voice-to-voice conversation
      } catch (connectError) {
        dispatch({ 
          type: 'ERROR', 
          error: `Failed to connect to survey service: ${connectError instanceof Error ? connectError.message : String(connectError)}` 
        });
        return;
      }
    } catch (error) {
      // 최상위 에러 처리
      dispatch({ 
        type: 'ERROR', 
        error: `An unexpected error occurred: ${error instanceof Error ? error.message : String(error)}` 
      });
    }
  }, [adapter, turns, campaign, surveyId, sessionId, responseId]);

  const handleRecordToggle = useCallback(async () => {
    // completion_ready 상태에서는 녹음을 시작하지 않음
    if (state === 'completion_ready') {
      return; // 녹음 시작 불가
    }
    if (state === 'idle_ready_to_record') {
      // TTS 재생 중이면 중지
      if (isQuestionPlayingRef.current && currentAudioElementRef.current) {
        currentAudioElementRef.current.pause();
        currentAudioElementRef.current.currentTime = 0;
        isQuestionPlayingRef.current = false;
        currentAudioElementRef.current = null;
        
        // TTS_EARLY_ACTIVATION 타이머도 클리어
        if (ttsEarlyActivationTimerRef.current) {
          clearTimeout(ttsEarlyActivationTimerRef.current);
          ttsEarlyActivationTimerRef.current = null;
        }
      }
      
      try {
        dispatch({ type: 'RECORD_TOGGLE_ON' });
        await adapter.startRecording();
      } catch (error: unknown) {
        const err = error as { name?: string; message?: string };
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          dialog.warning('Microphone permission is required. Please allow access and try again.', 'Permission Required');
        } else {
          dispatch({ type: 'ERROR', error: String(error) });
        }
        dispatch({ type: 'REALTIME_RECONNECTED' }); // Reset to ready state
      }
    } else if (state === 'recording') {
      dispatch({ type: 'RECORD_TOGGLE_OFF' });
      try {
        const result = await adapter.stopRecording();
        // Intentional pause: 500ms after recording stops - system is "considering" the answer
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Gemini API는 stopRecording에서 응답을 생성하므로 여기서는 전사만 저장
        if (result.transcript) {
          // 전사와 응답은 이미 GeminiAdapter에서 처리됨
          // 여기서는 상태만 업데이트
          dispatch({ type: 'RESPONSE_FINAL', text: result.transcript, extracted: result.extracted });
          
          // 진행 상태 저장
          if (surveyId) {
            updateTokenProgress(surveyId, {
              currentTurnIndex: runtime.currentTurnIndex + 1,
              completed: false,
            });
          }
        } else {
          // Empty transcript - 그냥 대기 상태로
          dispatch({ type: 'REALTIME_RECONNECTED' });
        }
      } catch (error) {
        dispatch({ type: 'ERROR', error: String(error) });
      }
    }
  }, [state, adapter, surveyId, runtime.currentTurnIndex]);

  const handleChoiceSelect = useCallback((choice: string) => {
    dispatch({ type: 'RESPONSE_FINAL', text: choice });
    dispatch({ type: 'FOLLOWUP_NONE' });
  }, []);

  const handleNumericSelect = useCallback((value: number) => {
    dispatch({ type: 'RESPONSE_FINAL', text: value.toString() });
    dispatch({ type: 'FOLLOWUP_NONE' });
  }, []);

  const handleSummaryConfirm = useCallback(async (confirmed: boolean) => {
    if (!confirmed || !surveyId || !sessionId || !campaign) {
      dispatch({ type: 'CONFIRM_NO' });
      return;
    }

    try {
      // 전체 응답을 Supabase에 저장 (비정규화 구조)
      // TODO: Survey 직접 접근 시 응답 저장 로직 수정 필요
      // 현재는 임시로 건너뜀
      dispatch({ type: 'SAVE_SUCCESS' });
    } catch (error) {
      dispatch({ type: 'ERROR', error: 'Failed to save response' });
    }
  }, [surveyId, sessionId, campaign]);

  const handleCompletion = useCallback(async () => {
    if (!sessionId || !surveyId || !adapter || !slug) {
      return;
    }

    try {
      dispatch({ type: 'SAVE_SUCCESS' });

      let questionAnswerText = '';
      let transcript = '';
      
      try {
        const { data: responseData, error: responseError } = await supabase
        .from('responses')
        .select(`
          id,
          response_turns (
            question_text,
            answer_text,
              turn_number,
              question_intent
          )
        `)
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(1)
          .maybeSingle();

        if (responseError) {
          // 에러는 무시하고 계속 진행
        }

      if (responseData?.response_turns && Array.isArray(responseData.response_turns)) {
        const sortedTurns = responseData.response_turns
          .sort((a: any, b: any) => a.turn_number - b.turn_number);
        
        questionAnswerText = sortedTurns
          .map((turn: any) => {
            const q = turn.question_text || '';
            const a = turn.answer_text || '';
              const intent = turn.question_intent ? `[${turn.question_intent}]` : '';
              return `${intent ? intent + ' ' : ''}Q: ${q}\nA: ${a}`;
          })
          .join('\n\n');
        }
      } catch (error) {
        // 에러는 무시하고 계속 진행
      }

      transcript = questionAnswerText;
      if (adapter instanceof GeminiAdapter && 'getConversationTranscript' in adapter) {
        try {
        const conversationTranscript = (adapter as any).getConversationTranscript();
        if (conversationTranscript && conversationTranscript.trim()) {
          transcript = conversationTranscript;
        }
        } catch (error) {
          // 에러는 무시하고 계속 진행
      }
      }
      const { data: surveyData, error: surveyError } = await supabase
        .from('surveys')
        .select('product_id, brand_id')
        .eq('id', surveyId)
        .single();

      if (!surveyData?.brand_id) {
        // 브랜드 정보가 없어도 done 페이지로 이동
        removeToken(surveyId);
        router.push(`/${slug}/done`);
        return;
      }

      let summaryData = null;
      
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        
      const summaryRes = await fetch('/api/gemini/generate-summary-recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transcript || questionAnswerText,
          productId: surveyData.product_id,
          brandId: surveyData.brand_id,
        }),
          signal: controller.signal,
      });

        clearTimeout(timeoutId);

      if (summaryRes.ok) {
          summaryData = await summaryRes.json();
        }
      } catch (error) {
        // 에러는 무시하고 fallback 사용
      }

      if (!summaryData) {
        try {
          const { data: otherProducts } = await supabase
            .from('products')
            .select('id, name')
            .eq('brand_id', surveyData.brand_id)
            .neq('id', surveyData.product_id)
            .limit(3);
          
          const fallbackRecommendations = (otherProducts || []).map((p: any) => ({
            product_id: p.id,
            product_name: p.name,
            reason: `This product complements the current product well and can be used together in your skincare routine.`,
          }));
          
          summaryData = {
            summary: transcript && transcript.trim() 
              ? "Thank you for your feedback. We appreciate your time and will use your input to improve our products."
              : "No survey data available for analysis.",
            recommendations: fallbackRecommendations,
          };
        } catch (fallbackError) {
          summaryData = {
            summary: "Thank you for your feedback.",
            recommendations: [],
          };
        }
      }
        
      // 4. sessions 테이블에 저장 및 id 가져오기 (서버 API를 통해 업데이트 - RLS 우회)
      const updatePayload: any = {
        completed_at: new Date().toISOString(),
            summary_recommendations: summaryData,
      };
      
      let updatedSession: any = null;
      let updateError: any = null;
      const maxRetries = 3;
      
      // 서버 API를 통해 세션 업데이트 (RLS 우회)
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const updateResponse = await fetch('/api/log/sessions', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              session_id: sessionId,
              ...updatePayload,
            }),
          });
          
          if (updateResponse.ok) {
            const result = await updateResponse.json();
            updatedSession = result;
            updateError = null;
            break;
          } else {
            const errorText = await updateResponse.text();
            updateError = { message: `API returned ${updateResponse.status}: ${errorText}` };
            
            if (attempt < maxRetries) {
              const waitTime = 1000 * attempt;
              await new Promise(resolve => setTimeout(resolve, waitTime));
            }
          }
        } catch (fetchError) {
          updateError = { message: `Fetch error: ${fetchError instanceof Error ? fetchError.message : 'Unknown error'}` };
          
          if (attempt < maxRetries) {
            const waitTime = 1000 * attempt;
            await new Promise(resolve => setTimeout(resolve, waitTime));
          }
        }
      }
      
      // 5. Issue coupon (after all session info is saved, before redirecting to Done page)
      // Issue coupon when session info is safely saved
      if (updatedSession?.id) {
        try {
          const couponResponse = await fetch('/api/coupons/issue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: sessionId }),
          });
          
          if (couponResponse.ok) {
            const couponData = await couponResponse.json();
            console.log('[COMPLETION] Coupon issued:', couponData.coupon?.coupon_code);
          } else {
            // 쿠폰 발행 실패해도 설문 완료는 진행 (에러는 조용히 처리)
            console.warn('[COMPLETION] Coupon issuance failed, but continuing...');
          }
        } catch (couponError) {
          // 쿠폰 발행 실패해도 설문 완료는 진행 (에러는 조용히 처리)
          console.warn('[COMPLETION] Coupon issuance error, but continuing:', couponError);
        }
      }
      
      // 6. Modal API로 분석 요청 (sessions.id (UUID)를 session_uuid로 전송) - 백그라운드로 처리
      // 응답을 기다리지 않고 바로 넘어감 (분석은 서버에서 비동기로 처리됨)
      // Modal API는 sessions.id (UUID 형식)를 받습니다
      if (updatedSession?.id) {
        const sessionUuid = updatedSession.id; // sessions.id는 UUID 형식
        // fire-and-forget: 응답을 기다리지 않고 바로 넘어감
          fetch('/api/modal/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionUuid }), // sessions.id (UUID)를 session_uuid로 전송
        })
          .then((response) => {
            if (!response.ok) {
              // 에러는 무시
            }
            return response.json();
          })
          .then(() => {
            // 성공
          })
          .catch(() => {
            // 에러는 무시
          });
        }

      removeToken(surveyId);
      router.push(`/${slug}/done?sessionId=${sessionId}`);
    } catch (error) {
      try {
        removeToken(surveyId);
      } catch (e) {
        // ignore
      }
      router.push(`/${slug}/done?sessionId=${sessionId}`);
    }
  }, [sessionId, surveyId, adapter, supabase, slug, router]);

  // Calculate derived values (after all hooks, before conditional rendering)
  const currentTurn = turns.length > 0 && runtime.currentTurnIndex < turns.length 
    ? turns[runtime.currentTurnIndex] 
    : null;

  // 에러 상태 확인 (로딩 중이든 아니든 에러가 있으면 표시)
  if (state === 'error' && runtime.error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="mb-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-red-100 flex items-center justify-center">
              <span className="text-2xl">⚠️</span>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 mb-2">Error Loading Survey</h2>
          <p className="text-slate-600 text-base mb-4">
            {runtime.error}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Refresh Page
          </button>
        </div>
      </div>
    );
  }

  // 로딩 상태 확인
  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          {/* Conversational wait state - no spinner */}
          <p className="text-slate-500 text-base sm:text-lg">
            Loading
            <span className="inline-block ml-1 animate-pulse">.</span>
            <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
            <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
          </p>
        </div>
      </div>
    );
  }

  // completing 상태일 때 로딩 화면 표시
  if (state === 'completing') {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="mb-6">
            <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 mb-2">Processing your survey</h2>
          <p className="text-slate-600 text-base">
            Analyzing your responses and generating recommendations
            <span className="inline-block ml-1 animate-pulse">.</span>
            <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
            <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
          </p>
        </div>
      </div>
    );
  }

  // Entry state
  if (state === 'prestart') {
    if (!campaign) {
      return (
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="text-center">
            {/* Conversational wait state - no spinner */}
            <p className="text-slate-500 text-sm sm:text-base">
              Loading
              <span className="inline-block ml-1 animate-pulse">.</span>
              <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
              <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
            </p>
          </div>
        </div>
      );
    }
    
    // 설문 목적에 맞는 강점 표시
    const getPurposeTitle = (purpose?: string) => {
      switch (purpose) {
        case 'product_decision':
          return 'Product Decision Survey';
        case 'message_decision':
          return 'Message Decision Survey';
        case 'portfolio_decision':
          return 'Portfolio Decision Survey';
        default:
          return 'Voice Survey';
      }
    };

    const getPurposeDescription = (purpose?: string) => {
      switch (purpose) {
        case 'product_decision':
          return 'Help us understand product strengths and areas for improvement';
        case 'message_decision':
          return 'Help us find the most effective marketing message';
        case 'portfolio_decision':
          return 'Help us determine the product positioning';
        default:
          return 'Voice survey';
      }
    };

    // 예상 시간 포맷팅
    const formatEstimatedTime = (seconds?: number) => {
      if (!seconds) return null;
      const minutes = Math.floor(seconds / 60);
      const remainingSeconds = seconds % 60;
      if (minutes === 0) {
        return `${remainingSeconds} sec`;
      } else if (remainingSeconds === 0) {
        return `${minutes} min`;
      } else {
        return `${minutes} min ${remainingSeconds} sec`;
      }
    };

    const displayBenefits = campaign.productKeyBenefits?.slice(0, 3) || [];
    const displayIngredients = campaign.productIngredients?.slice(0, 2) || [];
    
    const estimatedTimeText = formatEstimatedTime(campaign.estimatedTime);
    
    return (
      <SurveyShell>
        <div className="flex-1 flex flex-col min-h-screen">
          {/* Fixed top navigation - brand logo and name */}
          <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-4 sm:py-5 animate-slide-down-fade-in">
            <div className="max-w-2xl mx-auto flex items-center gap-3 sm:gap-4">
              {campaign.brandLogoUrl && (
                <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-lg overflow-hidden bg-slate-50 border border-slate-200">
                  <img
                    src={campaign.brandLogoUrl}
                    alt={campaign.brandName}
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <p className="text-base sm:text-lg text-slate-700 font-medium">
                {campaign.brandName}
              </p>
            </div>
          </div>

          {/* Main content - centered */}
          <div className="flex-1 flex items-center justify-center px-4 sm:px-6">
            <div className="w-full max-w-2xl mx-auto">
              <div className="flex flex-col items-center space-y-7 sm:space-y-9">
                {/* Product image - will animate into header thumbnail on start */}
                {campaign.productImageUrl ? (
                  <div className="w-72 h-72 sm:w-80 sm:h-80 md:w-96 md:h-96 aspect-square rounded-xl overflow-hidden bg-slate-50 shadow-sm animate-image-slide-fade">
                    <img
                      src={campaign.productImageUrl}
                      alt={campaign.productName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : null}

                {/* Product name - centered, balanced spacing */}
                <div className="w-full text-center animate-fade-in-up" style={{ animationDelay: '0.2s', animationFillMode: 'both' }}>
                  <h2 className="text-2xl sm:text-3xl font-medium text-slate-700">
                    {campaign.productName}
                  </h2>
                </div>

                {/* Survey description - conversational opening, center-aligned */}
                <div className="text-center space-y-4 w-full pt-2 animate-fade-in-up" style={{ animationDelay: '0.4s', animationFillMode: 'both' }}>
                  <p className="text-base sm:text-lg text-slate-600 max-w-lg mx-auto leading-relaxed">
                    {getPurposeDescription(campaign.purpose)}
                  </p>
                </div>

                {/* Key benefits - muted text lines only, no chips or dividers */}
                {displayBenefits.length > 0 && (
                  <div className="w-full max-w-lg space-y-2.5 pt-2 animate-fade-in-up" style={{ animationDelay: '0.5s', animationFillMode: 'both' }}>
                    {displayBenefits.map((benefit, idx) => (
                      <p key={idx} className="text-sm sm:text-base text-slate-500 leading-relaxed text-center">
                        {benefit}
                      </p>
                    ))}
                  </div>
                )}

                {/* Start button - invitation, not command - larger size (2.5x), muted saturation */}
                <div className="pt-8 sm:pt-10 animate-fade-in-up" style={{ animationDelay: '0.7s', animationFillMode: 'both' }}>
                  <button
                    onClick={handleStart}
                    className="px-16 sm:px-20 py-4 sm:py-5 text-white rounded-lg font-medium text-lg sm:text-xl transition-all duration-300 shadow-sm"
                    style={{ 
                      backgroundColor: 'rgb(100, 116, 139)', // slate-500 - muted blue-gray
                      filter: 'saturate(0.6) brightness(1.1)', // Lower saturation, slightly brighter
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgb(71, 85, 105)'; // slate-600 on hover
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgb(100, 116, 139)'; // slate-500
                    }}
                  >
                    Start
                  </button>
                  
                </div>
              </div>
            </div>
          </div>

          {/* Fixed bottom meta information */}
          <div className="sticky bottom-0 bg-white/90 backdrop-blur-sm border-t border-slate-200 px-4 sm:px-6 py-4 sm:py-5 animate-slide-up-fade-in">
            <div className="max-w-2xl mx-auto">
              <div className="text-center space-y-1.5">
                {estimatedTimeText && (
                  <p className="text-sm text-slate-400">
                    This will take about {estimatedTimeText.toLowerCase()}.
                  </p>
                )}
                <p className="text-sm text-slate-400">
                  There are no right or wrong answers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </SurveyShell>
    );
  }

  // Survey state
  if (!campaign) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading survey...</p>
        </div>
      </div>
    );
  }

  return (
    <>
    <SurveyShell>
      <ProductHeader campaign={campaign} isCompact={isCompact} />
      <ProgressBar progress={runtime.progressValue0to1} />
      
      {/* Conversation zone: same layout as start page, ~60-70% viewport height */}
      <div className="flex-1 flex flex-col" style={{ minHeight: '60vh' }}>
        {state === 'summary_confirm' && runtime.summaryText ? (
          <SummaryConfirm
            summary={runtime.summaryText}
            onConfirm={handleSummaryConfirm}
            disabled={state !== 'summary_confirm'}
          />
        ) : state === 'transitioning_start' ? (
          <div className="flex-1 flex items-center justify-center">
            {/* Conversational wait state - text-based feedback, subtle animation */}
            <div className="text-center">
              <p className="text-slate-500 text-base sm:text-lg animate-fade-in">
                Just a moment
                <span className="inline-block ml-1 animate-pulse">.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
              </p>
            </div>
          </div>
        ) : (currentTurn || runtime.currentQuestionText) ? (
          <div className="animate-smooth-appear">
            <QuestionCard
              question={runtime.currentQuestionText || currentTurn?.text || ''}
              isPlayingTTS={state === 'playing_question_tts'}
              productImageUrl={campaign.productImageUrl}
            />
            
            {showTranscript && (
              <TranscriptPeek
                text={runtime.transcriptBuffer}
                confidence={0.85}
                show={showTranscript}
              />
            )}

            {/* Record button - visually connected to question, not pushed too far down */}
            <div className="pb-12 sm:pb-16 animate-fade-in">
              {currentTurn?.type === 'choice' && currentTurn.choices ? (
                <ChoiceButtons
                  choices={currentTurn.choices}
                  onSelect={handleChoiceSelect}
                  disabled={state !== 'idle_ready_to_record'}
                />
              ) : currentTurn?.type === 'numeric' ? (
                <NumericScale
                  min={currentTurn.min || 0}
                  max={currentTurn.max || 10}
                  onSelect={handleNumericSelect}
                  disabled={state !== 'idle_ready_to_record'}
                />
              ) : (
                <RecordButton
                  isRecording={state === 'recording'}
                  recordingDuration={recordingDuration}
                  disabled={state !== 'completion_ready' && state !== 'idle_ready_to_record' && state !== 'recording'}
                  isProcessing={state === 'processing_response'}
                  isCompletion={state === 'completion_ready'}
                  onClick={state === 'completion_ready' ? handleCompletion : handleRecordToggle}
                />
              )}
            </div>
          </div>
        ) : null}
      </div>

      {state === 'error' && (
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-red-50/80 border-t border-red-200/60">
          <p className="text-sm sm:text-base text-red-700 text-center">
            {runtime.error || 'An error occurred. Please refresh the page.'}
          </p>
        </div>
      )}
    </SurveyShell>
    <Dialog
      isOpen={dialog.isOpen}
      onClose={dialog.closeDialog}
      {...dialog.options}
    />
    </>
  );
}
