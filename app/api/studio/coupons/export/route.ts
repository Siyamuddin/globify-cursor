import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/coupons/export
 * Export coupon list as CSV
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

    // Fetch coupon list (automatically filtered by brand via RLS)
    // Only select columns that are displayed in the UI: Coupon Code, Title, Expires At, Status
    let query = supabase
      .from('coupons')
      .select(`
        coupon_code,
        title,
        expires_at,
        status
      `)
      .eq('brand_id', brand.id)
      .order('issued_at', { ascending: false });

    // 필터 적용
    if (campaignId) {
      query = query.eq('campaign_id', campaignId);
    }
    if (status) {
      query = query.eq('status', status);
    }

    const { data: coupons, error: couponsError } = await query;

    if (couponsError) {
      console.error('[COUPON EXPORT] Error fetching coupons:', couponsError);
      return NextResponse.json(
        { error: 'Failed to export coupons', details: couponsError.message },
        { status: 500 }
      );
    }

    // CSV 헤더 (현재 UI에 보여지는 컬럼만)
    const headers = [
      'Coupon Code',
      'Title',
      'Expires At',
      'Status',
    ];

    // CSV 데이터 생성
    const csvRows = [
      headers.join(','),
      ...(coupons || []).map((coupon: any) => {
        const row = [
          `"${coupon.coupon_code || ''}"`,
          `"${coupon.title || ''}"`,
          `"${coupon.expires_at || ''}"`,
          `"${coupon.status || ''}"`,
        ];
        return row.join(',');
      }),
    ];

    const csvContent = csvRows.join('\n');

    // CSV 파일 다운로드
    const filename = `coupons_${new Date().toISOString().split('T')[0]}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('[COUPON EXPORT] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to export coupons' },
      { status: 500 }
    );
  }
}

