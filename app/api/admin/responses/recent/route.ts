import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';
import { maskPersonalInfoInText } from '@/lib/utils/privacy';
import { preprocessResponseText } from '@/lib/utils/textPreprocessing';
import { translateTextForPrivacy } from '@/lib/utils/translate';

/**
 * GET /api/admin/responses/recent
 * 어드민용 최근 응답 목록 조회 (전체 브랜드)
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

    // 완료된 세션 ID 조회 (전체 브랜드)
    const { data: completedSessions, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, session_id, completed_at')
      .not('completed_at', 'is', null)
      .not('summary_recommendations', 'is', null)
      .order('completed_at', { ascending: false })
      .limit(100);

    if (sessionsError) {
      console.error('Error fetching completed sessions:', sessionsError);
      return NextResponse.json({ error: 'Failed to fetch sessions' }, { status: 500 });
    }

    const completedSessionIds = (completedSessions || []).map(s => s.session_id).filter(Boolean);

    if (completedSessionIds.length === 0) {
      return NextResponse.json({
        success: true,
        responses: [],
      });
    }

    // 최근 응답 조회 (전체 브랜드)
    const { data: responses, error: responsesError } = await supabaseAdmin
      .from('responses')
      .select(`
        id,
        survey_id,
        session_id,
        transcript,
        sentiment,
        intent_score,
        created_at,
        extracted_slots,
        response_turns (
          id,
          question_text,
          answer_text,
          turn_number,
          confidence
        ),
        surveys (
          id,
          name,
          brands!inner (
            id,
            name
          )
        )
      `)
      .in('session_id', completedSessionIds)
      .order('created_at', { ascending: false })
      .limit(50);

    if (responsesError) {
      return NextResponse.json({ error: 'Failed to fetch responses' }, { status: 500 });
    }

    // 데이터 포맷팅
    const formattedResponses: any[] = [];

    if (responses && responses.length > 0) {
      for (const response of responses) {
        const turns = (response.response_turns as any[]) || [];
        
        if (turns.length > 0) {
          // 첫 번째 질문-답변 쌍 사용
          const firstTurn = turns[0];
          const question = firstTurn.question_text || '';
          const answer = firstTurn.answer_text || '';

          // 텍스트 전처리 및 마스킹
          const processedQuestion = await preprocessResponseText(question);
          const processedAnswer = await preprocessResponseText(answer);
          const maskedAnswer = maskPersonalInfoInText(processedAnswer);

          formattedResponses.push({
            id: response.id,
            surveyId: response.survey_id,
            surveyName: (response.surveys as any)?.name || 'Unknown Survey',
            brandName: ((response.surveys as any)?.brands as any)?.name || 'Unknown Brand',
            date: new Date(response.created_at).toLocaleString(),
            question: processedQuestion,
            answer: maskedAnswer,
            sentiment: response.sentiment,
            intent: response.intent_score,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      responses: formattedResponses.slice(0, 10), // 최근 10개만
    });
  } catch (error: any) {
    console.error('Error in GET /api/admin/responses/recent:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

