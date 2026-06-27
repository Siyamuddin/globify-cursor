import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * POST /api/admin/analytics/fix-missing
 * 누락된 analytics를 찾아서 Modal API에 분석 요청
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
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

    // 현재 사용자 확인
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 권한 확인 (admin 또는 super_admin만)
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { surveyId, purpose } = body;

    if (!surveyId || !purpose) {
      return NextResponse.json(
        { error: 'surveyId and purpose are required' },
        { status: 400 }
      );
    }

    // 1) Sessions that have responses for this survey
    const { data: responseRows, error: responsesError } = await supabaseAdmin
      .from('responses')
      .select('session_id')
      .eq('survey_id', surveyId)
      .limit(20000);

    if (responsesError) {
      return NextResponse.json(
        { error: 'Failed to query responses', details: responsesError.message },
        { status: 500 }
      );
    }

    const allResponseSessionIds = Array.from(
      new Set((responseRows || []).map((r: any) => r.session_id).filter(Boolean))
    );

    if (allResponseSessionIds.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No responses found for this survey',
        missingCount: 0,
        triggeredCount: 0,
      });
    }

    // 2) Filter to "completed" sessions
    const { data: sessionRows, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, session_id, completed_at, summary_recommendations')
      .in('session_id', allResponseSessionIds)
      .not('completed_at', 'is', null)
      .not('summary_recommendations', 'is', null)
      .limit(20000);

    if (sessionsError) {
      return NextResponse.json(
        { error: 'Failed to query sessions', details: sessionsError.message },
        { status: 500 }
      );
    }

    const expectedSessionIds = (sessionRows || []).map((s: any) => s.session_id).filter(Boolean);
    const sessionIdToUuid = new Map<string, string>();
    for (const s of sessionRows || []) {
      if (s?.session_id && s?.id) sessionIdToUuid.set(s.session_id, s.id);
    }

    // 3) session_analytics that exist for this survey + purpose
    const { data: analyticsRows, error: analyticsError } = await supabaseAdmin
      .from('session_analytics')
      .select('session_id, session_uuid, analysis_timestamp')
      .eq('survey_id', surveyId)
      .eq('purpose', purpose)
      .limit(20000);

    if (analyticsError) {
      return NextResponse.json(
        { error: 'Failed to query session_analytics', details: analyticsError.message },
        { status: 500 }
      );
    }

    const analyticsSessionIds = new Set((analyticsRows || []).map((r: any) => r.session_id).filter(Boolean));

    // 4) Missing = expected - analytics
    const missingSessionIds = expectedSessionIds.filter((sid) => !analyticsSessionIds.has(sid));
    const missing = missingSessionIds.map((sid) => ({
      session_id: sid,
      session_uuid: sessionIdToUuid.get(sid) || null,
    }));

    if (missing.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No missing sessions for this purpose',
        missingCount: 0,
        triggeredCount: 0,
      });
    }

    // 5) Trigger Modal analysis for missing sessions
    const missingUuids = missing.map((m) => m.session_uuid).filter(Boolean) as string[];

    if (missingUuids.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Missing sessions found but no session_uuid available',
        missingCount: missing.length,
        triggeredCount: 0,
      });
    }

    const modalApiUrl = 'https://globifyus--analytics-fastapi-app.modal.run/analyze-session';
    let triggeredCount = 0;
    const errors: string[] = [];

    // Small concurrency to avoid bursts
    const concurrency = 3;
    let idx = 0;

    const runOne = async (session_uuid: string) => {
      try {
        const response = await fetch(modalApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_uuid }),
        });

        if (response.ok) {
          triggeredCount++;
        } else {
          errors.push(`Failed for ${session_uuid}: ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error for ${session_uuid}: ${e instanceof Error ? e.message : String(e)}`);
      }
    };

    // Process in batches
    while (idx < missingUuids.length) {
      const batch = missingUuids.slice(idx, idx + concurrency);
      await Promise.all(batch.map(runOne));
      idx += concurrency;
    }

    return NextResponse.json({
      success: true,
      message: `Triggered analysis for ${triggeredCount} session(s)`,
      missingCount: missing.length,
      triggeredCount,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: any) {
    console.error('Error in POST /api/admin/analytics/fix-missing:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

