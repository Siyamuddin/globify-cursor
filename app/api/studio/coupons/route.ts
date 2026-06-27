import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/coupons
 * Get brand's coupon list
 */
export async function GET(request: NextRequest) {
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

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get('campaignId');
    const status = searchParams.get('status');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = (page - 1) * limit;

    // Fetch coupon list (automatically filtered by brand via RLS)
    let query = supabase
      .from('coupons')
      .select(`
        id,
        coupon_code,
        session_id,
        campaign_id,
        survey_id,
        status,
        title,
        issued_at,
        used_at,
        expires_at,
        campaigns(name),
        surveys(name)
      `, { count: 'exact' })
      .eq('brand_id', brand.id)
      .order('issued_at', { ascending: false })
      .range(offset, offset + limit - 1);

    // 필터 적용
    if (campaignId) {
      query = query.eq('campaign_id', campaignId);
    }
    if (status) {
      query = query.eq('status', status);
    }

    const { data: coupons, error: couponsError, count } = await query;

    if (couponsError) {
      console.error('[STUDIO COUPONS] Error fetching coupons:', couponsError);
      return NextResponse.json(
        { error: 'Failed to fetch coupons', details: couponsError.message },
        { status: 500 }
      );
    }

    // 응답 데이터 포맷팅
    const formattedCoupons = (coupons || []).map((coupon: any) => ({
      id: coupon.id,
      coupon_code: coupon.coupon_code,
      session_id: coupon.session_id,
      campaign_id: coupon.campaign_id,
      campaign_name: coupon.campaigns?.name || null,
      survey_id: coupon.survey_id,
      survey_name: coupon.surveys?.name || null,
      status: coupon.status,
      title: coupon.title || null,
      issued_at: coupon.issued_at,
      used_at: coupon.used_at,
      expires_at: coupon.expires_at,
    }));

    return NextResponse.json({
      success: true,
      coupons: formattedCoupons,
      total: count || 0,
      page,
      limit,
    });
  } catch (error) {
    console.error('[STUDIO COUPONS] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch coupons' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/studio/coupons
 * Update coupon information (title, expires_at)
 */
export async function PATCH(request: NextRequest) {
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

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const { coupon_id, title, expires_at } = body;

    if (!coupon_id) {
      return NextResponse.json(
        { error: 'coupon_id is required' },
        { status: 400 }
      );
    }

    // Verify coupon belongs to brand
    const { data: coupon, error: couponError } = await supabase
      .from('coupons')
      .select('id, brand_id')
      .eq('id', coupon_id)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (couponError || !coupon) {
      return NextResponse.json(
        { error: 'Coupon not found or access denied' },
        { status: 404 }
      );
    }

    // 업데이트할 필드 구성
    const updateData: any = {};
    if (title !== undefined) {
      updateData.title = title || null;
    }
    if (expires_at !== undefined) {
      updateData.expires_at = expires_at || null;
    }

    // Update coupon
    const { data: updatedCoupon, error: updateError } = await supabase
      .from('coupons')
      .update(updateData)
      .eq('id', coupon_id)
      .select()
      .single();

    if (updateError) {
      console.error('[STUDIO COUPONS] Error updating coupon:', updateError);
      return NextResponse.json(
        { error: 'Failed to update coupon', details: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      coupon: updatedCoupon,
    });
  } catch (error) {
    console.error('[STUDIO COUPONS] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to update coupon' },
      { status: 500 }
    );
  }
}

