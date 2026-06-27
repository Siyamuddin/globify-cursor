import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';
import { maskPersonalInfoInText } from '@/lib/utils/privacy';
import { preprocessResponseText } from '@/lib/utils/textPreprocessing';
import { translateTextForPrivacy } from '@/lib/utils/translate';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createSupabaseServerClient();
    // 캐시 저장을 위한 서비스 역할 키 클라이언트 (RLS 우회)
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    // 응답 조회 (해당 브랜드의 설문지에 속한 응답만)
    // extracted_slots는 가져오되, personal_info는 프론트엔드에서 마스킹 처리
    const { data: response, error: responseError } = await supabase
      .from('responses')
      .select(`
        id,
        created_at,
        transcript,
        sentiment,
        intent_score,
        survey_id,
        extracted_slots,
        surveys!inner(
          id,
          name,
          brand_id,
          products(name)
        )
      `)
      .eq('id', id)
      .eq('surveys.brand_id', brand.id)
      .maybeSingle();

    if (responseError) {
      return NextResponse.json({ error: 'Failed to fetch response' }, { status: 500 });
    }

    if (!response) {
      return NextResponse.json({ error: 'Response not found' }, { status: 404 });
    }

    // Response turns 조회
    const { data: turns, error: turnsError } = await supabase
      .from('response_turns')
      .select('*')
      .eq('response_id', id)
      .order('turn_number', { ascending: true });

    if (turnsError) {
    }

    // Supabase join 결과는 배열일 수 있으므로 처리
    const surveys = Array.isArray(response.surveys) ? response.surveys[0] : response.surveys;
    const products = surveys?.products ? (Array.isArray(surveys.products) ? surveys.products[0] : surveys.products) : null;

    // 개인정보 추출 (마스킹용)
    const personalInfo = response.extracted_slots?.personal_info || null;

    // 서버 사이드에서 transcript 처리: 캐시 확인 -> 마스킹 -> 번역(선택적) -> 재마스킹(선택적) -> 전처리
    const rawTranscript = response.transcript?.trim() || '';
    let processedTranscript = '';
    if (rawTranscript) {
      // 캐시 확인
      const { data: cachedResponse } = await supabase
        .from('masked_responses')
        .select('masked_transcript')
        .eq('response_id', response.id)
        .maybeSingle();
      
      if (cachedResponse?.masked_transcript) {
        // 캐시에서 가져오기
        processedTranscript = cachedResponse.masked_transcript;
      } else {
        // 캐시가 없으면 처리 후 저장
        const maskedTranscript = maskPersonalInfoInText(rawTranscript, personalInfo);
        const translatedTranscript = await translateTextForPrivacy(maskedTranscript, 'ko');
        const enableTranslation = process.env.ENABLE_TRANSLATION === 'true';
        const finalMaskedTranscript = enableTranslation
          ? maskPersonalInfoInText(translatedTranscript, personalInfo)
          : translatedTranscript;
        processedTranscript = preprocessResponseText(finalMaskedTranscript);
        
        // 캐시에 저장
        supabaseAdmin
          .from('masked_responses')
          .upsert({
            response_id: response.id,
            masked_transcript: processedTranscript,
            updated_at: new Date().toISOString(),
          }, {
            onConflict: 'response_id'
          })
          .then(({ error }) => {
            if (error) {
              console.warn('Failed to cache masked response:', error);
            }
          });
      }
    }

    // 서버 사이드에서 turns 처리: 캐시 확인 -> 마스킹 -> 번역(선택적) -> 재마스킹(선택적) -> 전처리
    const turnIds = (turns || []).map((t: any) => t.id).filter(Boolean);
    const { data: cachedTurns } = turnIds.length > 0
      ? await supabase
          .from('masked_response_turns')
          .select('response_turn_id, masked_question_text, masked_answer_text')
          .in('response_turn_id', turnIds)
      : { data: null };
    
    const cacheMap = new Map(
      (cachedTurns || []).map((ct: any) => [ct.response_turn_id, ct])
    );
    
    const enableTranslation = process.env.ENABLE_TRANSLATION === 'true';
    const processedTurns = await Promise.all(
      (turns || []).map(async (turn: any) => {
        // 캐시 확인
        const cached = turn.id ? cacheMap.get(turn.id) : null;
        
        const processText = async (text: string | null | undefined, cachedText?: string | null) => {
          if (!text?.trim()) return null;
          
          if (cachedText) {
            // 캐시에서 가져오기
            return cachedText;
          }
          
          // 캐시가 없으면 처리
          const masked = maskPersonalInfoInText(text, personalInfo);
          const translated = await translateTextForPrivacy(masked, 'ko');
          const finalMasked = enableTranslation
            ? maskPersonalInfoInText(translated, personalInfo)
            : translated;
          return preprocessResponseText(finalMasked);
        };

        const processedQuestion = await processText(turn.question_text, cached?.masked_question_text);
        const processedAnswer = await processText(turn.answer_text, cached?.masked_answer_text);
        const processedUserText = await processText(turn.user_text);
        const processedAssistantText = await processText(turn.assistant_text);

        // 캐시가 없었고 처리한 경우 저장
        if (!cached && turn.id && (processedQuestion || processedAnswer)) {
          supabaseAdmin
            .from('masked_response_turns')
            .upsert({
              response_turn_id: turn.id,
              response_id: response.id,
              turn_number: turn.turn_number || 0,
              masked_question_text: processedQuestion,
              masked_answer_text: processedAnswer,
              updated_at: new Date().toISOString(),
            }, {
              onConflict: 'response_turn_id'
            })
            .then(({ error }) => {
              if (error) {
                console.warn('Failed to cache masked response turn:', error);
              }
            });
        }

        return {
          ...turn,
          question_text: processedQuestion,
          answer_text: processedAnswer,
          user_text: processedUserText,
          assistant_text: processedAssistantText,
        };
      })
    );

    return NextResponse.json({
      success: true,
      response: {
        id: response.id,
        surveyId: response.survey_id,
        surveyName: surveys?.name || 'Unknown Survey',
        productName: products?.name || 'Unknown Product',
        date: new Date(response.created_at).toLocaleString(),
        intent: response.intent_score,
        sentiment: response.sentiment,
        transcript: processedTranscript,
        turns: processedTurns,
        // extracted_slots는 전달하되, personal_info는 마스킹된 버전만 전달 (보안 강화)
        extracted_slots: response.extracted_slots ? {
          ...response.extracted_slots,
          personal_info: null, // personal_info는 전달하지 않음
        } : null,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

