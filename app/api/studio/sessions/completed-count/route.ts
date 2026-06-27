import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/sessions/completed-count
 * Count "completed" sessions for a survey (sessions.summary_recommendations IS NOT NULL)
 *
 * Query:
 * - surveyId: string | 'all' (optional; defaults to 'all')
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();

    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId') || 'all';

    if (surveyId !== 'all') {
      // 설문지 소유권 확인
      const { data: survey, error: surveyError } = await supabase
        .from('surveys')
        .select('id')
        .eq('id', surveyId)
        .eq('brand_id', brand.id)
        .maybeSingle();

      if (surveyError || !survey) {
        return NextResponse.json(
          { error: 'Survey not found or access denied' },
          { status: 404 }
        );
      }
    }

    // NOTE:
    // sessions.campaign_id는 마이그레이션 010에서 nullable로 변경됨.
    // 따라서 "surveyId 기준" 완료 세션 수는 campaigns 조인만으로는 0이 될 수 있어
    // responses.survey_id(=survey-centric) -> sessions(session_id) 경로를 사용한다.
    //
    // Count sessions where:
    // - sessions.summary_recommendations IS NOT NULL (completed)
    // - EXISTS response with responses.survey_id IN (brand's surveys) or = surveyId
    let baseQuery = supabase
      .from('sessions')
      .select('id, responses!inner(survey_id)', { count: 'exact', head: true })
      .not('summary_recommendations', 'is', null);

    if (surveyId !== 'all') {
      baseQuery = baseQuery.eq('responses.survey_id', surveyId);
    } else {
      // brand가 소유한 survey ids로 제한
      const { data: brandSurveys, error: brandSurveysError } = await supabase
        .from('surveys')
        .select('id')
        .eq('brand_id', brand.id);

      if (brandSurveysError) {
        console.error('[COMPLETED SESSION COUNT] Surveys fetch error:', brandSurveysError);
        return NextResponse.json(
          { error: 'Failed to fetch surveys', details: brandSurveysError.message },
          { status: 500 }
        );
      }

      const surveyIds = (brandSurveys || []).map((s: any) => s.id).filter(Boolean);
      if (surveyIds.length === 0) {
        return NextResponse.json({ count: 0 });
      }
      baseQuery = baseQuery.in('responses.survey_id', surveyIds);
    }

    const { count, error: countError } = await baseQuery;

    if (countError) {
      console.error('[COMPLETED SESSION COUNT] Error:', countError);
      return NextResponse.json(
        { error: 'Failed to fetch completed session count', details: countError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ count: count || 0 });
  } catch (error) {
    console.error('[COMPLETED SESSION COUNT] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch completed session count', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}


