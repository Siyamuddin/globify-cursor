import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { analyzeSurveyResponses } from '@/lib/analytics/analyzer';
import { validateResponses, checkMinimumResponses } from '@/lib/realtime/validation';

/**
 * POST /api/realtime/analyze
 * 실시간 분석 서비스
 * 
 * Supabase Realtime을 통해 responses 또는 response_turns 변경을 감지하면
 * 자동으로 분석을 실행하고 survey_insights를 업데이트합니다.
 * 
 * 사용 방법:
 * 1. Supabase Realtime 구독 설정 (클라이언트 또는 서버)
 * 2. responses 또는 response_turns 변경 감지
 * 3. 이 API를 호출하여 분석 실행
 * 
 * 또는 Database Trigger에서 직접 호출 가능
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      survey_id, 
      session_id, 
      trigger_type = 'session_completion' // 'session_completion' | 'manual'
    } = body;

    if (!survey_id) {
      return NextResponse.json(
        { error: 'survey_id is required' },
        { status: 400 }
      );
    }

    // 1. Survey 정보 조회 (purposes 확인)
    const { data: survey, error: surveyError } = await supabaseServer
      .from('surveys')
      .select('id, purposes')
      .eq('id', survey_id)
      .single();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    const purposes = survey.purposes || [];
    if (purposes.length === 0) {
      return NextResponse.json(
        { error: 'Survey has no purposes configured' },
        { status: 400 }
      );
    }

    // 2. 완료된 세션의 응답만 조회
    // session_id 형식: session_${timestamp}_${surveyNumber}_${userSessionId}
    // summary_recommendations가 null이 아닌 것만 조회 (완료된 세션)
    // 추가 검증: completed_at이 null이 아닌 세션만 (이중 검증)
    const { data: allSessions, error: sessionsError } = await supabaseServer
      .from('sessions')
      .select('session_id, summary_recommendations, completed_at')
      .not('summary_recommendations', 'is', null)
      .not('completed_at', 'is', null);

    if (sessionsError) {
      return NextResponse.json(
        { error: 'Failed to fetch completed sessions' },
        { status: 500 }
      );
    }

    // 신빙성 검증: completed_at이 최근 30일 이내인 세션만 (오래된 데이터 제외)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const completedSessionIds = (allSessions || [])
      .filter(s => {
        if (!s.completed_at) return false;
        const completedAt = new Date(s.completed_at);
        return completedAt >= thirtyDaysAgo;
      })
      .map(s => s.session_id);

      // 3. 완료된 세션의 Responses 데이터만 조회
      // 신빙성 검증: transcript가 있고 최소 길이를 만족하는 응답만
      let responses: any[] = [];
      if (completedSessionIds.length > 0) {
        const { data: responsesData, error: responsesError } = await supabaseServer
          .from('responses')
          .select(`
            id,
            transcript,
            extracted_slots,
            sentiment,
            intent_score,
            themes,
            gpt_analysis,
            voice_analysis,
            response_turns (
              turn_number,
              answer_text,
              question_text,
              question_intent,
              metadata
            )
          `)
          .eq('survey_id', survey_id)
          .in('session_id', completedSessionIds)
          .not('transcript', 'is', null);

        if (responsesError) {
          return NextResponse.json(
            { error: 'Failed to fetch responses' },
            { status: 500 }
          );
        }

        // 추가 검증: transcript가 최소 10자 이상인 응답만 (의미 있는 응답만)
        const rawResponses = responsesData || [];
        
        // 데이터 검증
        const validation = validateResponses(rawResponses);
        responses = validation.valid;
        
        // 검증 실패한 응답 로깅
        if (validation.invalid.length > 0) {
          console.warn(
            `Filtered out ${validation.invalid.length} invalid responses:`,
            validation.invalid.map((i) => i.errors).flat()
          );
        }
        
        // 경고 로깅
        if (validation.warnings.length > 0) {
        }
      }
      
      // 최소 응답 수 확인
      const minResponsesCheck = checkMinimumResponses(responses.length, 3);
      if (minResponsesCheck.warnings.length > 0) {
      }

    // 4. 각 purpose별로 분석 실행 및 저장
    const analysisResults: Array<{
      purpose: string;
      success: boolean;
      insights?: any;
      error?: string;
    }> = [];

    for (const purpose of purposes) {
      try {
        // 분석 실행
        const insights = await analyzeSurveyResponses(
          responses,
          purpose as 'product_decision' | 'message_decision' | 'portfolio_decision'
        );

        // Supabase에 저장 (upsert)
        const { data: existingInsights, error: fetchError } = await supabaseServer
          .from('survey_insights')
          .select('id')
          .eq('survey_id', survey_id)
          .eq('purpose', purpose)
          .is('campaign_id', null)
          .maybeSingle();

        // 신빙성 검증: 최소 응답 수 확인 (너무 적은 데이터는 신뢰도 낮음)
        const MIN_RESPONSES_FOR_RELIABLE_ANALYSIS = 3;
        if (responses.length < MIN_RESPONSES_FOR_RELIABLE_ANALYSIS) {
          // 분석은 실행하되, 신뢰도 플래그 추가
        }

        const insightsData = {
          survey_id: survey_id,
          purpose: purpose,
          total_responses: responses.length,
          insights_data: insights,
          last_analyzed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          // 신뢰도 메타데이터 (향후 확장 가능)
          metadata: {
            reliable: responses.length >= MIN_RESPONSES_FOR_RELIABLE_ANALYSIS,
            min_responses_required: MIN_RESPONSES_FOR_RELIABLE_ANALYSIS,
            analyzed_at: new Date().toISOString(),
          },
        };

        if (existingInsights) {
          // UPDATE
          const { error: updateError } = await supabaseServer
            .from('survey_insights')
            .update(insightsData)
            .eq('id', existingInsights.id);

          if (updateError) {
            throw updateError;
          }
        } else {
          // INSERT
          const { error: insertError } = await supabaseServer
            .from('survey_insights')
            .insert(insightsData);

          if (insertError) {
            throw insertError;
          }
        }

        analysisResults.push({
          purpose,
          success: true,
          insights,
        });
      } catch (error: any) {
        analysisResults.push({
          purpose,
          success: false,
          error: error.message || 'Unknown error',
        });
      }
    }

    return NextResponse.json({
      success: true,
      survey_id,
      trigger_type,
      total_responses: responses.length,
      analysis_results: analysisResults,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/realtime/analyze
 * 분석 상태 확인
 */
export async function GET(request: NextRequest) {
  const surveyId = request.nextUrl.searchParams.get('survey_id');

  if (!surveyId) {
    return NextResponse.json(
      { error: 'survey_id is required' },
      { status: 400 }
    );
  }

  try {
    const { data: insights, error } = await supabaseServer
      .from('survey_insights')
      .select('purpose, total_responses, last_analyzed_at, updated_at')
      .eq('survey_id', surveyId)
      .is('campaign_id', null);

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch insights status' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      survey_id: surveyId,
      insights: insights || [],
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

