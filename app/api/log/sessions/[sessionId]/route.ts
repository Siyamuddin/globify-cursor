import { NextRequest, NextResponse } from 'next/server';

/**
 * PATCH /api/log/sessions/:sessionId
 * 세션 완료
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const { sessionId } = await params;
    const body = await request.json();
    const { reward_code } = body;

    if (!sessionId) {
      return NextResponse.json(
        { error: 'sessionId is required' },
        { status: 400 }
      );
    }

    // TODO: Supabase에서 세션 업데이트
    // const { data, error } = await supabase
    //   .from('sessions')
    //   .update({
    //     completed_at: new Date().toISOString(),
    //     reward_code,
    //   })
    //   .eq('session_id', sessionId);

    // 임시 응답
    return NextResponse.json({
      success: true,
      session_id: sessionId,
      completed_at: new Date().toISOString(),
      reward_code,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to complete session' },
      { status: 500 }
    );
  }
}

