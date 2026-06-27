import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { analyzeSurveyResponses } from '@/lib/analytics/analyzer';

/**
 * POST /api/studio/analyze/[surveyId]
 * 설문 응답 데이터를 분석하여 insights 생성 및 저장
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ surveyId: string }> }
) {
  try {
    const { surveyId } = await params;
    const purposeParam = request.nextUrl.searchParams.get('purpose');

    if (!surveyId) {
      return NextResponse.json(
        { error: 'Survey ID is required' },
        { status: 400 }
      );
    }

    if (!purposeParam) {
      return NextResponse.json(
        { error: 'Purpose parameter is required' },
        { status: 400 }
      );
    }

    // 1. Survey 정보 조회 (purposes 배열 확인)
    const { data: survey, error: surveyError } = await supabaseServer
      .from('surveys')
      .select('id, purposes')
      .eq('id', surveyId)
      .single();

    if (surveyError) {
      return NextResponse.json(
        { error: `Survey not found: ${surveyError.message}` },
        { status: 404 }
      );
    }

    if (!survey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // purposes 배열에서 해당 purpose 확인
    const purposes = survey.purposes || [];
    const purpose = purposeParam as 'product_decision' | 'message_decision' | 'portfolio_decision';
    
    if (!purposes.includes(purpose)) {
      return NextResponse.json(
        { error: `Purpose '${purpose}' is not available for this survey. Available purposes: ${purposes.join(', ')}` },
        { status: 400 }
      );
    }

    // 2. 완료된 세션 조회
    // session_id 형식: session_${timestamp}_${surveyNumber}_${userSessionId}
    // 두 번째 부분(surveyNumber, 인덱스 2)이 같은 것들 중에서
    // summary_recommendations가 null이 아닌 것만 조회
    const { data: allSessions, error: sessionsError } = await supabaseServer
      .from('sessions')
      .select('session_id, summary_recommendations')
      .not('summary_recommendations', 'is', null);

    if (sessionsError) {
      return NextResponse.json(
        { error: 'Failed to fetch completed sessions' },
        { status: 500 }
      );
    }

    // session_id를 파싱하여 두 번째 부분(surveyNumber) 추출
    // session_id 형식: session_${timestamp}_${surveyNumber}_${userSessionId}
    // parts[0] = "session"
    // parts[1] = timestamp
    // parts[2] = surveyNumber (두 번째 부분)
    // parts[3] = userSessionId (세 번째 부분, 마지막)
    const completedSessionIds: string[] = [];
    if (allSessions) {
      // survey_id를 기반으로 surveyNumber 찾기
      // survey_id는 UUID이므로, session_id의 두 번째 부분과 직접 매칭하기 어려움
      // 대신 responses 테이블에서 survey_id로 필터링한 후 session_id로 매칭
      for (const session of allSessions) {
        const parts = session.session_id.split('_');
        if (parts.length >= 4) {
          // 두 번째 부분(surveyNumber)이 있는 경우만 추가
          // 나중에 responses에서 survey_id로 필터링할 때 정확히 매칭됨
          completedSessionIds.push(session.session_id);
        }
      }
    }

    // 3. 완료된 세션의 Responses 데이터만 조회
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
          response_turns (
            turn_number,
            answer_text,
            metadata
          )
        `)
        .eq('survey_id', surveyId)
        .in('session_id', completedSessionIds);

      if (responsesError) {
        return NextResponse.json(
          { error: 'Failed to fetch responses' },
          { status: 500 }
        );
      }

      responses = responsesData || [];
    }

    // 3. 분석 실행 (응답이 없어도 빈 insights 반환)
    const insights = await analyzeSurveyResponses(responses, purpose);

    // 4. 분석 결과를 Supabase에 저장 시도
    // 저장에 실패해도 분석 결과는 반환하여 사용자가 볼 수 있도록 함
    let savedInsights = null;
    let saveError = null;
    
    try {
      // 먼저 기존 데이터 조회 (campaign_id는 NULL로 조회)
      const { data: existingInsights, error: fetchError } = await supabaseServer
        .from('survey_insights')
        .select('id')
        .eq('survey_id', surveyId)
        .eq('purpose', purpose)
        .is('campaign_id', null)
        .maybeSingle();

      if (fetchError && fetchError.code !== 'PGRST116') {
        // PGRST116은 "no rows returned" 에러이므로 정상
        throw fetchError;
      }

      const insightsData = {
        survey_id: surveyId,
        purpose: purpose,
        total_responses: responses.length,
        insights_data: insights,
        last_analyzed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (existingInsights) {
        // 기존 데이터가 있으면 UPDATE
        const { data: updatedData, error: updateError } = await supabaseServer
          .from('survey_insights')
          .update(insightsData)
          .eq('id', existingInsights.id)
          .select()
          .single();

        if (updateError) {
          saveError = updateError;
        } else {
          savedInsights = updatedData;
        }
      } else {
        // 기존 데이터가 없으면 INSERT
        const { data: insertedData, error: insertError } = await supabaseServer
          .from('survey_insights')
          .insert(insightsData)
          .select()
          .single();

        if (insertError) {
          saveError = insertError;
        } else {
          savedInsights = insertedData;
        }
      }
    } catch (err: any) {
      saveError = err;
    }

    if (saveError) {
      // 저장 에러를 로깅하지만 분석 결과는 반환
      // 저장 실패해도 분석 결과는 반환
      savedInsights = {
        survey_id: surveyId,
        purpose: purpose,
        total_responses: responses.length,
        insights_data: insights,
        last_analyzed_at: new Date().toISOString(),
      };
    }

    return NextResponse.json({
      success: true,
      insights: savedInsights,
      saved: !saveError, // 저장 성공 여부 표시
      saveError: saveError ? {
        message: saveError.message,
        code: saveError.code,
      } : null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/studio/analyze/[surveyId]
 * 저장된 분석 결과 조회
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ surveyId: string }> }
) {
  try {
    const { surveyId } = await params;
    const purpose = request.nextUrl.searchParams.get('purpose');

    if (!surveyId) {
      return NextResponse.json(
        { error: 'Survey ID is required' },
        { status: 400 }
      );
    }

    let query = supabaseServer
      .from('survey_insights')
      .select('*')
      .eq('survey_id', surveyId);

    if (purpose) {
      query = query.eq('purpose', purpose);
    }

    const { data: insights, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch insights' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      insights: insights || [],
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

