import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * GET /api/debug/session-analytics
 * Supabase에서 직접 session_analytics 데이터를 조회하여 구조 확인
 * survey_id가 없으면 모든 데이터 조회
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('survey_id');

    const supabase = supabaseServer;

    // session_analytics 데이터 조회 (survey_id가 있으면 필터링, 없으면 모든 데이터)
    let query = supabase
      .from('session_analytics')
      .select('*')
      .limit(5)
      .order('analysis_timestamp', { ascending: false });
    
    if (surveyId) {
      query = query.eq('survey_id', surveyId);
    }
    
    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      return NextResponse.json({
        message: 'No data found',
        survey_id: surveyId,
        count: 0,
      });
    }

    // 데이터 구조 분석
    const analysis = {
      total_records: data.length,
      sample_record: {
        id: data[0].id,
        session_uuid: data[0].session_uuid,
        session_id: data[0].session_id,
        survey_id: data[0].survey_id,
        purpose: data[0].purpose,
        total_turns: data[0].total_turns,
        analysis_timestamp: data[0].analysis_timestamp,
      },
      turns_analysis_structure: {
        type: typeof data[0].turns_analysis,
        is_array: Array.isArray(data[0].turns_analysis),
        length: Array.isArray(data[0].turns_analysis) ? data[0].turns_analysis.length : 'N/A',
        sample_item: Array.isArray(data[0].turns_analysis) && data[0].turns_analysis.length > 0
          ? data[0].turns_analysis[0]
          : data[0].turns_analysis,
        sample_keys: Array.isArray(data[0].turns_analysis) && data[0].turns_analysis.length > 0
          ? Object.keys(data[0].turns_analysis[0])
          : typeof data[0].turns_analysis === 'object' && data[0].turns_analysis !== null
          ? Object.keys(data[0].turns_analysis)
          : [],
      },
      analysis_data_structure: {
        type: typeof data[0].analysis_data,
        is_object: typeof data[0].analysis_data === 'object' && data[0].analysis_data !== null,
        keys: typeof data[0].analysis_data === 'object' && data[0].analysis_data !== null
          ? Object.keys(data[0].analysis_data)
          : [],
        sample_fields: typeof data[0].analysis_data === 'object' && data[0].analysis_data !== null
          ? {
              repurchase_intent: data[0].analysis_data.repurchase_intent || data[0].analysis_data.repurchaseIntent,
              complaint_types: data[0].analysis_data.complaint_types || data[0].analysis_data.complaintTypes,
              message_alignment: data[0].analysis_data.message_alignment || data[0].analysis_data.messageAlignment,
              position_map: data[0].analysis_data.position_map || data[0].analysis_data.positionMap,
            }
          : null,
      },
      all_purposes: [...new Set(data.map(d => d.purpose))],
      all_turns_analysis_combined: data.flatMap(d => {
        if (!d.turns_analysis) return [];
        if (Array.isArray(d.turns_analysis)) return d.turns_analysis;
        if (typeof d.turns_analysis === 'string') {
          try {
            const parsed = JSON.parse(d.turns_analysis);
            return Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            return [];
          }
        }
        return [d.turns_analysis];
      }),
      voice_specific_fields_check: (() => {
        const allTurns = data.flatMap(d => {
          if (!d.turns_analysis) return [];
          if (Array.isArray(d.turns_analysis)) return d.turns_analysis;
          return [d.turns_analysis];
        });
        
        if (allTurns.length === 0) {
          return {
            has_data: false,
            message: 'No turns_analysis data found',
          };
        }

        const firstTurn = allTurns[0];
        return {
          has_data: true,
          total_turns: allTurns.length,
          sample_turn_keys: Object.keys(firstTurn),
          has_sentiment_score: firstTurn.sentiment_score !== undefined || firstTurn.sentimentScore !== undefined || firstTurn.score !== undefined,
          has_turn_number: firstTurn.turn_number !== undefined || firstTurn.turnNumber !== undefined || firstTurn.turn !== undefined,
          has_voice_features: firstTurn.voice_features !== undefined || firstTurn.voiceFeatures !== undefined,
          has_transcription_similarity: firstTurn.transcription_similarity !== undefined || firstTurn.transcriptionSimilarity !== undefined,
          sentiment_score_value: firstTurn.sentiment_score || firstTurn.sentimentScore || firstTurn.score,
          turn_number_value: firstTurn.turn_number || firstTurn.turnNumber || firstTurn.turn,
          voice_features_structure: firstTurn.voice_features || firstTurn.voiceFeatures,
        };
      })(),
    };

    return NextResponse.json({
      success: true,
      survey_id: surveyId || 'all',
      analysis,
      raw_data_sample: data[0], // 첫 번째 레코드 전체
      all_survey_ids: [...new Set(data.map(d => d.survey_id))], // 모든 survey_id 목록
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

