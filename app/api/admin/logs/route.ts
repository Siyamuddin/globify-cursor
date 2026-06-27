import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/logs
 * 어드민용 활동 로그 조회
 * 
 * Query Parameters:
 * - type: 로그 타입 (user_activity, admin_activity, system_event, error)
 * - userId: 사용자 ID 필터
 * - startDate: 시작 날짜
 * - endDate: 종료 날짜
 * - page: 페이지 번호 (기본값: 1)
 * - limit: 페이지당 항목 수 (기본값: 50)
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

    // 쿼리 파라미터 파싱
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'all';
    const userId = searchParams.get('userId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = (page - 1) * limit;

    const logs: any[] = [];

    // 1. 사용자 활동 로그 (사용자 생성, 로그인 추정)
    if (type === 'all' || type === 'user_activity') {
      let userQuery = supabaseAdmin
        .from('users')
        .select('id, email, name, role, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (userId) {
        userQuery = userQuery.eq('id', userId);
      }
      if (startDate) {
        userQuery = userQuery.gte('created_at', startDate);
      }
      if (endDate) {
        userQuery = userQuery.lte('created_at', endDate);
      }

      const { data: users, error: usersError } = await userQuery;

      if (!usersError && users) {
        users.forEach((u: any) => {
          logs.push({
            id: `user_${u.id}_${u.created_at}`,
            type: 'user_activity',
            action: 'user_created',
            description: `사용자 가입: ${u.name || u.email}`,
            user: {
              id: u.id,
              email: u.email,
              name: u.name,
            },
            metadata: {
              role: u.role,
            },
            timestamp: u.created_at,
          });

          // updated_at이 created_at과 다르면 업데이트 로그 추가
          if (u.updated_at && u.updated_at !== u.created_at) {
            logs.push({
              id: `user_${u.id}_${u.updated_at}`,
              type: 'user_activity',
              action: 'user_updated',
              description: `사용자 정보 업데이트: ${u.name || u.email}`,
              user: {
                id: u.id,
                email: u.email,
                name: u.name,
              },
              metadata: {
                role: u.role,
              },
              timestamp: u.updated_at,
            });
          }
        });
      }
    }

    // 2. 설문 활동 로그
    if (type === 'all' || type === 'survey_activity') {
      let surveyQuery = supabaseAdmin
        .from('surveys')
        .select('id, name, status, brand_id, created_at, updated_at, brands!inner(name)')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (startDate) {
        surveyQuery = surveyQuery.gte('created_at', startDate);
      }
      if (endDate) {
        surveyQuery = surveyQuery.lte('created_at', endDate);
      }

      const { data: surveys, error: surveysError } = await surveyQuery;

      if (!surveysError && surveys) {
        surveys.forEach((s: any) => {
          logs.push({
            id: `survey_${s.id}_${s.created_at}`,
            type: 'survey_activity',
            action: 'survey_created',
            description: `설문 생성: ${s.name}`,
            metadata: {
              surveyId: s.id,
              surveyName: s.name,
              brandName: s.brands?.name,
              status: s.status,
            },
            timestamp: s.created_at,
          });

          if (s.updated_at && s.updated_at !== s.created_at) {
            logs.push({
              id: `survey_${s.id}_${s.updated_at}`,
              type: 'survey_activity',
              action: 'survey_updated',
              description: `설문 업데이트: ${s.name}`,
              metadata: {
                surveyId: s.id,
                surveyName: s.name,
                brandName: s.brands?.name,
                status: s.status,
              },
              timestamp: s.updated_at,
            });
          }
        });
      }
    }

    // 3. 응답 활동 로그
    if (type === 'all' || type === 'response_activity') {
      let responseQuery = supabaseAdmin
        .from('responses')
        .select('id, survey_id, created_at, surveys!inner(name, brands!inner(name))')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (startDate) {
        responseQuery = responseQuery.gte('created_at', startDate);
      }
      if (endDate) {
        responseQuery = responseQuery.lte('created_at', endDate);
      }

      const { data: responses, error: responsesError } = await responseQuery;

      if (!responsesError && responses) {
        responses.forEach((r: any) => {
          logs.push({
            id: `response_${r.id}_${r.created_at}`,
            type: 'response_activity',
            action: 'response_created',
            description: `응답 생성: ${r.surveys?.name || 'Unknown Survey'}`,
            metadata: {
              responseId: r.id,
              surveyId: r.survey_id,
              surveyName: r.surveys?.name,
              brandName: r.surveys?.brands?.name,
            },
            timestamp: r.created_at,
          });
        });
      }
    }

    // 4. 세션 완료 로그
    if (type === 'all' || type === 'session_activity') {
      let sessionQuery = supabaseAdmin
        .from('sessions')
        .select('id, session_id, completed_at')
        .not('completed_at', 'is', null)
        .order('completed_at', { ascending: false })
        .limit(limit);

      if (startDate) {
        sessionQuery = sessionQuery.gte('completed_at', startDate);
      }
      if (endDate) {
        sessionQuery = sessionQuery.lte('completed_at', endDate);
      }

      const { data: sessions, error: sessionsError } = await sessionQuery;

      if (!sessionsError && sessions) {
        // 세션별 응답 조회하여 survey_id 가져오기
        const sessionIds = sessions.map((s: any) => s.session_id);
        const { data: sessionResponses, error: responsesError } = await supabaseAdmin
          .from('responses')
          .select('session_id, survey_id, surveys!inner(name, brands!inner(name))')
          .in('session_id', sessionIds);

        // session_id -> survey 정보 매핑
        const sessionToSurvey = new Map<string, any>();
        if (!responsesError && sessionResponses) {
          sessionResponses.forEach((r: any) => {
            if (!sessionToSurvey.has(r.session_id)) {
              sessionToSurvey.set(r.session_id, {
                surveyId: r.survey_id,
                surveyName: r.surveys?.name,
                brandName: r.surveys?.brands?.name,
              });
            }
          });
        }

        sessions.forEach((s: any) => {
          const surveyInfo = sessionToSurvey.get(s.session_id) || {};
          logs.push({
            id: `session_${s.id}_${s.completed_at}`,
            type: 'session_activity',
            action: 'session_completed',
            description: `설문 완료: ${surveyInfo.surveyName || 'Unknown Survey'}`,
            metadata: {
              sessionId: s.session_id,
              surveyId: surveyInfo.surveyId,
              surveyName: surveyInfo.surveyName,
              brandName: surveyInfo.brandName,
            },
            timestamp: s.completed_at,
          });
        });
      }
    }

    // 로그 정렬 (최신순)
    logs.sort((a, b) => {
      const aTime = new Date(a.timestamp).getTime();
      const bTime = new Date(b.timestamp).getTime();
      return bTime - aTime;
    });

    // 페이징 적용
    const paginatedLogs = logs.slice(offset, offset + limit);

    return NextResponse.json({
      success: true,
      logs: paginatedLogs,
      pagination: {
        page,
        limit,
        total: logs.length,
        totalPages: Math.ceil(logs.length / limit),
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/logs:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

