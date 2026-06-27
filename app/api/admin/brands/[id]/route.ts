import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/admin/brands/[id]
 * 브랜드 상세 정보 조회
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    // 브랜드 상세 정보 조회
    const { data: brand, error: brandError } = await supabaseAdmin
      .from('brands')
      .select('*')
      .eq('id', id)
      .single();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    // 브랜드 사용자 정보 조회
    let brandUser = null;
    if (brand.auth_user_id) {
      const { data: user, error: userError } = await supabaseAdmin
        .from('users')
        .select('id, email, name, role, brand_approval_status, created_at')
        .eq('id', brand.auth_user_id)
        .single();

      if (!userError && user) {
        brandUser = user;
      }
    }

    // 브랜드별 설문 목록 조회
    const { data: surveys, error: surveysError } = await supabaseAdmin
      .from('surveys')
      .select('id, name, status, created_at')
      .eq('brand_id', id)
      .order('created_at', { ascending: false });

    // 브랜드별 통계 조회
    const { count: surveyCount, error: surveyCountError } = await supabaseAdmin
      .from('surveys')
      .select('*', { count: 'exact', head: true })
      .eq('brand_id', id);

    // 완료된 세션 ID 조회
    const { data: completedSessions, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, session_id')
      .not('summary_recommendations', 'is', null);

    let responseCount = 0;
    if (!sessionsError && completedSessions) {
      const completedSessionIds = completedSessions.map(s => s.session_id).filter(Boolean);
      const surveyIds = surveys?.map(s => s.id) || [];

      if (surveyIds.length > 0 && completedSessionIds.length > 0) {
        const { count, error: responseCountError } = await supabaseAdmin
          .from('responses')
          .select('*', { count: 'exact', head: true })
          .in('survey_id', surveyIds)
          .in('session_id', completedSessionIds);

        if (!responseCountError) {
          responseCount = count || 0;
        }
      }
    }

    // 데이터 포맷팅
    const formattedBrand = {
      ...brand,
      user: brandUser,
      surveys: surveys || [],
      statistics: {
        surveyCount: surveyCount || 0,
        responseCount: responseCount,
      },
    };

    return NextResponse.json({
      success: true,
      brand: formattedBrand,
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/brands/[id]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/brands/[id]
 * 브랜드 삭제 (주의: 관련된 모든 데이터도 삭제됨)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    // 권한 확인 (super_admin만 삭제 가능)
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || profile.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden. Only super_admin can delete brands.' }, { status: 403 });
    }

    // 브랜드 삭제 (CASCADE로 관련 데이터도 자동 삭제됨)
    const { error: deleteError } = await supabaseAdmin
      .from('brands')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return NextResponse.json(
        { error: 'Failed to delete brand', details: deleteError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Brand deleted successfully',
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/admin/brands/[id]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

