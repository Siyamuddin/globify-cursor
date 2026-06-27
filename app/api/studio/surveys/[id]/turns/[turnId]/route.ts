import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * PATCH /api/studio/surveys/[id]/turns/[turnId]
 * Survey Turn (질문) 업데이트
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; turnId: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { id: surveyId, turnId } = await params;
    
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

    // Survey 존재 확인 및 권한 확인
    const { data: existingSurvey, error: checkError } = await supabase
      .from('surveys')
      .select('id')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .single();

    if (checkError || !existingSurvey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // Survey Turn 존재 확인
    const { data: existingTurn, error: turnCheckError } = await supabase
      .from('survey_turns')
      .select('id, survey_id')
      .eq('id', turnId)
      .eq('survey_id', surveyId)
      .single();

    if (turnCheckError || !existingTurn) {
      return NextResponse.json(
        { error: 'Survey turn not found' },
        { status: 404 }
      );
    }

    // 요청 body 파싱
    const body = await request.json();
    const { question_text } = body;

    if (!question_text || typeof question_text !== 'string' || question_text.trim() === '') {
      return NextResponse.json(
        { error: 'question_text is required and must be a non-empty string' },
        { status: 400 }
      );
    }

    // Survey Turn 업데이트
    const updateData: any = {
      question_text: question_text.trim(),
    };
    
    // updated_at 필드가 있으면 업데이트 (없으면 무시)
    // updated_at은 자동으로 업데이트될 수 있으므로 선택적으로 처리
    
    const { data: updatedTurn, error: updateError } = await supabase
      .from('survey_turns')
      .update(updateData)
      .eq('id', turnId)
      .select()
      .single();

    if (updateError) {
      console.error('Failed to update survey turn:', {
        error: updateError,
        turnId,
        surveyId,
        questionText: question_text.trim(),
      });
      return NextResponse.json(
        { 
          error: 'Failed to update survey turn',
          details: updateError.message || 'Unknown error',
        },
        { status: 500 }
      );
    }

    if (!updatedTurn) {
      return NextResponse.json(
        { 
          error: 'Failed to update survey turn',
          details: 'Update succeeded but no data returned',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      turn: updatedTurn,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

