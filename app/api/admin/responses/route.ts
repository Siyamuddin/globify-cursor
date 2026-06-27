import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';
import { maskPersonalInfoInText } from '@/lib/utils/privacy';
import { preprocessResponseText } from '@/lib/utils/textPreprocessing';

/**
 * GET /api/admin/responses
 * 어드민용 전체 응답 목록 조회 (모든 브랜드)
 * 
 * Query Parameters:
 * - search: 검색어 (전사 내용, 설문 이름, 브랜드 이름)
 * - surveyId: 설문 ID 필터
 * - brandId: 브랜드 ID 필터
 * - sortBy: 정렬 기준 (created_at, sentiment, intent_score)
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
    const surveyId = searchParams.get('surveyId') || '';
    const brandId = searchParams.get('brandId') || '';
    const sortBy = searchParams.get('sortBy') || 'created_at';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = (page - 1) * limit;

    // 완료된 세션 ID 조회
    const { data: completedSessions, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, session_id, completed_at')
      .not('completed_at', 'is', null)
      .not('summary_recommendations', 'is', null);

    if (sessionsError) {
      console.error('Error fetching completed sessions:', sessionsError);
      return NextResponse.json({ error: 'Failed to fetch sessions' }, { status: 500 });
    }

    const completedSessionIds = (completedSessions || []).map(s => s.session_id).filter(Boolean);

    if (completedSessionIds.length === 0) {
      return NextResponse.json({
        success: true,
        responses: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      });
    }

    // 응답 조회 쿼리 구성
    let query = supabaseAdmin
      .from('responses')
      .select(`
        id,
        survey_id,
        session_id,
        transcript,
        sentiment,
        intent_score,
        created_at,
        surveys!inner(
          id,
          name,
          brand_id,
          brands!inner(
            id,
            name,
            auth_user_id
          )
        )
      `)
      .in('session_id', completedSessionIds);

    // 필터 적용
    if (surveyId) {
      query = query.eq('survey_id', surveyId);
    }
    if (brandId) {
      query = query.eq('surveys.brand_id', brandId);
    }
    if (search) {
      query = query.or(`transcript.ilike.%${search}%,surveys.name.ilike.%${search}%,surveys.brands.name.ilike.%${search}%`);
    }

    // 정렬 적용
    const validSortBy = ['created_at', 'sentiment', 'intent_score'];
    const sortColumn = validSortBy.includes(sortBy) ? sortBy : 'created_at';
    query = query.order(sortColumn, { ascending: sortOrder === 'asc' });

    // 페이징 적용
    query = query.range(offset, offset + limit - 1);

    const { data: responses, error: responsesError } = await query;

    if (responsesError) {
      return NextResponse.json(
        { error: 'Failed to fetch responses', details: responsesError.message },
        { status: 500 }
      );
    }

    // 전체 개수 조회 (페이징용)
    let countQuery = supabaseAdmin
      .from('responses')
      .select('*', { count: 'exact', head: true })
      .in('session_id', completedSessionIds);

    if (surveyId) {
      countQuery = countQuery.eq('survey_id', surveyId);
    }
    if (brandId) {
      countQuery = countQuery.eq('surveys.brand_id', brandId);
    }
    if (search) {
      countQuery = countQuery.or(`transcript.ilike.%${search}%,surveys.name.ilike.%${search}%,surveys.brands.name.ilike.%${search}%`);
    }

    const { count, error: countError } = await countQuery;

    // 브랜드별 사용자 정보 조회
    const brandUserIds = responses?.map((r: any) => r.surveys?.brands?.auth_user_id).filter(Boolean) || [];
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

    // 데이터 포맷팅 (개인정보 마스킹)
    const formattedResponses = await Promise.all(
      (responses || []).map(async (response: any) => {
        const brandUserId = response.surveys?.brands?.auth_user_id;
        const brandUser = brandUserId ? brandUsers[brandUserId] : null;

        // 전사 내용 마스킹
        const transcript = response.transcript || '';
        const maskedTranscript = maskPersonalInfoInText(transcript);
        const processedTranscript = await preprocessResponseText(maskedTranscript);

        return {
          id: response.id,
          surveyId: response.survey_id,
          surveyName: response.surveys?.name || 'Unknown Survey',
          brand: {
            id: response.surveys?.brands?.id,
            name: response.surveys?.brands?.name || 'Unknown Brand',
            user: brandUser ? {
              id: brandUser.id,
              email: brandUser.email,
              name: brandUser.name,
            } : null,
          },
          sessionId: response.session_id,
          transcript: processedTranscript.substring(0, 200) + (processedTranscript.length > 200 ? '...' : ''),
          sentiment: response.sentiment,
          intentScore: response.intent_score,
          createdAt: response.created_at,
        };
      })
    );

    return NextResponse.json({
      success: true,
      responses: formattedResponses,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/responses:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

