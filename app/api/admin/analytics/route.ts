import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/analytics
 * 어드민용 데이터 분석 통계 조회
 * 
 * Query Parameters:
 * - period: 기간 (7d, 30d, 90d, all)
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

    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') || '30d';

    // 기간 계산
    const endDate = new Date();
    const startDate = new Date();
    switch (period) {
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(startDate.getDate() - 90);
        break;
      case 'all':
        startDate.setFullYear(2020, 0, 1); // 모든 데이터
        break;
    }

    // 1. 시간대별 사용자 활동 (일별)
    const { data: usersByDate, error: usersError } = await supabaseAdmin
      .from('users')
      .select('created_at')
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .order('created_at', { ascending: true });

    const dailyUserActivity: Record<string, number> = {};
    if (!usersError && usersByDate) {
      usersByDate.forEach((u: any) => {
        const date = new Date(u.created_at).toISOString().split('T')[0];
        dailyUserActivity[date] = (dailyUserActivity[date] || 0) + 1;
      });
    }

    // 2. 설문 완료율 추이
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('started_at, completed_at')
      .gte('started_at', startDate.toISOString())
      .lte('started_at', endDate.toISOString());

    const dailyCompletion: Record<string, { started: number; completed: number }> = {};
    if (!sessionsError && sessions) {
      sessions.forEach((s: any) => {
        const date = new Date(s.started_at).toISOString().split('T')[0];
        if (!dailyCompletion[date]) {
          dailyCompletion[date] = { started: 0, completed: 0 };
        }
        dailyCompletion[date].started += 1;
        if (s.completed_at) {
          dailyCompletion[date].completed += 1;
        }
      });
    }

    // 3. 브랜드별 성과 비교
    const { data: brandsWithStats, error: brandsError } = await supabaseAdmin
      .from('brands')
      .select(`
        id,
        name,
        surveys(id, responses(count))
      `)
      .limit(100);

    const brandPerformance: Array<{
      brandId: string;
      brandName: string;
      surveyCount: number;
      responseCount: number;
    }> = [];

    if (!brandsError && brandsWithStats) {
      for (const brand of brandsWithStats) {
        const surveyIds = (brand.surveys as any[])?.map((s: any) => s.id) || [];
        let responseCount = 0;

        if (surveyIds.length > 0) {
          const { count } = await supabaseAdmin
            .from('responses')
            .select('*', { count: 'exact', head: true })
            .in('survey_id', surveyIds);

          responseCount = count || 0;
        }

        brandPerformance.push({
          brandId: brand.id,
          brandName: brand.name,
          surveyCount: (brand.surveys as any[])?.length || 0,
          responseCount,
        });
      }
    }

    // 성과순 정렬
    brandPerformance.sort((a, b) => b.responseCount - a.responseCount);

    // 4. 응답 품질 지표
    const { data: responses, error: responsesError } = await supabaseAdmin
      .from('responses')
      .select('sentiment, intent_score')
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .limit(10000);

    let positiveSentiment = 0;
    let neutralSentiment = 0;
    let negativeSentiment = 0;
    let totalIntentScore = 0;
    let intentScoreCount = 0;

    if (!responsesError && responses) {
      responses.forEach((r: any) => {
        if (r.sentiment === 'positive') positiveSentiment++;
        else if (r.sentiment === 'neutral') neutralSentiment++;
        else if (r.sentiment === 'negative') negativeSentiment++;

        if (r.intent_score !== null && r.intent_score !== undefined) {
          totalIntentScore += r.intent_score;
          intentScoreCount++;
        }
      });
    }

    const avgIntentScore = intentScoreCount > 0 ? totalIntentScore / intentScoreCount : 0;

    // 5. 사용자 유지율 (월별)
    const { data: allUsers, error: allUsersError } = await supabaseAdmin
      .from('users')
      .select('created_at, updated_at')
      .order('created_at', { ascending: true });

    const monthlyRetention: Record<string, { new: number; active: number }> = {};
    if (!allUsersError && allUsers) {
      allUsers.forEach((u: any) => {
        const createdMonth = new Date(u.created_at).toISOString().slice(0, 7); // YYYY-MM
        const updatedMonth = new Date(u.updated_at).toISOString().slice(0, 7);

        if (!monthlyRetention[createdMonth]) {
          monthlyRetention[createdMonth] = { new: 0, active: 0 };
        }
        monthlyRetention[createdMonth].new += 1;

        if (updatedMonth >= createdMonth) {
          monthlyRetention[updatedMonth] = monthlyRetention[updatedMonth] || { new: 0, active: 0 };
          monthlyRetention[updatedMonth].active += 1;
        }
      });
    }

    return NextResponse.json({
      success: true,
      analytics: {
        period,
        dailyUserActivity,
        dailyCompletion,
        brandPerformance: brandPerformance.slice(0, 10), // 상위 10개만
        responseQuality: {
          sentiment: {
            positive: positiveSentiment,
            neutral: neutralSentiment,
            negative: negativeSentiment,
            total: positiveSentiment + neutralSentiment + negativeSentiment,
          },
          avgIntentScore: Math.round(avgIntentScore * 100) / 100,
        },
        monthlyRetention,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/analytics:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

