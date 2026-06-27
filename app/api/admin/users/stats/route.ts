import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // Service Role Key를 사용한 어드민 클라이언트 (RLS 우회)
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

    // 통계 계산
    const { data: users, error } = await supabase
      .from('users')
      .select('role, brand_approval_status');

    if (error) {
      console.error('Error fetching users for stats:', error);
      return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
    }

    // 설문 통계 조회 (Service Role로 RLS 우회)
    const { count: totalSurveysCount, error: surveysError } = await supabaseAdmin
      .from('surveys')
      .select('*', { count: 'exact', head: true });

    const { data: surveys, error: surveysDataError } = await supabaseAdmin
      .from('surveys')
      .select('id, status');

    if (surveysError || surveysDataError) {
      console.error('Error fetching surveys for stats:', surveysError || surveysDataError);
    }

    // 설문 상태별 카운트
    const draftSurveys = surveys?.filter(s => s.status === 'draft' || !s.status) || [];
    const activeSurveys = surveys?.filter(s => s.status === 'active') || [];
    const archivedSurveys = surveys?.filter(s => s.status === 'archived' || s.status === 'closed') || [];

    // 완료된 세션 수 조회 (summary_recommendations가 있는 세션) - Service Role로 RLS 우회
    const { count: completedSessionsCount, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('*', { count: 'exact', head: true })
      .not('summary_recommendations', 'is', null);

    if (sessionsError) {
      console.error('Error fetching completed sessions:', sessionsError);
    }

    // 중단된 세션 수 조회 (summary_recommendations가 null이고 responses가 있는 세션)
    // responses가 있는 세션 중에서 완료되지 않은 것
    const { data: allSessions, error: allSessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, session_id, summary_recommendations')
      .limit(10000); // 제한을 두되 충분히 큰 수

    let abandonedSessionsCount = 0;
    if (!allSessionsError && allSessions) {
      // responses가 있는 세션 ID 조회
      const { data: sessionsWithResponses, error: responsesSessionsError } = await supabaseAdmin
        .from('responses')
        .select('session_id')
        .limit(10000);

      if (!responsesSessionsError && sessionsWithResponses) {
        const sessionIdsWithResponses = new Set(
          sessionsWithResponses.map((r: any) => r.session_id).filter(Boolean)
        );
        
        // responses가 있지만 완료되지 않은 세션
        abandonedSessionsCount = allSessions.filter(
          (s: any) => 
            sessionIdsWithResponses.has(s.session_id) && 
            !s.summary_recommendations
        ).length;
      }
    }

    // 전체 응답 수 조회 - Service Role로 RLS 우회
    const { count: totalResponsesCount, error: responsesError } = await supabaseAdmin
      .from('responses')
      .select('*', { count: 'exact', head: true });

    if (responsesError) {
      console.error('Error fetching responses:', responsesError);
    }

    // 전체 Analytics 수 조회 (session_analytics) - Service Role로 RLS 우회
    const { count: totalAnalyticsCount, error: analyticsError } = await supabaseAdmin
      .from('session_analytics')
      .select('*', { count: 'exact', head: true });

    if (analyticsError) {
      console.error('Error fetching analytics:', analyticsError);
    }

    
    // 승인 대기중인 브랜드 목록 (이름과 이메일 포함)
    const { data: pendingBrands, error: pendingBrandsError } = await supabase
      .from('users')
      .select('id, email, name, brand_name, created_at')
      .eq('role', 'brand')
      .eq('brand_approval_status', 'pending')
      .order('created_at', { ascending: false })
      .limit(10);

    const stats = {
      totalUsers: users.length,
      adminUsers: users.filter(u => u.role === 'admin').length,
      superAdminUsers: users.filter(u => u.role === 'super_admin').length,
      regularUsers: users.filter(u => u.role === 'user').length,
      brandUsers: users.filter(u => u.role === 'brand').length,
      pendingApprovals: users.filter(u => u.role === 'brand' && u.brand_approval_status === 'pending').length,
      approvedBrands: users.filter(u => u.role === 'brand' && u.brand_approval_status === 'approved').length,
      // 설문 통계
      totalSurveys: totalSurveysCount || 0,
      draftSurveys: draftSurveys.length,
      activeSurveys: activeSurveys.length,
      archivedSurveys: archivedSurveys.length,
      completedSessions: completedSessionsCount || 0,
      abandonedSessions: abandonedSessionsCount,
      totalResponses: totalResponsesCount || 0,
      totalAnalytics: totalAnalyticsCount || 0,
      // 승인 대기중인 브랜드 목록
      pendingBrandsList: pendingBrands || [],
    };

    return NextResponse.json({ stats });
  } catch (error: any) {
    console.error('Error in GET /api/admin/users/stats:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

