import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/reports/response-count
 * Get current response count for a survey and purpose
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');
    const purpose = searchParams.get('purpose');

    if (!surveyId || !purpose) {
      return NextResponse.json(
        { error: 'surveyId and purpose are required' },
        { status: 400 }
      );
    }

    // 설문지 소유권 확인
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found or access denied' },
        { status: 404 }
      );
    }

    // Session Analytics에서 현재 리스폰스 카운트 조회
    const { count, error: countError } = await supabase
      .from('session_analytics')
      .select('*', { count: 'exact', head: true })
      .eq('survey_id', surveyId)
      .eq('purpose', purpose);

    if (countError) {
      console.error('[RESPONSE COUNT] Error fetching count:', countError);
      return NextResponse.json(
        { error: 'Failed to fetch response count', details: countError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      count: count || 0,
    });
  } catch (error) {
    console.error('[RESPONSE COUNT] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch response count', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

