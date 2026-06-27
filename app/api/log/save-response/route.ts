import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * POST /api/log/save-response
 * 설문 응답 저장 (비정규화 구조)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      campaign_id,
      survey_id,
      session_id,
      transcript,
      response_turns,
      extracted_slots,
      device_info,
    } = body;

    if (!survey_id || !session_id) {
      return NextResponse.json(
        { error: 'survey_id and session_id are required' },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // 응답 저장 (비정규화 구조)
    // campaign_id는 선택적 (survey-centric 구조 지원)
    // response_turns는 별도 테이블(response_turns)로 저장되므로 여기서는 저장하지 않음
    const { data: response, error: saveError } = await supabase
      .from('responses')
      .insert({
        ...(campaign_id ? { campaign_id } : {}),
        survey_id,
        session_id,
        transcript: transcript || '',
        extracted_slots: extracted_slots || {},
        device_info: device_info || {},
        // response_turns는 별도 테이블로 저장되므로 제거
        // response_turns: response_turns || [],
      })
      .select()
      .single();

    if (saveError) {
      return NextResponse.json(
        { error: 'Failed to save response', details: saveError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      response_id: response.id,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

