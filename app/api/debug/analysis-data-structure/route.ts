import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * GET /api/debug/analysis-data-structure
 * session_analytics 테이블의 실제 analysis_data 구조를 상세히 분석
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('survey_id');
    const purpose = searchParams.get('purpose'); // product_decision, message_decision, portfolio_decision

    const supabase = supabaseServer;

    // session_analytics 데이터 조회
    let query = supabase
      .from('session_analytics')
      .select('*')
      .limit(10)
      .order('analysis_timestamp', { ascending: false });
    
    if (surveyId) {
      query = query.eq('survey_id', surveyId);
    }
    
    if (purpose) {
      query = query.eq('purpose', purpose);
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
        survey_id: surveyId || 'all',
        purpose: purpose || 'all',
        count: 0,
      });
    }

    // 각 purpose별로 데이터 구조 분석
    const structureAnalysis: Record<string, any> = {};

    data.forEach((record: any) => {
      const recordPurpose = record.purpose;
      
      if (!structureAnalysis[recordPurpose]) {
        structureAnalysis[recordPurpose] = {
          count: 0,
          sample_records: [],
          all_keys: new Set<string>(),
          key_types: {} as Record<string, string>,
          sample_values: {} as Record<string, any>,
        };
      }

      structureAnalysis[recordPurpose].count++;
      
      if (structureAnalysis[recordPurpose].sample_records.length < 3) {
        structureAnalysis[recordPurpose].sample_records.push({
          id: record.id,
          session_id: record.session_id,
          purpose: record.purpose,
          analysis_data: record.analysis_data,
          analysis_data_keys: record.analysis_data ? Object.keys(record.analysis_data) : [],
        });
      }

      // analysis_data의 모든 키 수집
      if (record.analysis_data && typeof record.analysis_data === 'object') {
        Object.keys(record.analysis_data).forEach(key => {
          structureAnalysis[recordPurpose].all_keys.add(key);
          
          const value = record.analysis_data[key];
          const valueType = Array.isArray(value) ? 'array' : 
                          value === null ? 'null' : 
                          typeof value;
          
          if (!structureAnalysis[recordPurpose].key_types[key]) {
            structureAnalysis[recordPurpose].key_types[key] = valueType;
          }
          
          // 샘플 값 저장 (첫 번째 레코드의 값)
          if (!structureAnalysis[recordPurpose].sample_values[key] && value !== null && value !== undefined) {
            if (Array.isArray(value)) {
              structureAnalysis[recordPurpose].sample_values[key] = {
                type: 'array',
                length: value.length,
                sample_item: value.length > 0 ? value[0] : null,
                sample_item_keys: value.length > 0 && typeof value[0] === 'object' ? Object.keys(value[0]) : null,
              };
            } else if (typeof value === 'object') {
              structureAnalysis[recordPurpose].sample_values[key] = {
                type: 'object',
                keys: Object.keys(value),
                sample: value,
              };
            } else {
              structureAnalysis[recordPurpose].sample_values[key] = value;
            }
          }
        });
      }
    });

    // Set을 배열로 변환
    Object.keys(structureAnalysis).forEach(purpose => {
      structureAnalysis[purpose].all_keys = Array.from(structureAnalysis[purpose].all_keys);
    });

    return NextResponse.json({
      success: true,
      survey_id: surveyId || 'all',
      purpose: purpose || 'all',
      total_records: data.length,
      structure_analysis: structureAnalysis,
      raw_sample: data[0], // 첫 번째 레코드 전체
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

