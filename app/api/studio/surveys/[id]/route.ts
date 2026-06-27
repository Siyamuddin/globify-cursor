import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/surveys/[id]
 * Survey 상세 정보 조회
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { id } = await params;
    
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

    // Survey 조회
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select(`
        id,
        name,
        purposes,
        domain,
        language,
        estimated_time,
        status,
        product_id,
        default_coupon_prefix,
        default_coupon_title,
        default_coupon_expires_days,
        created_at,
        updated_at
      `)
      .eq('id', id)
      .eq('brand_id', brand.id)
      .single();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // 질문 개수 조회
    const { count: questionCount } = await supabase
      .from('survey_turns')
      .select('*', { count: 'exact', head: true })
      .eq('survey_id', id);

    // 질문 목록 조회 (모든 질문 포함)
    const { data: surveyTurns, error: turnsError } = await supabase
      .from('survey_turns')
      .select('id, turn_number, question_text, question_type, collection_intent')
      .eq('survey_id', id)
      .order('turn_number', { ascending: true });

    // 응답 개수 조회
    const { count: responseCount } = await supabase
      .from('responses')
      .select('*', { count: 'exact', head: true })
      .eq('survey_id', id);

    // 프로덕트 정보 조회
    let product = null;
    if (survey.product_id) {
      const { data: productData, error: productError } = await supabase
        .from('products')
        .select('id, name, image_url, category, description')
        .eq('id', survey.product_id)
        .maybeSingle();
      
      if (!productError && productData) {
        product = productData;
      }
    }

    // Slug 생성 (ID 기반 고정값 - 상태 변경과 무관하게 동일한 slug 유지)
    const slug = `survey-${id.substring(0, 8)}`;

    return NextResponse.json({
      success: true,
      survey: {
        ...survey,
        slug: slug, // 임시로 생성된 slug (나중에 DB 필드로 마이그레이션)
        questionCount: questionCount || 0,
        responseCount: responseCount || 0,
        product: product,
        questions: surveyTurns || [], // 코어 질문 목록
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/studio/surveys/[id]
 * Survey 업데이트
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { id } = await params;
    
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

    // Survey 존재 확인
    const { data: existingSurvey, error: checkError } = await supabase
      .from('surveys')
      .select('id')
      .eq('id', id)
      .eq('brand_id', brand.id)
      .single();

    if (checkError || !existingSurvey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // 요청 body 파싱
    const body = await request.json();
    const { name, status, default_coupon_prefix, default_coupon_title, default_coupon_expires_days } = body;

    // 업데이트할 필드만 구성
    const updateData: any = {
      updated_at: new Date().toISOString(),
    };

    if (name !== undefined) updateData.name = name;
    if (status !== undefined) updateData.status = status;
    if (default_coupon_prefix !== undefined) updateData.default_coupon_prefix = default_coupon_prefix || null;
    if (default_coupon_title !== undefined) updateData.default_coupon_title = default_coupon_title || null;
    if (default_coupon_expires_days !== undefined) {
      updateData.default_coupon_expires_days = default_coupon_expires_days !== null && default_coupon_expires_days !== '' 
        ? parseInt(default_coupon_expires_days, 10) 
        : null;
    }

    // Survey 업데이트
    const { data: survey, error: updateError } = await supabase
      .from('surveys')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (updateError || !survey) {
      return NextResponse.json(
        { error: 'Failed to update survey' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      survey,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    // 설문지가 해당 브랜드에 속하는지 확인
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id')
      .eq('id', id)
      .maybeSingle();

    if (surveyError) {
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    if (!survey) {
      return NextResponse.json({ error: 'Survey not found' }, { status: 404 });
    }

    if (survey.brand_id !== brand.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // 설문지 삭제 (CASCADE로 관련 데이터도 함께 삭제됨)
    const { error: deleteError } = await supabase
      .from('surveys')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return NextResponse.json({ error: 'Failed to delete survey' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

