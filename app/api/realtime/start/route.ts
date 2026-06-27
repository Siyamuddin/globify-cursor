import { NextRequest, NextResponse } from 'next/server';
import { getRealtimeAnalyzer } from '@/lib/realtime/analyzer';

/**
 * POST /api/realtime/start
 * 실시간 분석 서비스 시작
 * 
 * 주의: 이 API는 서버 사이드에서만 호출 가능합니다.
 * Vercel의 경우 Edge Functions나 Serverless Functions에서 사용하거나,
 * 별도의 서버 인스턴스에서 실행해야 합니다.
 */
export async function POST(request: NextRequest) {
  // 보안: 인증 확인 (선택적)
  const authHeader = request.headers.get('authorization');
  const secret = process.env.REALTIME_ANALYZER_SECRET;

  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const analyzer = getRealtimeAnalyzer();

    if (!analyzer) {
      return NextResponse.json(
        { 
          error: 'RealtimeAnalyzer not available',
          message: 'Required environment variables are missing or running on client side'
        },
        { status: 500 }
      );
    }

    await analyzer.start();

    return NextResponse.json({
      success: true,
      message: 'RealtimeAnalyzer started successfully',
    });
  } catch (error) {
    return NextResponse.json(
      { 
        error: 'Failed to start RealtimeAnalyzer',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/realtime/stop
 * 실시간 분석 서비스 중지
 */
export async function DELETE(request: NextRequest) {
  const secret = process.env.REALTIME_ANALYZER_SECRET;
  const authHeader = request.headers.get('authorization');

  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const analyzer = getRealtimeAnalyzer();

    if (!analyzer) {
      return NextResponse.json(
        { error: 'RealtimeAnalyzer not available' },
        { status: 500 }
      );
    }

    await analyzer.stop();

    return NextResponse.json({
      success: true,
      message: 'RealtimeAnalyzer stopped successfully',
    });
  } catch (error) {
    return NextResponse.json(
      { 
        error: 'Failed to stop RealtimeAnalyzer',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

