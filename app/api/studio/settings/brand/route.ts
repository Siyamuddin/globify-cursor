import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * PUT /api/studio/settings/brand
 * 브랜드 정보 업데이트
 */
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { brand_name, brand_website, brand_image_url } = body;

    if (!brand_name || !brand_name.trim()) {
      return NextResponse.json(
        { error: 'Brand name is required' },
        { status: 400 }
      );
    }

    // users 테이블 업데이트
    const { error: updateError } = await supabase
      .from('users')
      .update({
        brand_name: brand_name.trim(),
        brand_website: brand_website?.trim() || null,
        brand_image_url: brand_image_url?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (updateError) {
      return NextResponse.json(
        { error: 'Failed to update brand information' },
        { status: 500 }
      );
    }

    // brands 테이블도 업데이트 (있는 경우)
    const { data: brand } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brand) {
      const { error: brandUpdateError } = await supabase
        .from('brands')
        .update({
          name: brand_name.trim(),
          logo_url: brand_image_url?.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', brand.id);

      if (brandUpdateError) {
        // users는 업데이트되었으므로 에러는 로그만 남기고 성공 반환
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Brand information updated successfully',
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

