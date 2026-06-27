import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';
import { maskPersonalInfoInText } from '@/lib/utils/privacy';
import { preprocessResponseText } from '@/lib/utils/textPreprocessing';
import { translateTextForPrivacy } from '@/lib/utils/translate';

/**
 * GET /api/studio/responses
 * 현재 브랜드의 응답 목록 조회
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    // 캐시 저장을 위한 서비스 역할 키 클라이언트 (RLS 우회)
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { 
          success: true,
          responses: [],
          surveys: [],
          isEmpty: true,
          message: 'No responses yet. Create a survey and share it to start collecting responses.'
        },
        { status: 200 }
      );
    }

    // 설문지 ID 목록 조회 (브랜드 소유)
    const { data: brandSurveys, error: surveysError } = await supabase
      .from('surveys')
      .select('id')
      .eq('brand_id', brand.id);

    if (surveysError) {
      return NextResponse.json(
        { error: 'Failed to fetch surveys' },
        { status: 500 }
      );
    }

    const surveyIds = brandSurveys?.map(s => s.id) || [];
    
    if (surveyIds.length === 0) {
      return NextResponse.json({
        success: true,
        responses: [],
        surveys: [],
      });
    }

    // 설문지 목록 조회 (필터용 및 매핑용)
    const { data: surveys, error: surveysListError } = await supabase
      .from('surveys')
      .select('id, name')
      .eq('brand_id', brand.id)
      .order('created_at', { ascending: false });

    // 설문지 ID -> 이름 매핑 생성
    const surveyMap = new Map(surveys?.map(s => [s.id, s.name]) || []);

    // 완료된 세션만 조회 (summary_recommendations가 null이 아닌 세션)
    const { data: completedSessions, error: sessionsError } = await supabase
      .from('sessions')
      .select('session_id, summary_recommendations')
      .not('summary_recommendations', 'is', null);

    if (sessionsError) {
      return NextResponse.json(
        { error: 'Failed to fetch completed sessions' },
        { status: 500 }
      );
    }

    // 완료된 세션의 session_id 목록
    const completedSessionIds = completedSessions?.map(s => s.session_id) || [];

    // 완료된 세션이 없으면 빈 배열 반환
    if (completedSessionIds.length === 0) {
      return NextResponse.json({
        success: true,
        responses: [],
        surveys: surveys?.map(s => ({ id: s.id, name: s.name })) || [],
      });
    }

    // 완료된 세션의 응답만 조회 (survey_id 기준으로 필터링, response_turns도 함께 조회)
    // 개인정보는 extracted_slots에서 가져오되, 프론트엔드에서는 마스킹 처리
    let query = supabase
      .from('responses')
      .select(`
        id,
        survey_id,
        session_id,
        transcript,
        sentiment,
        intent_score,
        created_at,
        extracted_slots,
        response_turns (
          id,
          question_text,
          answer_text,
          turn_number,
          confidence
        )
      `)
      .in('survey_id', surveyIds)
      .in('session_id', completedSessionIds)
      .order('created_at', { ascending: false })
      .limit(500); // 세션별 그룹화를 위해 더 많은 데이터 조회

    if (surveyId && surveyId !== 'all') {
      query = query.eq('survey_id', surveyId);
    }

    const { data: responses, error: responsesError } = await query;

    if (responsesError) {
      return NextResponse.json(
        { error: 'Failed to fetch responses' },
        { status: 500 }
      );
    }

    // 데이터 포맷팅: response_turns의 질문-답변 쌍을 개별 항목으로 변환
    // forEach 대신 Promise.all과 map을 사용하여 async 처리
    const formattedResponses: any[] = [];
    
    if (!responses || responses.length === 0) {
      // responses가 없으면 빈 배열 반환
    } else {
      // 모든 response를 병렬로 처리
      const processedResponses = await Promise.all(
        responses.map(async (response) => {
      const surveyName = surveyMap.get(response.survey_id) || 'Unknown Survey';
      const turns = response.response_turns || [];
          const personalInfo = response.extracted_slots?.personal_info || null;
      
      if (Array.isArray(turns) && turns.length > 0) {
        // turn_number 순서로 정렬
        const sortedTurns = [...turns].sort((a, b) => (a.turn_number || 0) - (b.turn_number || 0));
        
            // 캐시된 마스킹된 응답 조회
            const turnIds = sortedTurns.map(t => t.id).filter(Boolean);
            const { data: cachedTurns } = turnIds.length > 0
              ? await supabase
                  .from('masked_response_turns')
                  .select('response_turn_id, masked_question_text, masked_answer_text')
                  .in('response_turn_id', turnIds)
              : { data: null };
            
            const cacheMap = new Map(
              (cachedTurns || []).map((ct: any) => [ct.response_turn_id, ct])
            );
            
            // 각 turn을 병렬로 처리 (캐시 확인 후 처리)
            const processedTurns = await Promise.all(
              sortedTurns.map(async (turn) => {
                // 캐시 확인
                const cached = turn.id ? cacheMap.get(turn.id) : null;
                
                let processedQuestion: string;
                let processedAnswer: string;
                
                if (cached) {
                  // 캐시에서 가져오기
                  processedQuestion = cached.masked_question_text || '';
                  processedAnswer = cached.masked_answer_text || '';
                } else {
                  // 캐시가 없으면 처리 후 저장
                  const rawQuestion = turn.question_text?.trim() || '';
                  const rawAnswer = turn.answer_text?.trim() || '';
          
                  // 1. 개인정보 마스킹
                  const maskedQuestion = maskPersonalInfoInText(rawQuestion, personalInfo);
                  const maskedAnswer = maskPersonalInfoInText(rawAnswer, personalInfo);
                  
                  // 2. 번역 (선택적, ENABLE_TRANSLATION=true일 때만)
                  const translatedQuestion = maskedQuestion ? await translateTextForPrivacy(maskedQuestion, 'ko') : '';
                  const translatedAnswer = maskedAnswer ? await translateTextForPrivacy(maskedAnswer, 'ko') : '';
                  
                  // 3. 번역된 텍스트에서 개인정보 재마스킹 (번역이 활성화된 경우만)
                  const enableTranslation = process.env.ENABLE_TRANSLATION === 'true';
                  const finalMaskedQuestion = enableTranslation 
                    ? maskPersonalInfoInText(translatedQuestion, personalInfo)
                    : translatedQuestion;
                  const finalMaskedAnswer = enableTranslation
                    ? maskPersonalInfoInText(translatedAnswer, personalInfo)
                    : translatedAnswer;
                  
                  // 4. 전처리
                  processedQuestion = preprocessResponseText(finalMaskedQuestion);
                  processedAnswer = preprocessResponseText(finalMaskedAnswer);
                  
                  // 캐시에 저장 (비동기, 에러 발생해도 계속 진행)
                  if (turn.id) {
                    // 비동기로 저장 (응답 속도에 영향 없음)
                    supabaseAdmin
                      .from('masked_response_turns')
                      .upsert({
                        response_turn_id: turn.id,
                        response_id: response.id,
                        turn_number: turn.turn_number || 0,
                        masked_question_text: processedQuestion,
                        masked_answer_text: processedAnswer,
                        updated_at: new Date().toISOString(),
                      }, {
                        onConflict: 'response_turn_id'
                      })
                      .then(({ error }) => {
                        if (error) {
                          console.warn('Failed to cache masked response turn:', error);
                        }
                      });
                  }
                }
                
                return {
              id: `${response.id}_${turn.turn_number}`,
              responseId: response.id,
              sessionId: response.session_id,
              surveyId: response.survey_id,
              surveyName: surveyName,
              turnNumber: turn.turn_number || 0,
                  question: processedQuestion,
                  answer: processedAnswer,
              date: new Date(response.created_at).toLocaleString('en-US', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              }),
              intent: response.intent_score || 0,
              sentiment: response.sentiment || 'neutral',
                };
              })
            );
            
            // 유효한 응답만 반환
            return processedTurns.filter(turn => turn.question || turn.answer);
      } else {
        // response_turns가 없으면 transcript만 표시
            const rawTranscript = response.transcript?.trim() || '';
            
            if (rawTranscript) {
              // 캐시 확인
              const { data: cachedResponse } = await supabase
                .from('masked_responses')
                .select('masked_transcript')
                .eq('response_id', response.id)
                .maybeSingle();
              
              let processedTranscript: string;
              
              if (cachedResponse?.masked_transcript) {
                // 캐시에서 가져오기
                processedTranscript = cachedResponse.masked_transcript;
              } else {
                // 캐시가 없으면 처리 후 저장
                // 1. 개인정보 마스킹
                const maskedTranscript = maskPersonalInfoInText(rawTranscript, personalInfo);
                
                // 2. 번역 (선택적, ENABLE_TRANSLATION=true일 때만)
                const translatedTranscript = await translateTextForPrivacy(maskedTranscript, 'ko');
                
                // 3. 번역된 텍스트에서 개인정보 재마스킹 (번역이 활성화된 경우만)
                const enableTranslation = process.env.ENABLE_TRANSLATION === 'true';
                const finalMaskedTranscript = enableTranslation
                  ? maskPersonalInfoInText(translatedTranscript, personalInfo)
                  : translatedTranscript;
                
                // 4. 전처리
                processedTranscript = preprocessResponseText(finalMaskedTranscript);
                
                // 캐시에 저장 (비동기, 에러 발생해도 계속 진행)
                supabaseAdmin
                  .from('masked_responses')
                  .upsert({
                    response_id: response.id,
                    masked_transcript: processedTranscript,
                    updated_at: new Date().toISOString(),
                  }, {
                    onConflict: 'response_id'
                  })
                  .then(({ error }) => {
                    if (error) {
                      console.warn('Failed to cache masked response:', error);
                    }
                  });
              }
              
              if (processedTranscript) {
                return [{
            id: response.id,
            responseId: response.id,
            sessionId: response.session_id,
            surveyId: response.survey_id,
            surveyName: surveyName,
            turnNumber: 0,
            question: '',
                  answer: processedTranscript,
            date: new Date(response.created_at).toLocaleString('en-US', {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            }),
            intent: response.intent_score || 0,
            sentiment: response.sentiment || 'neutral',
                }];
        }
      }
            return [];
          }
        })
      );
      
      // 모든 처리된 응답을 평탄화하여 추가
      processedResponses.forEach(responseArray => {
        formattedResponses.push(...responseArray);
    });
    }

    // 세션별 통계 계산
    const sessionIds = new Set<string>();
    const sessionResponses = new Map<string, any[]>();
    const now = new Date();
    const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);
    
    // 평균 응답 시간 계산 (response_turns의 confidence 값)
    let totalResponseTime = 0;
    let responseTimeCount = 0;
    
    responses?.forEach(response => {
      const sessionId = response.session_id;
      if (sessionId) {
        sessionIds.add(sessionId);
        if (!sessionResponses.has(sessionId)) {
          sessionResponses.set(sessionId, []);
        }
        sessionResponses.get(sessionId)!.push(response);
      }
      
      // response_turns의 confidence 값 수집 (응답 시간)
      if (response.response_turns && Array.isArray(response.response_turns)) {
        response.response_turns.forEach((turn: any) => {
          if (turn.confidence && turn.confidence > 0) {
            totalResponseTime += Number(turn.confidence);
            responseTimeCount++;
          }
        });
      }
    });

    // 최근 15분 내 세션 수 계산
    const recentSessions = responses?.filter(r => {
      const createdAt = new Date(r.created_at);
      return createdAt >= fifteenMinutesAgo;
    }) || [];
    const recentSessionIds = new Set(recentSessions.map(r => r.session_id));
    const recentSessionCount = recentSessionIds.size;

    // 세션별 평균 intent 계산 (responses.intent_score의 평균)
    let totalIntent = 0;
    let intentCount = 0;
    responses?.forEach(response => {
      if (response.intent_score && response.intent_score > 0) {
        totalIntent += Number(response.intent_score);
        intentCount++;
      }
    });
    const avgIntent = intentCount > 0 ? totalIntent / intentCount : 0;
    
    // 평균 응답 시간 계산 (초 단위)
    const avgResponseTime = responseTimeCount > 0 ? totalResponseTime / responseTimeCount : 0;

    // Promoter % 계산 (positive sentiment 비율)
    const positiveCount = responses?.filter(r => r.sentiment === 'positive').length || 0;
    const promoterPercent = responses && responses.length > 0 
      ? Math.round((positiveCount / responses.length) * 100) 
      : 0;

    return NextResponse.json({
      success: true,
      responses: formattedResponses,
      surveys: surveys?.map(s => ({ id: s.id, name: s.name })) || [],
      stats: {
        totalSessions: sessionIds.size,
        totalResponses: responses?.length || 0,
        avgIntent: avgIntent,
        promoterPercent: promoterPercent,
        recentSessionCount: recentSessionCount,
        avgResponseTime: avgResponseTime, // 평균 응답 시간 (초)
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

