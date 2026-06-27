import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { generateCouponCode } from '@/lib/utils/coupon';

/**
 * POST /api/coupons/issue
 * Issue coupon API
 * Issues one coupon per session (prevents duplicate issuance)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { session_id } = body;

    if (!session_id) {
      return NextResponse.json(
        { error: 'session_id is required' },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // 1. 세션 정보 조회
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('id, session_id, campaign_id')
      .eq('session_id', session_id)
      .maybeSingle();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    // 2. responses 테이블에서 survey_id 가져오기
    const { data: response, error: responseError } = await supabase
      .from('responses')
      .select('survey_id')
      .eq('session_id', session_id)
      .maybeSingle();

    if (responseError || !response || !response.survey_id) {
      return NextResponse.json(
        { error: 'Response not found for this session' },
        { status: 404 }
      );
    }

    // 3. Get brand_id and coupon defaults from surveys table
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('brand_id, default_coupon_prefix, default_coupon_title, default_coupon_expires_days')
      .eq('id', response.survey_id)
      .maybeSingle();

    if (surveyError || !survey || !survey.brand_id) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // Get brand name (used as prefix default)
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('name')
      .eq('id', survey.brand_id)
      .maybeSingle();

    const brandName = brand?.name || 'BEAUTY';

    const campaignId = session.campaign_id || null; // campaign_id는 nullable
    const brandId = survey.brand_id;
    const surveyId = response.survey_id;

    // 2. Check if coupon already issued
    const { data: existingCoupon, error: checkError } = await supabase
      .from('coupons')
      .select('id, coupon_code, issued_at')
      .eq('session_id', session_id)
      .maybeSingle();

    if (checkError && checkError.code !== 'PGRST116') {
      // PGRST116은 "no rows returned" 에러이므로 무시
      console.error('[COUPON ISSUE] Error checking existing coupon:', checkError);
    }

    // 3. If coupon already exists, return existing coupon
    if (existingCoupon) {
      // Get full coupon info (including title, expires_at)
      const { data: fullCoupon } = await supabase
        .from('coupons')
        .select('id, coupon_code, title, expires_at, issued_at')
        .eq('id', existingCoupon.id)
        .single();

      return NextResponse.json({
        success: true,
        coupon: {
          id: fullCoupon?.id || existingCoupon.id,
          coupon_code: fullCoupon?.coupon_code || existingCoupon.coupon_code,
          title: fullCoupon?.title || null,
          expires_at: fullCoupon?.expires_at || null,
          session_id,
          issued_at: fullCoupon?.issued_at || existingCoupon.issued_at,
        },
        already_issued: true,
      });
    }

    // 4. Generate new coupon code (retry up to 10 times to prevent duplicates)
    // prefix: survey setting or brand name (default)
    const couponPrefix = survey.default_coupon_prefix || brandName.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 10) || 'BEAUTY';
    let couponCode = generateCouponCode(couponPrefix);
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      // Check for duplicate coupon code
      const { data: duplicateCheck } = await supabase
        .from('coupons')
        .select('id')
        .eq('coupon_code', couponCode)
        .maybeSingle();

      if (!duplicateCheck) {
        // 중복 없음, 사용 가능
        break;
      }

      // If duplicate, generate new code
      couponCode = generateCouponCode();
      attempts++;
    }

    if (attempts >= maxAttempts) {
      return NextResponse.json(
        { error: 'Failed to generate unique coupon code' },
        { status: 500 }
      );
    }

    // 5. Issue coupon (using service role key to bypass RLS)
    // title and expires_at from body or survey defaults
    const { title, expires_at } = body;
    
    // Use survey defaults (if not in body)
    const finalTitle = title || survey.default_coupon_title || null;
    
    // Calculate expires_at: use body value if present, otherwise calculate from survey default (days)
    let finalExpiresAt: string | null = null;
    if (expires_at) {
      finalExpiresAt = expires_at;
    } else if (survey.default_coupon_expires_days) {
      const issuedDate = new Date();
      const expiresDate = new Date(issuedDate);
      expiresDate.setDate(expiresDate.getDate() + survey.default_coupon_expires_days);
      finalExpiresAt = expiresDate.toISOString();
    }
    
    const { data: newCoupon, error: insertError } = await supabase
      .from('coupons')
      .insert({
        session_id,
        campaign_id: campaignId,
        brand_id: brandId,
        survey_id: surveyId,
        coupon_code: couponCode,
        title: finalTitle,
        expires_at: finalExpiresAt,
        status: 'active',
        issued_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      console.error('[COUPON ISSUE] Error inserting coupon:', insertError);
      return NextResponse.json(
        { error: 'Failed to issue coupon', details: insertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      coupon: {
        id: newCoupon.id,
        coupon_code: newCoupon.coupon_code,
        title: newCoupon.title || null,
        expires_at: newCoupon.expires_at || null,
        session_id,
        issued_at: newCoupon.issued_at,
      },
      already_issued: false,
    });
  } catch (error) {
    console.error('[COUPON ISSUE] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to issue coupon' },
      { status: 500 }
    );
  }
}

