import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * POST /api/log/sessions
 * 세션 생성
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { campaign_id, session_id, device_info, survey_id } = body;

    if (!session_id) {
      return NextResponse.json(
        { error: 'session_id is required' },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // sessions 테이블에 세션 저장 (UPSERT로 중복 키 에러 방지)
    // campaign_id는 선택적 (survey-centric 구조 지원)
    const { data, error } = await supabase
      .from('sessions')
      .upsert({
        ...(campaign_id ? { campaign_id } : {}),
        session_id,
        started_at: new Date().toISOString(),
        device_info: device_info || {},
        language: 'en',
      }, {
        onConflict: 'session_id', // session_id가 중복되면 업데이트
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Failed to create session', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      id: data.id, // UUID 반환
      session_id,
      started_at: data.started_at,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create session' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/log/sessions
 * 세션 업데이트 (completed_at, summary_recommendations 등)
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { session_id, completed_at, summary_recommendations } = body;

    if (!session_id) {
      return NextResponse.json(
        { error: 'session_id is required' },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // session_id로 세션 찾기
    const { data: existingSession, error: findError } = await supabase
      .from('sessions')
      .select('id')
      .eq('session_id', session_id)
      .maybeSingle();

    if (findError) {
      return NextResponse.json(
        { error: 'Failed to find session', details: findError.message },
        { status: 500 }
      );
    }

    if (!existingSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    // 세션 업데이트
    const updatePayload: any = {};
    if (completed_at) updatePayload.completed_at = completed_at;
    if (summary_recommendations) updatePayload.summary_recommendations = summary_recommendations;

    const { data, error } = await supabase
      .from('sessions')
      .update(updatePayload)
      .eq('id', existingSession.id)
      .select('id')
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Failed to update session', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      id: data.id,
      session_id,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update session' },
      { status: 500 }
    );
  }
}

