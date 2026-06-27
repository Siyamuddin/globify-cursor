import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * GET /api/cron/analyze
 * 수동 호출로 모든 활성 설문을 분석
 * 
 * 사용법 (수동 호출):
 * ```bash
 * curl -X GET "https://your-app.vercel.app/api/cron/analyze" \
 *   -H "Authorization: Bearer YOUR_CRON_SECRET"
 * ```
 * 
 * 또는 브라우저에서 직접 호출:
 * - 개발자 도구 > Network 탭에서 GET 요청 생성
 * - 또는 Postman, Insomnia 등 API 클라이언트 사용
 * 
 * 환경 변수:
 * - CRON_SECRET: Vercel 환경 변수에 설정 필수
 * 
 * 반환값:
 * - success: 분석 성공 여부
 * - analyzed: 성공한 설문 수
 * - failed: 실패한 설문 수
 * - total: 전체 활성 설문 수
 */
export async function GET(request: NextRequest) {
  // 보안: Cron Secret 확인 (필수)
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET environment variable is not set' },
      { status: 500 }
    );
  }
  
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    // 모든 활성 설문 조회
    const { data: surveys, error: surveysError } = await supabaseServer
      .from('surveys')
      .select('id, purpose')
      .eq('status', 'active');

    if (surveysError) {
      return NextResponse.json(
        { error: 'Failed to fetch surveys' },
        { status: 500 }
      );
    }

    if (!surveys || surveys.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No active surveys to analyze',
        analyzed: 0,
      });
    }

    const baseUrl = process.env.VERCEL_URL 
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    // 각 설문 분석 실행
    const results = await Promise.allSettled(
      surveys.map(async (survey) => {
        try {
          const response = await fetch(`${baseUrl}/api/studio/analyze/${survey.id}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Analysis failed');
          }

          return { surveyId: survey.id, success: true };
        } catch (error) {
          return { 
            surveyId: survey.id, 
            success: false, 
            error: error instanceof Error ? error.message : 'Unknown error' 
          };
        }
      })
    );

    const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
    const failed = results.length - successful;

    return NextResponse.json({
      success: true,
      analyzed: successful,
      failed,
      total: surveys.length,
      results: results.map(r => 
        r.status === 'fulfilled' ? r.value : { success: false, error: r.reason }
      ),
    });
  } catch (error) {
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

