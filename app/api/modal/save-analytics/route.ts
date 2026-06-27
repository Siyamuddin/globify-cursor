import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * POST /api/modal/save-analytics
 * 모달 서버에서 받은 분석 결과를 Supabase에 저장
 * 
 * 모달 서버가 이 API를 호출하여 분석 결과를 저장합니다.
 * 각 목적별로 별도 행으로 저장됩니다.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // 모달 서버에서 받은 전체 JSON 구조
    const {
      session_uuid,
      session_id,
      survey_id,
      purposes,
      created_at,
      total_turns,
      analysis_timestamp,
      turns_analysis,
      comprehensive_analysis,
    } = body;

    // 필수 필드 검증
    if (!session_uuid || !session_id || !survey_id || !purposes || !comprehensive_analysis) {
      return NextResponse.json(
        { error: 'Missing required fields: session_uuid, session_id, survey_id, purposes, comprehensive_analysis' },
        { status: 400 }
      );
    }

    if (!Array.isArray(purposes) || purposes.length === 0) {
      return NextResponse.json(
        { error: 'purposes must be a non-empty array' },
        { status: 400 }
      );
    }

    if (!turns_analysis || !Array.isArray(turns_analysis)) {
      return NextResponse.json(
        { error: 'turns_analysis must be an array' },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // 각 목적별로 별도 행으로 저장
    const insertResults: Array<{
      purpose: string;
      success: boolean;
      id?: string;
      error?: string;
    }> = [];

    for (const purpose of purposes) {
      // purpose 유효성 검증
      if (!['product_decision', 'message_decision', 'portfolio_decision'].includes(purpose)) {
        insertResults.push({
          purpose,
          success: false,
          error: `Invalid purpose: ${purpose}`,
        });
        continue;
      }

      // 해당 purpose의 분석 데이터 추출
      const purposeAnalysis = comprehensive_analysis[purpose];
      if (!purposeAnalysis) {
        insertResults.push({
          purpose,
          success: false,
          error: `No analysis data for purpose: ${purpose}`,
        });
        continue;
      }

      // 공통 필드 추출
      const statisticalConfidence = purposeAnalysis.statistical_confidence || null;
      const overallSentiment = purposeAnalysis.overall_sentiment || null;
      const sentimentTrend = purposeAnalysis.sentiment_trend || null;

      try {
        // Upsert (같은 세션의 같은 목적에 대한 중복 저장 방지)
        const { data, error: insertError } = await supabase
          .from('session_analytics')
          .upsert(
            {
              session_uuid: session_uuid,
              session_id: session_id,
              survey_id: survey_id,
              purpose: purpose,
              analysis_data: purposeAnalysis, // comprehensive_analysis의 해당 purpose 데이터
              turns_analysis: turns_analysis, // 전체 turns_analysis 배열
              total_turns: total_turns || 0,
              analysis_timestamp: analysis_timestamp || new Date().toISOString(),
              statistical_confidence: statisticalConfidence,
              overall_sentiment: overallSentiment,
              sentiment_trend: sentimentTrend,
              updated_at: new Date().toISOString(),
            },
            {
              onConflict: 'session_uuid,purpose', // UNIQUE 제약 조건
            }
          )
          .select('id')
          .single();

        if (insertError) {
          insertResults.push({
            purpose,
            success: false,
            error: insertError.message,
          });
        } else {
          insertResults.push({
            purpose,
            success: true,
            id: data?.id,
          });
        }
      } catch (error) {
        insertResults.push({
          purpose,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // 결과 반환
    const successCount = insertResults.filter(r => r.success).length;
    const failureCount = insertResults.filter(r => !r.success).length;

    return NextResponse.json({
      success: failureCount === 0,
      message: `Saved ${successCount} purpose(s), ${failureCount} failed`,
      results: insertResults,
      session_uuid,
      session_id,
      survey_id,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

