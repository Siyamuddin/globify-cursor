import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';
import { maskPersonalInfoInText } from '@/lib/utils/privacy';
import { preprocessResponseText } from '@/lib/utils/textPreprocessing';

/**
 * GET /api/admin/responses/[id]
 * 응답 상세 정보 조회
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

    // 응답 상세 정보 조회
    const { data: response, error: responseError } = await supabaseAdmin
      .from('responses')
      .select(`
        *,
        surveys!inner(
          id,
          name,
          brand_id,
          brands!inner(
            id,
            name,
            auth_user_id
          )
        ),
        response_turns(
          id,
          question_text,
          answer_text,
          turn_number,
          confidence
        )
      `)
      .eq('id', id)
      .single();

    if (responseError || !response) {
      return NextResponse.json({ error: 'Response not found' }, { status: 404 });
    }

    // 브랜드 사용자 정보 조회
    let brandUser = null;
    if (response.surveys?.brands?.auth_user_id) {
      const { data: user, error: userError } = await supabaseAdmin
        .from('users')
        .select('id, email, name')
        .eq('id', response.surveys.brands.auth_user_id)
        .single();

      if (!userError && user) {
        brandUser = user;
      }
    }

    // 전사 내용 마스킹 및 전처리
    const transcript = response.transcript || '';
    const maskedTranscript = maskPersonalInfoInText(transcript);
    const processedTranscript = await preprocessResponseText(maskedTranscript);

    // response_turns 마스킹
    const processedTurns = await Promise.all(
      ((response.response_turns as any[]) || []).map(async (turn: any) => {
        const maskedQuestion = maskPersonalInfoInText(turn.question_text || '');
        const maskedAnswer = maskPersonalInfoInText(turn.answer_text || '');
        return {
          ...turn,
          question_text: await preprocessResponseText(maskedQuestion),
          answer_text: await preprocessResponseText(maskedAnswer),
        };
      })
    );

    // 데이터 포맷팅
    const formattedResponse = {
      id: response.id,
      surveyId: response.survey_id,
      sessionId: response.session_id,
      transcript: processedTranscript,
      sentiment: response.sentiment,
      intentScore: response.intent_score,
      createdAt: response.created_at,
      survey: {
        id: response.surveys?.id,
        name: response.surveys?.name,
        brand: {
          id: response.surveys?.brands?.id,
          name: response.surveys?.brands?.name,
          user: brandUser,
        },
      },
      turns: processedTurns,
    };

    return NextResponse.json({
      success: true,
      response: formattedResponse,
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/responses/[id]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/responses/[id]
 * 응답 삭제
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

    // 권한 확인 (admin 또는 super_admin만)
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // 응답 삭제
    const { error: deleteError } = await supabaseAdmin
      .from('responses')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return NextResponse.json(
        { error: 'Failed to delete response', details: deleteError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Response deleted successfully',
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/admin/responses/[id]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

