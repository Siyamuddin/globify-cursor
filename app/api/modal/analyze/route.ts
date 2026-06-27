import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { getAnalyticsEndpoint } from '@/lib/domains/registry';

/**
 * POST /api/modal/analyze
 * Modal API로 분석 요청 전송 (fire-and-forget)
 * 
 * 설문 완료 시 sessions.id (UUID)를 session_uuid로 전송하여 분석을 트리거합니다.
 * 분석 결과는 Supabase의 session_analytics 테이블에 자동 저장됩니다.
 * 
 * 이 API는 요청을 보내고 즉시 성공 응답을 반환합니다.
 * 실제 분석은 Modal 서버에서 비동기로 처리되므로 응답을 기다리지 않습니다.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { session_id } = body; // sessions.id (UUID)

    if (!session_id) {
      return NextResponse.json(
        { error: 'session_id is required' },
        { status: 400 }
      );
    }

    // Resolve domain (best-effort): sessions.id(UUID) -> sessions.session_id(text) -> responses.survey_id -> surveys.domain
    let domain: string | null = null;
    try {
      const { data: sessionRow } = await supabaseServer
        .from('sessions')
        .select('session_id')
        .eq('id', session_id)
        .maybeSingle();

      const sessionTextId = sessionRow?.session_id;
      if (sessionTextId) {
        const { data: latestResponse } = await supabaseServer
          .from('responses')
          .select('survey_id')
          .eq('session_id', sessionTextId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const surveyId = latestResponse?.survey_id;
        if (surveyId) {
          const { data: surveyRow } = await supabaseServer
            .from('surveys')
            .select('domain')
            .eq('id', surveyId)
            .maybeSingle();
          domain = (surveyRow as any)?.domain ?? null;
        }
      }
    } catch {
      // ignore, fallback to default domain
    }

    const modalApiUrl = getAnalyticsEndpoint(domain as any);

    // Modal API로 요청 전송 (응답을 기다리지 않음 - fire-and-forget)
    fetch(modalApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        session_uuid: session_id, // sessions.id (UUID)를 session_uuid로 전송
      }),
    }).catch((error) => {
      // 에러가 발생해도 조용히 로깅만 (설문 완료는 진행)
      console.warn('[MODAL] Failed to send request to Modal API (non-blocking):', {
        session_uuid: session_id,
        domain: domain || 'beauty',
        modalApiUrl,
        error: error instanceof Error ? error.message : String(error),
      });
    });

    // 즉시 성공 응답 반환 (요청이 전송되었음을 확인)
    return NextResponse.json({ 
      status: 'success',
      message: 'Analysis request sent. Results will be saved to Supabase session_analytics table.',
    });
  } catch (error) {
    // 에러가 발생해도 설문 완료는 진행되도록 성공 응답 반환
    return NextResponse.json({
      status: 'success',
      message: 'Analysis request sent (error logged).',
    });
  }
}

