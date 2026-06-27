import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

type Purpose = 'product_decision' | 'message_decision' | 'portfolio_decision';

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
    const purpose = searchParams.get('purpose') as Purpose | null;
    const includeIncomplete = searchParams.get('includeIncomplete') === 'true';

    if (!surveyId || !purpose) {
      return NextResponse.json({ error: 'surveyId and purpose are required' }, { status: 400 });
    }
    if (!['product_decision', 'message_decision', 'portfolio_decision'].includes(purpose)) {
      return NextResponse.json({ error: 'Invalid purpose' }, { status: 400 });
    }

    // ownership check
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id, purposes')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (surveyError || !survey) {
      return NextResponse.json({ error: 'Survey not found or access denied' }, { status: 404 });
    }

    const surveyPurposes: string[] = survey.purposes || [];
    if (!surveyPurposes.includes(purpose)) {
      return NextResponse.json({ error: `Purpose '${purpose}' is not configured for this survey` }, { status: 400 });
    }

    // Session set we expect to be analyzed (default: completed sessions only)
    let expectedSessions: Array<{ session_id: string; id?: string | null }> = [];

    if (includeIncomplete) {
      // Use responses table to infer session_ids, then map to sessions.id when possible
      const { data: responseRows, error: responsesError } = await supabase
        .from('responses')
        .select('session_id')
        .eq('survey_id', surveyId)
        .limit(20000);

      if (responsesError) {
        return NextResponse.json({ error: 'Failed to fetch responses', details: responsesError.message }, { status: 500 });
      }

      const responseSessionIds = Array.from(
        new Set((responseRows || []).map((r: any) => r.session_id).filter(Boolean))
      );

      if (responseSessionIds.length === 0) {
        return NextResponse.json({ expected: 0, analytics: 0, missing: [], note: 'No responses found' });
      }

      const { data: sessionRows, error: sessionsError } = await supabase
        .from('sessions')
        .select('id, session_id')
        .in('session_id', responseSessionIds)
        .limit(20000);

      if (sessionsError) {
        return NextResponse.json({ error: 'Failed to fetch sessions', details: sessionsError.message }, { status: 500 });
      }

      const map = new Map<string, string | null>();
      for (const s of sessionRows || []) {
        if (s?.session_id) map.set(s.session_id, s?.id || null);
      }

      expectedSessions = responseSessionIds.map((sid) => ({ session_id: sid, id: map.get(sid) || null }));
    } else {
      // Completed sessions only (align with our studio "completed session" basis)
      const { data: completedSessions, error: sessionsError } = await supabase
        .from('sessions')
        .select('id, session_id, responses!inner(survey_id)')
        .not('summary_recommendations', 'is', null)
        .eq('responses.survey_id', surveyId)
        .limit(20000);

      if (sessionsError) {
        return NextResponse.json({ error: 'Failed to fetch completed sessions', details: sessionsError.message }, { status: 500 });
      }

      expectedSessions = (completedSessions || [])
        .map((s: any) => ({ session_id: s.session_id, id: s.id }))
        .filter((s: any) => !!s.session_id);
    }

    // Analytics rows that exist for this survey + purpose
    const { data: analyticsRows, error: analyticsError } = await supabase
      .from('session_analytics')
      .select('session_id, session_uuid, analysis_timestamp')
      .eq('survey_id', surveyId)
      .eq('purpose', purpose)
      .limit(20000);

    if (analyticsError) {
      return NextResponse.json({ error: 'Failed to fetch session_analytics', details: analyticsError.message }, { status: 500 });
    }

    const analyticsSessionIds = new Set((analyticsRows || []).map((r: any) => r.session_id).filter(Boolean));

    const missing = expectedSessions
      .filter((s) => !analyticsSessionIds.has(s.session_id))
      .map((s) => ({
        session_id: s.session_id,
        session_uuid: s.id || null,
      }));

    return NextResponse.json({
      surveyId,
      purpose,
      includeIncomplete,
      expected: expectedSessions.length,
      analytics: (analyticsRows || []).length,
      missing,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}


