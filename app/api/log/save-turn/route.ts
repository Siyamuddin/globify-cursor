import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * POST /api/log/save-turn
 * 질문-답변 쌍을 백그라운드로 저장 (오디오 파일 포함)
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    
    const sessionId = formData.get('session_id') as string;
    const responseId = formData.get('response_id') as string;
    const surveyTurnId = formData.get('survey_turn_id') as string;
    const turnNumber = parseInt(formData.get('turn_number') as string);
    const questionText = formData.get('question_text') as string;
    const answerText = formData.get('answer_text') as string;
    const questionAudio = formData.get('question_audio') as File | null;
    const answerAudio = formData.get('answer_audio') as File | null;
    const questionIntentRaw = formData.get('question_intent') as string | null;
    // 빈 문자열이나 null인 경우 null로 처리 (꼬리질문인 경우 명시적으로 null 허용)
    const questionIntent = questionIntentRaw && questionIntentRaw.trim() !== '' ? questionIntentRaw.trim() : null;
    const confidence = formData.get('confidence') ? parseFloat(formData.get('confidence') as string) : 1.0;

    if (!sessionId || !responseId || !surveyTurnId || !turnNumber || !questionText || !answerText) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // 꼬리질문인 경우 로그에 명시
    if (!questionIntent) {
      console.log('[SAVE-TURN] Follow-up question detected (question_intent is null)');
    } else if (questionIntent.startsWith('personal_info_')) {
    }

    // 서버 사이드에서 Storage 업로드를 위해 서비스 역할 키 사용 (RLS 우회)
    // 주의: 서비스 역할 키는 서버 사이드에서만 사용하고 클라이언트에 노출하지 마세요
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // 1. 오디오 파일 업로드 (백그라운드)
    let questionAudioUrl: string | null = null;
    let answerAudioUrl: string | null = null;

    const uploadPromises: Promise<void>[] = [];

    if (questionAudio && questionAudio.size > 0) {
      uploadPromises.push(
        (async () => {
          const questionPath = `${sessionId}/question_${turnNumber}.webm`;
          
          const { data: questionUpload, error: questionError } = await supabase.storage
            .from('responses')
            .upload(questionPath, questionAudio, {
              contentType: 'audio/webm',
              upsert: true,
            });

          if (!questionError && questionUpload) {
            // Signed URL 생성 (private 버킷이므로)
            const { data: signedUrl } = await supabase.storage
              .from('responses')
              .createSignedUrl(questionPath, 31536000); // 1년 유효
            
            if (signedUrl) {
              questionAudioUrl = signedUrl.signedUrl || null;
            }
          }
        })()
      );
    }

    if (answerAudio && answerAudio.size > 0) {
      uploadPromises.push(
        (async () => {
          const answerPath = `${sessionId}/answer_${turnNumber}.webm`;
          
          const { data: answerUpload, error: answerError } = await supabase.storage
            .from('responses')
            .upload(answerPath, answerAudio, {
              contentType: 'audio/webm',
              upsert: true,
            });

          if (!answerError && answerUpload) {
            // Signed URL 생성
            const { data: signedUrl } = await supabase.storage
              .from('responses')
              .createSignedUrl(answerPath, 31536000);
            
            if (signedUrl) {
              answerAudioUrl = signedUrl.signedUrl || null;
            }
          }
        })()
      );
    }

    // 오디오 업로드 병렬 처리
    await Promise.all(uploadPromises);

    // 2. response_turns에 저장
    // question_intent는 null이 허용됨 (꼬리질문인 경우)
    const insertData: any = {
        response_id: responseId,
        survey_turn_id: surveyTurnId,
        turn_number: turnNumber,
        question_text: questionText,
        answer_text: answerText,
        question_audio_url: questionAudioUrl,
        answer_audio_url: answerAudioUrl,
      question_intent: questionIntent, // null이어도 허용 (꼬리질문)
        confidence: confidence,
    };
    
    console.log('[SAVE-TURN] Inserting response_turn:', {
      turnNumber,
      surveyTurnId,
      questionIntent: questionIntent || 'null (follow-up question)',
      hasQuestionText: !!questionText,
      hasAnswerText: !!answerText,
    });
    
    const { data: turn, error: turnError } = await supabase
      .from('response_turns')
      .insert(insertData)
      .select()
      .single();

    if (turnError) {
      // CHECK 제약 조건 위반인 경우 (question_intent 관련)
      const isCheckConstraintError = turnError.code === '23514' && 
        turnError.message?.includes('question_intent_check');
      
      if (isCheckConstraintError && questionIntent) {
        // personal_info intent인 경우 마이그레이션 미적용 가능성 높음
        if (questionIntent.startsWith('personal_info_')) {
          return NextResponse.json(
            { 
              error: 'Failed to save response turn', 
              details: `question_intent '${questionIntent}' is not allowed. Please apply migration 020_add_personal_info_intents.sql to the database.`,
              code: turnError.code,
              hint: 'Migration 020_add_personal_info_intents.sql must be applied to allow personal_info intents',
              questionIntent,
            },
            { status: 500 }
          );
        }
      }
      return NextResponse.json(
        { 
          error: 'Failed to save response turn', 
          details: turnError.message,
          code: turnError.code,
          hint: turnError.hint,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      turn_id: turn.id,
    });
  } catch (error) {
    return NextResponse.json(
      { 
        error: 'Internal server error',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

