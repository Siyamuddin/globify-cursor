import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { SURVEY_QUESTIONS_BY_PURPOSE, SurveyPurpose, generateSurveyQuestions, ProductInfo } from '@/lib/log/surveyPurposes';

/**
 * GET /api/studio/surveys
 * 현재 브랜드의 설문지 목록 조회
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { 
          success: true,
          surveys: [],
          isEmpty: true,
          message: 'No surveys yet. Create your first survey to start collecting responses.'
        },
        { status: 200 }
      );
    }

    // 설문지 목록 조회
    const { data: surveys, error: surveysError } = await supabase
      .from('surveys')
      .select(`
        id,
        name,
        purposes,
        domain,
        language,
        estimated_time,
        status,
        created_at,
        updated_at
      `)
      .eq('brand_id', brand.id)
      .order('created_at', { ascending: false });

    if (surveysError) {
      return NextResponse.json(
        { error: 'Failed to fetch surveys' },
        { status: 500 }
      );
    }

    // 설문별 질문 개수 조회
    const surveyIds = surveys?.map(s => s.id) || [];
    let questionCounts: Record<string, number> = {};
    let responseCounts: Record<string, number> = {};
    
    if (surveyIds.length > 0) {
      // 질문 개수 조회
      const { data: turns, error: turnsError } = await supabase
        .from('survey_turns')
        .select('survey_id')
        .in('survey_id', surveyIds);

      if (!turnsError && turns) {
        questionCounts = turns.reduce((acc, t) => {
          acc[t.survey_id] = (acc[t.survey_id] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      }

      // 완료된 응답 개수 조회
      // session_id 형식: session_${timestamp}_${surveyNumber}_${userSessionId}
      // 두 번째 부분(surveyNumber, 인덱스 2)이 같은 것들 중에서 summary_recommendations가 null이 아닌 것의 개수
      const { data: completedSessions, error: sessionsError } = await supabase
        .from('sessions')
        .select('session_id, summary_recommendations')
        .not('summary_recommendations', 'is', null);

      if (!sessionsError && completedSessions) {
        // session_id를 파싱하여 두 번째 부분(surveyNumber) 추출
        // session_id 형식: session_${timestamp}_${surveyNumber}_${userSessionId}
        // parts[0] = "session"
        // parts[1] = timestamp
        // parts[2] = surveyNumber (두 번째 부분)
        // parts[3] = userSessionId (세 번째 부분, 마지막)
        const surveyNumberToSessionIds = new Map<string, string[]>();
        for (const session of completedSessions) {
          const parts = session.session_id.split('_');
          if (parts.length >= 4) {
            const surveyNumber = parts[2]; // 두 번째 부분 (인덱스 2)
            const existing = surveyNumberToSessionIds.get(surveyNumber) || [];
            existing.push(session.session_id);
            surveyNumberToSessionIds.set(surveyNumber, existing);
          }
        }

        // 각 survey_id에 대해 매칭되는 surveyNumber 찾기
        // surveyNumber는 survey_id의 일부이거나 survey_id 자체일 수 있음
        // 일단 모든 survey_id에 대해 responses를 조회하고 session_id로 필터링
        const { data: responses, error: responsesError } = await supabase
          .from('responses')
          .select('survey_id, session_id')
          .in('survey_id', surveyIds);

        if (!responsesError && responses) {
          // 완료된 세션의 session_id 집합
          const completedSessionIdsSet = new Set(completedSessions.map(s => s.session_id));
          
          // 완료된 세션의 응답만 필터링하여 카운트
          const completedResponses = responses.filter(r => completedSessionIdsSet.has(r.session_id));
          
          // survey_id별로 그룹화하여 카운트
          responseCounts = completedResponses.reduce((acc, r) => {
            acc[r.survey_id] = (acc[r.survey_id] || 0) + 1;
            return acc;
          }, {} as Record<string, number>);
        }
      }
    }

    // 데이터 포맷팅
    const formattedSurveys = surveys?.map(survey => {
      // Slug 생성 (ID 기반 고정값 - 상태 변경과 무관하게 동일한 slug 유지)
      const slug = `survey-${survey.id.substring(0, 8)}`;
      
      return {
        id: survey.id,
        name: survey.name,
        purposes: survey.purposes || [],
        language: survey.language,
        estimated_time: survey.estimated_time,
        status: survey.status,
        created_at: survey.created_at,
        questionCount: questionCounts[survey.id] || 0,
        responseCount: responseCounts[survey.id] || 0,
        slug: slug, // 고정된 slug (Survey ID 기반)
      };
    }) || [];

    return NextResponse.json({
      success: true,
      surveys: formattedSurveys,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/studio/surveys
 * 새로운 설문지 생성 (제품 정보와 목적 기반)
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    // 요청 body 파싱
    const body = await request.json();
    const { productId, purpose, domain } = body;

    if (!productId || !purpose) {
      return NextResponse.json(
        { error: 'productId and purpose are required' },
        { status: 400 }
      );
    }

    // 목적 유효성 검사
    const validPurposes: SurveyPurpose[] = ['product_decision', 'message_decision', 'portfolio_decision'];
    if (!validPurposes.includes(purpose as SurveyPurpose)) {
      return NextResponse.json(
        { error: 'Invalid purpose. Must be one of: product_decision, message_decision, portfolio_decision' },
        { status: 400 }
      );
    }

    // 제품 정보 조회
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, name, category, description')
      .eq('id', productId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404 }
      );
    }

    // 제품 정보 파싱 (description에서 keyBenefits, ingredients, targetSkinType 추출)
    let productInfo: ProductInfo = {
      name: product.name,
      category: product.category || undefined,
    };

    if (product.description) {
      try {
        // description이 JSON 문자열인지 확인
        let desc: any;
        if (typeof product.description === 'string') {
          // JSON으로 시작하는지 확인 (중괄호로 시작)
          const trimmed = product.description.trim();
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            desc = JSON.parse(product.description);
          } else {
            // 일반 텍스트인 경우 빈 객체로 처리
            desc = {};
          }
        } else {
          desc = product.description;
        }
        
        productInfo.keyBenefits = desc.keyBenefits || [];
        productInfo.ingredients = desc.ingredients || [];
        productInfo.targetSkinType = desc.targetSkinType || undefined;
      } catch (e) {
        // JSON 파싱 실패 시 무시 (기본값 사용)
        // 기본값 유지 (이미 빈 배열/undefined로 초기화됨)
      }
    }

    // 제품 정보를 기반으로 질문 동적 생성 (GPT API 사용)
    // domain 파라미터 전달 (기본값 beauty)
    const questions = await generateSurveyQuestions(
      purpose as SurveyPurpose, 
      productInfo,
      domain || 'beauty'
    );
    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { error: 'No questions found for this purpose' },
        { status: 500 }
      );
    }

    // 설문지 이름 생성 (제품명 + 목적)
    const purposeLabels: Record<SurveyPurpose, string> = {
      product_decision: 'Product Decision',
      message_decision: 'Message Decision',
      portfolio_decision: 'Portfolio Decision',
    };
    const surveyName = `${product.name} - ${purposeLabels[purpose as SurveyPurpose]}`;

    // 예상 시간 계산
    // - 핵심 질문당 평균 대답 시간: 5-7초 (평균 6초)
    // - 추가 질문/꼬리 질문 고려: 핵심 질문당 평균 1.5개의 추가 질문 (각 5-7초)
    // - 질문당 총 시간: 6초 (핵심) + 9초 (추가 질문 1.5개) = 약 15초
    // - 대화 흐름, 자연스러운 전환 등을 고려하여 질문당 20초로 계산
    const timePerQuestion = 20; // 초 단위
    const baseTime = questions.length * timePerQuestion;
    
    // 최소 5분, 최대 10분으로 제한
    const estimatedTime = Math.min(Math.max(baseTime, 300), 600);

    // 설문지 생성
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .insert({
        brand_id: brand.id,
        name: surveyName,
        purposes: [purpose],
        domain: typeof domain === 'string' && domain.trim().length > 0 ? domain.trim() : 'beauty',
        language: 'en', // 영어로 생성
        estimated_time: estimatedTime,
        status: 'draft',
        product_id: productId, // 프로덕트 ID 저장
      })
      .select('id')
      .single();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Failed to create survey' },
        { status: 500 }
      );
    }

    // 질문들 생성 (survey_turns)
    // QUESTION_ID_TO_INTENT를 import
    const { QUESTION_ID_TO_INTENT } = await import('@/lib/log/surveyPurposes');
    
    // 모든 질문 저장 (코어 질문 7개 + 개인정보 질문 5개 = 총 12개)
    // turn_number는 1부터 시작
    const surveyTurns = questions.map((question, index) => ({
      survey_id: survey.id,
      turn_number: index + 1,
      question_text: question.text,
      question_type: question.type === 'numeric' ? 'number' : 'open',
      collection_intent: question.collectionIntent || QUESTION_ID_TO_INTENT[question.id] || question.id, // collectionIntent 우선, 없으면 매핑 또는 ID 사용
    }));
    
    // turn_number 검증 (제약 조건 확인: 최대 14개)
    const maxTurnNumber = Math.max(...surveyTurns.map(t => t.turn_number));
    if (maxTurnNumber > 14) {
      console.error(`Turn number exceeds limit: ${maxTurnNumber} (max: 14)`);
      return NextResponse.json(
        { error: `Too many questions: ${maxTurnNumber} (maximum: 14)` },
        { status: 400 }
      );
    }

    const { error: turnsError } = await supabase
      .from('survey_turns')
      .insert(surveyTurns);

    if (turnsError) {
      // 설문지는 생성되었지만 질문 생성 실패 시 롤백
      await supabase.from('surveys').delete().eq('id', survey.id);
      return NextResponse.json(
        { error: 'Failed to create survey questions' },
        { status: 500 }
      );
    }

    // 생성된 설문지 정보 반환
    return NextResponse.json({
      success: true,
      survey: {
        id: survey.id,
        name: surveyName,
        purposes: [purpose],
        language: 'en',
        estimated_time: estimatedTime,
        questionCount: questions.length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
