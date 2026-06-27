/**
 * Supabase에서 session_analytics 데이터 구조 확인 스크립트
 * 실행: npx tsx scripts/check-session-analytics.ts
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function checkSessionAnalytics() {
  try {
    console.log('🔍 Fetching session_analytics data...\n');

    // 모든 session_analytics 데이터 조회 (최대 5개)
    const { data, error } = await supabase
      .from('session_analytics')
      .select('*')
      .limit(5)
      .order('analysis_timestamp', { ascending: false });

    if (error) {
      console.error('❌ Error fetching data:', error);
      return;
    }

    if (!data || data.length === 0) {
      console.log('⚠️  No data found in session_analytics table');
      return;
    }

    console.log(`✅ Found ${data.length} record(s)\n`);

    // 첫 번째 레코드 상세 분석
    const firstRecord = data[0];
    console.log('📊 First Record Analysis:');
    console.log('─'.repeat(60));
    console.log('ID:', firstRecord.id);
    console.log('Session UUID:', firstRecord.session_uuid);
    console.log('Session ID:', firstRecord.session_id);
    console.log('Survey ID:', firstRecord.survey_id);
    console.log('Purpose:', firstRecord.purpose);
    console.log('Total Turns:', firstRecord.total_turns);
    console.log('Analysis Timestamp:', firstRecord.analysis_timestamp);
    console.log('');

    // turns_analysis 구조 분석
    console.log('🔬 turns_analysis Structure:');
    console.log('─'.repeat(60));
    console.log('Type:', typeof firstRecord.turns_analysis);
    console.log('Is Array:', Array.isArray(firstRecord.turns_analysis));
    
    if (Array.isArray(firstRecord.turns_analysis)) {
      console.log('Length:', firstRecord.turns_analysis.length);
      
      if (firstRecord.turns_analysis.length > 0) {
        const firstTurn = firstRecord.turns_analysis[0];
        console.log('\n📝 First Turn Object:');
        console.log(JSON.stringify(firstTurn, null, 2));
        console.log('\n🔑 First Turn Keys:');
        console.log(Object.keys(firstTurn));
        
        // Voice-Specific Insights에 필요한 필드 확인
        console.log('\n🎤 Voice-Specific Fields Check:');
        console.log('  sentiment_score:', firstTurn.sentiment_score !== undefined ? '✅' : '❌', firstTurn.sentiment_score);
        console.log('  sentimentScore:', firstTurn.sentimentScore !== undefined ? '✅' : '❌', firstTurn.sentimentScore);
        console.log('  score:', firstTurn.score !== undefined ? '✅' : '❌', firstTurn.score);
        console.log('  turn_number:', firstTurn.turn_number !== undefined ? '✅' : '❌', firstTurn.turn_number);
        console.log('  turnNumber:', firstTurn.turnNumber !== undefined ? '✅' : '❌', firstTurn.turnNumber);
        console.log('  turn:', firstTurn.turn !== undefined ? '✅' : '❌', firstTurn.turn);
        console.log('  voice_features:', firstTurn.voice_features !== undefined ? '✅' : '❌');
        console.log('  voiceFeatures:', firstTurn.voiceFeatures !== undefined ? '✅' : '❌');
        console.log('  transcription_similarity:', firstTurn.transcription_similarity !== undefined ? '✅' : '❌', firstTurn.transcription_similarity);
        console.log('  transcriptionSimilarity:', firstTurn.transcriptionSimilarity !== undefined ? '✅' : '❌', firstTurn.transcriptionSimilarity);
        
        if (firstTurn.voice_features) {
          console.log('\n🎙️  voice_features structure:');
          console.log(JSON.stringify(firstTurn.voice_features, null, 2));
        } else if (firstTurn.voiceFeatures) {
          console.log('\n🎙️  voiceFeatures structure:');
          console.log(JSON.stringify(firstTurn.voiceFeatures, null, 2));
        }
      }
    } else {
      console.log('⚠️  turns_analysis is not an array!');
      console.log('Value:', JSON.stringify(firstRecord.turns_analysis, null, 2));
    }

    // 모든 레코드의 turns_analysis 합치기
    console.log('\n\n🔗 Combined turns_analysis from all records:');
    console.log('─'.repeat(60));
    const allTurnsAnalysis = data.flatMap(record => {
      if (!record.turns_analysis) return [];
      if (Array.isArray(record.turns_analysis)) return record.turns_analysis;
      if (typeof record.turns_analysis === 'string') {
        try {
          const parsed = JSON.parse(record.turns_analysis);
          return Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          return [];
        }
      }
      return [record.turns_analysis];
    });
    
    console.log(`Total combined turns: ${allTurnsAnalysis.length}`);
    if (allTurnsAnalysis.length > 0) {
      console.log('Sample turn keys:', Object.keys(allTurnsAnalysis[0]));
    }

    // analysis_data 구조 확인
    console.log('\n\n📋 analysis_data Structure:');
    console.log('─'.repeat(60));
    console.log('Type:', typeof firstRecord.analysis_data);
    console.log('Is Object:', typeof firstRecord.analysis_data === 'object' && firstRecord.analysis_data !== null);
    if (typeof firstRecord.analysis_data === 'object' && firstRecord.analysis_data !== null) {
      console.log('Keys:', Object.keys(firstRecord.analysis_data));
      console.log('\nSample fields:');
      const ad = firstRecord.analysis_data;
      console.log('  repurchase_intent:', ad.repurchase_intent || ad.repurchaseIntent || 'N/A');
      console.log('  complaint_types:', ad.complaint_types || ad.complaintTypes ? '✅' : '❌');
      console.log('  message_alignment:', ad.message_alignment || ad.messageAlignment ? '✅' : '❌');
      console.log('  position_map:', ad.position_map || ad.positionMap ? '✅' : '❌');
    }

    // 모든 purposes 확인
    console.log('\n\n🎯 All Purposes:');
    console.log('─'.repeat(60));
    const purposes = [...new Set(data.map(d => d.purpose))];
    console.log(purposes);

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

checkSessionAnalytics();

