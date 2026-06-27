import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/surveys
 * 어드민용 전체 설문 목록 조회 (모든 브랜드)
 * 
 * Query Parameters:
 * - search: 검색어 (설문 이름, 브랜드 이름)
 * - brandId: 브랜드 ID 필터
 * - status: 상태 필터 (draft, active, archived, closed)
 * - sortBy: 정렬 기준 (created_at, name, response_count)
 * - sortOrder: 정렬 순서 (asc, desc)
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
    const search = searchParams.get('search') || '';
    const brandId = searchParams.get('brandId') || '';
    const status = searchParams.get('status') || '';
    const domain = searchParams.get('domain') || '';
    const sortBy = searchParams.get('sortBy') || 'created_at';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = (page - 1) * limit;

    // 전체 설문 목록 조회 (브랜드 정보 포함)
    let query = supabaseAdmin
      .from('surveys')
      .select(`
        id,
        name,
        purposes,
        domain,
        language,
        estimated_time,
        status,
        created_at,
        updated_at,
        brand_id,
        brands!inner(
          id,
          name,
          auth_user_id
        )
      `);

    // 필터 적용
    if (brandId) {
      query = query.eq('brand_id', brandId);
    }
    if (status) {
      query = query.eq('status', status);
    }
    if (domain) {
      query = query.eq('domain', domain);
    }
    if (search) {
      query = query.or(`name.ilike.%${search}%,brands.name.ilike.%${search}%`);
    }

    // 정렬 적용
    const validSortBy = ['created_at', 'name', 'updated_at'];
    const sortColumn = validSortBy.includes(sortBy) ? sortBy : 'created_at';
    query = query.order(sortColumn, { ascending: sortOrder === 'asc' });

    // 페이징 적용
    query = query.range(offset, offset + limit - 1);

    const { data: surveys, error: surveysError } = await query;

    if (surveysError) {
      return NextResponse.json(
        { error: 'Failed to fetch surveys', details: surveysError.message },
        { status: 500 }
      );
    }

    // 설문별 응답 수 조회
    const surveyIds = surveys?.map(s => s.id) || [];
    let responseCounts: Record<string, number> = {};
    let questionCounts: Record<string, number> = {};

    if (surveyIds.length > 0) {
      // 응답 수 조회
      const { data: responses, error: responsesError } = await supabaseAdmin
        .from('responses')
        .select('survey_id')
        .in('survey_id', surveyIds);

      if (!responsesError && responses) {
        responseCounts = responses.reduce((acc, r) => {
          acc[r.survey_id] = (acc[r.survey_id] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      }

      // 질문 수 조회
      const { data: turns, error: turnsError } = await supabaseAdmin
        .from('survey_turns')
        .select('survey_id')
        .in('survey_id', surveyIds);

      if (!turnsError && turns) {
        questionCounts = turns.reduce((acc, t) => {
          acc[t.survey_id] = (acc[t.survey_id] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      }
    }

    // 전체 개수 조회 (페이징용)
    let countQuery = supabaseAdmin
      .from('surveys')
      .select('*', { count: 'exact', head: true });

    if (brandId) {
      countQuery = countQuery.eq('brand_id', brandId);
    }
    if (status) {
      countQuery = countQuery.eq('status', status);
    }
    if (search) {
      countQuery = countQuery.or(`name.ilike.%${search}%,brands.name.ilike.%${search}%`);
    }

    const { count, error: countError } = await countQuery;

    // 브랜드별 사용자 정보 조회
    const brandUserIds = surveys?.map((s: any) => s.brands?.auth_user_id).filter(Boolean) || [];
    let brandUsers: Record<string, any> = {};
    
    if (brandUserIds.length > 0) {
      const { data: users, error: usersError } = await supabaseAdmin
        .from('users')
        .select('id, email, name')
        .in('id', brandUserIds);

      if (!usersError && users) {
        users.forEach((user: any) => {
          brandUsers[user.id] = user;
        });
      }
    }

    // 데이터 포맷팅
    const formattedSurveys = surveys?.map((survey: any) => {
      const brandUserId = survey.brands?.auth_user_id;
      const brandUser = brandUserId ? brandUsers[brandUserId] : null;

      return {
        id: survey.id,
        name: survey.name,
        purposes: survey.purposes || [],
        domain: survey.domain,
        language: survey.language,
        estimated_time: survey.estimated_time,
        status: survey.status,
        created_at: survey.created_at,
        updated_at: survey.updated_at,
        brand: {
          id: survey.brands?.id,
          name: survey.brands?.name,
          user: brandUser ? {
            id: brandUser.id,
            email: brandUser.email,
            name: brandUser.name,
          } : null,
        },
        questionCount: questionCounts[survey.id] || 0,
        responseCount: responseCounts[survey.id] || 0,
      };
    }) || [];

    return NextResponse.json({
      success: true,
      surveys: formattedSurveys,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/surveys:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

