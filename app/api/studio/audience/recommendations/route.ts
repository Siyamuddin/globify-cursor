import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { getAudienceRecommendationsForSurvey } from '@/lib/segmentation/audienceServer';

/**
 * GET /api/studio/audience/recommendations
 * Privacy-safe audience/segment/ICP recommendations for a survey.
 *
 * - Does NOT return raw personal info answers.
 * - Uses completed sessions only (sessions.summary_recommendations IS NOT NULL)
 * - Derives signals from response_turns personal_info_* (or responses.extracted_slots fallback)
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');
    if (!surveyId) {
      return NextResponse.json({ error: 'surveyId is required' }, { status: 400 });
    }

    // ownership check
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id, domain')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (surveyError || !survey) {
      return NextResponse.json({ error: 'Survey not found or access denied' }, { status: 404 });
    }

    const { recommendations } = await getAudienceRecommendationsForSurvey(supabase as any, surveyId, survey.domain);

    return NextResponse.json({
      success: true,
      recommendations,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}


