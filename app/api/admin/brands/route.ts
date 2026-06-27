import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/brands
 * 어드민용 전체 브랜드 목록 조회 (통계 포함)
 * 
 * Query Parameters:
 * - search: 검색어 (브랜드 이름, 사용자 이메일)
 * - sortBy: 정렬 기준 (name, created_at, survey_count, response_count)
 * - sortOrder: 정렬 순서 (asc, desc)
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
    const sortBy = searchParams.get('sortBy') || 'name';
    const sortOrder = searchParams.get('sortOrder') || 'asc';

    // 전체 브랜드 목록 조회 (Service Role로 RLS 우회)
    let query = supabaseAdmin
      .from('brands')
      .select('id, name, auth_user_id, created_at, updated_at');

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { data: brands, error: brandsError } = await query;

    if (brandsError) {
      return NextResponse.json(
        { error: 'Failed to fetch brands', details: brandsError.message },
        { status: 500 }
      );
    }

    // 브랜드별 사용자 정보 조회
    const brandUserIds = brands?.map(b => b.auth_user_id).filter(Boolean) || [];
    let brandUsers: Record<string, any> = {};
    
    if (brandUserIds.length > 0) {
      const { data: users, error: usersError } = await supabaseAdmin
        .from('users')
        .select('id, email, name, role, brand_approval_status')
        .in('id', brandUserIds);

      if (!usersError && users) {
        users.forEach((user: any) => {
          brandUsers[user.id] = user;
        });
      }
    }

    // 브랜드별 설문 수 조회
    const brandIds = brands?.map(b => b.id) || [];
    let surveyCounts: Record<string, number> = {};
    let responseCounts: Record<string, number> = {};

    if (brandIds.length > 0) {
      // 설문 수 조회
      const { data: surveys, error: surveysError } = await supabaseAdmin
        .from('surveys')
        .select('id, brand_id')
        .in('brand_id', brandIds);

      if (!surveysError && surveys) {
        surveyCounts = surveys.reduce((acc, s) => {
          acc[s.brand_id] = (acc[s.brand_id] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      }

      // 완료된 세션 ID 조회
      const { data: completedSessions, error: sessionsError } = await supabaseAdmin
        .from('sessions')
        .select('id, session_id')
        .not('summary_recommendations', 'is', null);

      if (!sessionsError && completedSessions) {
        const completedSessionIds = completedSessions.map(s => s.session_id).filter(Boolean);

        if (completedSessionIds.length > 0) {
          // 응답 수 조회 (브랜드별)
          const surveyIds = surveys?.map(s => s.id) || [];
          if (surveyIds.length > 0) {
            const { data: responses, error: responsesError } = await supabaseAdmin
              .from('responses')
              .select('survey_id, session_id')
              .in('survey_id', surveyIds)
              .in('session_id', completedSessionIds);

            if (!responsesError && responses) {
              // survey_id -> brand_id 매핑
              const surveyToBrand = new Map<string, string>();
              surveys?.forEach(s => {
                surveyToBrand.set(s.id, s.brand_id);
              });

              responseCounts = responses.reduce((acc, r) => {
                const brandId = surveyToBrand.get(r.survey_id);
                if (brandId) {
                  acc[brandId] = (acc[brandId] || 0) + 1;
                }
                return acc;
              }, {} as Record<string, number>);
            }
          }
        }
      }
    }

    // 데이터 포맷팅
    const formattedBrands = brands?.map((brand: any) => {
      const brandUser = brandUsers[brand.auth_user_id];

      return {
        id: brand.id,
        name: brand.name,
        user: brandUser ? {
          id: brandUser.id,
          email: brandUser.email,
          name: brandUser.name,
          role: brandUser.role,
          brand_approval_status: brandUser.brand_approval_status,
        } : null,
        surveyCount: surveyCounts[brand.id] || 0,
        responseCount: responseCounts[brand.id] || 0,
        created_at: brand.created_at,
        updated_at: brand.updated_at,
      };
    }) || [];

    // 정렬 적용
    formattedBrands.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortBy) {
        case 'created_at':
          aValue = new Date(a.created_at).getTime();
          bValue = new Date(b.created_at).getTime();
          break;
        case 'survey_count':
          aValue = a.surveyCount;
          bValue = b.surveyCount;
          break;
        case 'response_count':
          aValue = a.responseCount;
          bValue = b.responseCount;
          break;
        case 'name':
        default:
          aValue = a.name || '';
          bValue = b.name || '';
          break;
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    return NextResponse.json({
      success: true,
      brands: formattedBrands,
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/brands:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

