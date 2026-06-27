import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/monitoring
 * 어드민용 시스템 모니터링 정보 조회
 */
export async function GET(request: NextRequest) {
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

    const startTime = Date.now();

    // 1. 데이터베이스 통계
    const [usersCount, brandsCount, surveysCount, responsesCount, sessionsCount] = await Promise.all([
      supabaseAdmin.from('users').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('brands').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('surveys').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('responses').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('sessions').select('*', { count: 'exact', head: true }),
    ]);

    // 2. 최근 활동 통계 (최근 24시간)
    const oneDayAgo = new Date();
    oneDayAgo.setHours(oneDayAgo.getHours() - 24);

    const [recentUsers, recentSurveys, recentResponses, recentSessions] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', oneDayAgo.toISOString()),
      supabaseAdmin
        .from('surveys')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', oneDayAgo.toISOString()),
      supabaseAdmin
        .from('responses')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', oneDayAgo.toISOString()),
      supabaseAdmin
        .from('sessions')
        .select('*', { count: 'exact', head: true })
        .not('completed_at', 'is', null)
        .gte('completed_at', oneDayAgo.toISOString()),
    ]);

    // 3. 완료율 계산
    const { data: allSessions, error: allSessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, completed_at')
      .limit(10000);

    const totalSessions = allSessions?.length || 0;
    const completedSessions = allSessions?.filter((s: any) => s.completed_at !== null).length || 0;
    const completionRate = totalSessions > 0 ? (completedSessions / totalSessions) * 100 : 0;

    // 4. 응답률 계산 (설문별 평균)
    const { data: surveysWithResponses, error: surveysError } = await supabaseAdmin
      .from('surveys')
      .select('id, responses(count)')
      .limit(1000);

    let totalResponseCount = 0;
    let surveyCount = 0;
    if (!surveysError && surveysWithResponses) {
      surveyCount = surveysWithResponses.length;
      surveysWithResponses.forEach((s: any) => {
        if (s.responses && Array.isArray(s.responses)) {
          totalResponseCount += s.responses.length;
        }
      });
    }
    const avgResponsesPerSurvey = surveyCount > 0 ? totalResponseCount / surveyCount : 0;

    // 5. API 응답 시간 측정
    const apiResponseTime = Date.now() - startTime;

    // 6. 데이터베이스 크기 추정 (대략적)
    const estimatedDbSize = {
      users: (usersCount.count || 0) * 0.5, // KB 단위 추정
      brands: (brandsCount.count || 0) * 0.3,
      surveys: (surveysCount.count || 0) * 1.0,
      responses: (responsesCount.count || 0) * 5.0, // 응답은 더 큼
      sessions: (sessionsCount.count || 0) * 0.8,
    };
    const totalEstimatedSize = Object.values(estimatedDbSize).reduce((a, b) => a + b, 0);

    return NextResponse.json({
      success: true,
      monitoring: {
        database: {
          totalUsers: usersCount.count || 0,
          totalBrands: brandsCount.count || 0,
          totalSurveys: surveysCount.count || 0,
          totalResponses: responsesCount.count || 0,
          totalSessions: sessionsCount.count || 0,
          estimatedSizeKB: totalEstimatedSize,
        },
        recentActivity: {
          usersLast24h: recentUsers.count || 0,
          surveysLast24h: recentSurveys.count || 0,
          responsesLast24h: recentResponses.count || 0,
          sessionsCompletedLast24h: recentSessions.count || 0,
        },
        performance: {
          completionRate: Math.round(completionRate * 100) / 100,
          avgResponsesPerSurvey: Math.round(avgResponsesPerSurvey * 100) / 100,
          apiResponseTimeMs: apiResponseTime,
        },
        health: {
          status: 'healthy',
          lastChecked: new Date().toISOString(),
        },
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/monitoring:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

