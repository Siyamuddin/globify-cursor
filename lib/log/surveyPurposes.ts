import { SurveyTurn } from './types';
import { getDomainProfile } from '@/lib/domains/registry';

/**
 * 보이스 서베이의 3가지 목적
 */
export type SurveyPurpose = 
  | 'product_decision'    // 제품 개선/유지/단종 결정
  | 'message_decision'   // 마케팅 메시지 결정
  | 'portfolio_decision'; // 라인업 포지션 결정

/**
 * 제품 정보 인터페이스
 */
export interface ProductInfo {
  name: string;
  keyBenefits?: string[];
  ingredients?: string[];
  targetSkinType?: string;
  category?: string;
}

/**
 * 질문 ID를 코어 질문 의도로 매핑
 */
export const QUESTION_ID_TO_INTENT: Record<string, string> = {
  // product_decision
  'pd-1': 'first_impression',
  'pd-2': 'usage_context',
  'pd-3': 'perceived_efficacy',
  'pd-4': 'complaint_elements',
  'pd-5': 'improvement_request',
  'pd-6': 'complaint_elements', // 부작용도 불만 요소로 분류
  'pd-7': 'repurchase_intent',
  'pd-8': 'repurchase_intent',
  
  // message_decision
  'md-1': 'pre_use_expectation',
  'md-2': 'pre_use_expectation',
  'md-3': 'actual_impression',
  'md-4': 'customer_language',
  'md-5': 'marketing_alignment',
  'md-6': 'marketing_alignment',
  'md-7': 'actual_impression',
  
  // portfolio_decision
  'pfd-1': 'first_impression',
  'pfd-2': 'usage_context',
  'pfd-3': 'portfolio_position',
  'pfd-4': 'comparison_products',
  'pfd-5': 'portfolio_position',
  'pfd-6': 'switching_context',
  'pfd-7': 'repurchase_intent',
  'pfd-8': 'repurchase_intent',
  
  // personal info questions
  'info-skin-type': 'personal_info_skin_type',
  'info-skin-concerns': 'personal_info_skin_concerns',
  'info-age': 'personal_info_age',
  'info-gender': 'personal_info_gender',
  'info-location': 'personal_info_location',
};

/**
 * GPT API를 사용하여 질문을 동적으로 생성하는 함수
 * 제품 정보를 고려하여 자연스럽고 맥락에 맞는 질문 생성
 * 질문 순서: 심플한 것 → 구체적인 것 (거부감 없이 진행)
 * 코어 질문: 7개 (개인정보 포함 시 총 8-9개)
 * @param domain - Product domain (beauty, electronics_shaver, etc.) - defaults to beauty for backward compatibility
 */
export async function generateSurveyQuestions(
  purpose: SurveyPurpose,
  productInfo?: ProductInfo,
  domain: string = 'beauty'
): Promise<SurveyTurn[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return getFallbackQuestions(purpose, productInfo);
  }

  // 목적별 필수 수집 요소 정의 (collectionIntents.ts에서 가져오기)
  const { getRequiredIntents, getIntentInfo } = await import('./collectionIntents');
  const requiredElements: Record<SurveyPurpose, string[]> = {
    product_decision: getRequiredIntents('product_decision') as string[],
    message_decision: getRequiredIntents('message_decision') as string[],
    portfolio_decision: getRequiredIntents('portfolio_decision') as string[],
  };

  // 제품 정보를 프롬프트에 포함
  const productContext = buildProductContext(productInfo);
  const requiredIntents = requiredElements[purpose];

  // 목적별 상세 설명 및 질문 예시
  const purposeDetails: Record<SurveyPurpose, { description: string; focus: string; exampleIntents: string[] }> = {
    product_decision: {
      description: 'Gather feedback to help decide whether to improve, maintain, or discontinue the product',
      focus: 'Focus on product experience, problems, improvements, and repurchase likelihood. Ask about what works, what doesn\'t, and what needs to change.',
      exampleIntents: ['complaint_elements', 'improvement_request', 'perceived_efficacy', 'repurchase_intent'],
    },
    message_decision: {
      description: 'Understand how customers perceive and describe the product, and whether marketing messages align with their experience',
      focus: 'Focus on customer language, expectations vs reality, and marketing message alignment. Ask about how they describe it, what they expected, and what marketing messages they remember.',
      exampleIntents: ['customer_language', 'expectation_gap', 'message_alignment', 'marketing_mentions'],
    },
    portfolio_decision: {
      description: 'Understand how this product fits into the customer\'s routine and compares to other products',
      focus: 'Focus on product position in their routine, comparison with other products, and switching behavior. Ask about where it fits, what else they use, and if they would switch.',
      exampleIntents: ['portfolio_position', 'switching_intent', 'comparison_products', 'unique_value'],
    },
  };

  const purposeDetail = purposeDetails[purpose];

  // GPT API로 질문 생성
  const prompt = `You are an expert survey designer creating voice-based product feedback questions for Gen Z users (20s, US-based).

PRODUCT INFORMATION:
${productContext}

SURVEY PURPOSE: ${purpose}
**Purpose Description**: ${purposeDetail.description}
**Focus Area**: ${purposeDetail.focus}
**Key Intents to Emphasize**: ${purposeDetail.exampleIntents.join(', ')}

This survey is specifically for ${purpose === 'product_decision' ? 'PRODUCT DECISION' : purpose === 'message_decision' ? 'MESSAGE DECISION' : 'PORTFOLIO DECISION'}.
The questions MUST be tailored to this specific purpose. Do NOT create generic questions that could work for any purpose.

**Purpose-Specific Question Examples**:
${purpose === 'product_decision' 
  ? `- Product Decision questions should focus on: "What problems did you have?", "What would you improve?", "How well did it work?", "Would you buy it again?"`
  : purpose === 'message_decision'
  ? `- Message Decision questions should focus on: "How would you describe it?", "What did you expect before using it?", "What marketing messages do you remember?", "Did it match what you expected?"`
  : `- Portfolio Decision questions should focus on: "Where does this fit in your routine?", "What other products do you use?", "Would you switch to something else?", "What makes this unique?"`}

REQUIRED COLLECTION INTENTS (must be covered in exactly 7 core questions):
${requiredIntents.map((intent, i) => {
    const intentInfo = getIntentInfo(intent as any);
    const desc = intentInfo?.description || intent;
    
    // 목적별 질문 예시 추가
    let questionExample = '';
    if (purpose === 'product_decision') {
      if (intent === 'repurchase_intent') questionExample = 'Example: "On a scale of 0-10, would you buy it again?"';
      else if (intent === 'complaint_elements') questionExample = 'Example: "What didn\'t work for you?"';
      else if (intent === 'improvement_request') questionExample = 'Example: "What would you change?"';
      else if (intent === 'perceived_efficacy') questionExample = 'Example: "Did you notice any benefits?"';
      else if (intent === 'usage_context') questionExample = 'Example: "When do you use it?"';
      else if (intent === 'emotional_intensity') questionExample = 'Example: "How do you feel about it?"';
      else if (intent === 'discontinuation_risk') questionExample = 'Example: "Would you stop using it?"';
    } else if (purpose === 'message_decision') {
      if (intent === 'message_alignment') questionExample = 'Example: "Did it match what the marketing said?"';
      else if (intent === 'customer_language') questionExample = 'Example: "How would you describe it in your own words?"';
      else if (intent === 'expectation_gap') questionExample = 'Example: "Was it different from what you expected?"';
      else if (intent === 'pre_use_expectation') questionExample = 'Example: "What did you expect before using it?"';
      else if (intent === 'actual_impression') questionExample = 'Example: "What stood out to you?"';
      else if (intent === 'positive_reactions') questionExample = 'Example: "What did you like about it?"';
      else if (intent === 'marketing_mentions') questionExample = 'Example: "What marketing messages do you remember?"';
    } else if (purpose === 'portfolio_decision') {
      if (intent === 'portfolio_position') questionExample = 'Example: "Where does this fit in your routine?"';
      else if (intent === 'switching_intent') questionExample = 'Example: "Would you switch to something else?"';
      else if (intent === 'switching_resistance') questionExample = 'Example: "What keeps you from switching?"';
      else if (intent === 'comparison_products') questionExample = 'Example: "What other products do you use?"';
      else if (intent === 'unique_value') questionExample = 'Example: "What makes this different?"';
      else if (intent === 'role_perception') questionExample = 'Example: "What\'s its role in your routine?"';
      else if (intent === 'usage_context') questionExample = 'Example: "When do you use it?"';
    }
    
    return `${i + 1}. ${intent} - ${desc} ${questionExample ? `(${questionExample})` : ''}`;
  }).join('\n')}

CRITICAL QUESTION DESIGN REQUIREMENTS:
1. Create exactly 7 core questions
   ${purpose === 'product_decision' 
     ? `- For Product Decision: 6 voice questions + 1 numeric question (repurchase_intent only)
   - The repurchase_intent question MUST be numeric type (0-10 scale)
   - All other questions MUST be voice type`
     : purpose === 'message_decision'
     ? `- For Message Decision: ALL 7 questions MUST be voice type
   - DO NOT create repurchase_intent questions (not in required intents)
   - Focus on marketing message alignment, customer language, and expectations`
     : `- For Portfolio Decision: 6 voice questions + 1 numeric question (repurchase_intent only)
   - The repurchase_intent question MUST be numeric type (0-10 scale)
   - All other questions MUST be voice type`}
2. Question order: Start with SIMPLE, OPEN-ENDED questions → Progress to SPECIFIC, DETAILED questions
   - Question 1-2: Very simple, easy to answer (first impression, when/where they use it) - Build rapport
   - Question 3-4: Moderately specific (benefits, complaints) - Explore experience
   - Question 5-6: More specific (improvements, emotional response) - Deep dive
   ${purpose === 'message_decision' 
     ? `- Question 7: Most specific (marketing message alignment or customer language) - Final insight`
     : `- Question 7: Most specific (repurchase intent - numeric) - Decision point`}
   - For usage_context questions, use "When" instead of "How" (e.g., "When do you use it?" not "How do you use it?")
3. Each question must have a CLEAR, SINGLE collection intent from the required list above
4. QUESTION LENGTH: Maximum 8-12 words (10-15 sec read time). ONE question per turn. NO combining with "and/or". NO long context like "Given that...". Prefer positive: "What makes you repurchase?" not "What makes you not repurchase?"
5. SHORTER PHRASES: Use shorter, more natural phrases. For repurchase questions, prefer "Would you buy this again?" or "Would you buy [product] again?" instead of "How likely are you to repurchase this product?". Keep it conversational and brief.
6. TONE: Casual, friendly, like a friend. Use contractions ("What'd", "How'd"). Natural connectors: "So", "Tell me".
7. STYLE: Casual chat, not formal survey. Show genuine interest.
8. PRODUCT INFO: Mention briefly if relevant (max 2-3 ingredients, 1-2 benefits). Don't overload.
9. FLOW: Questions should flow naturally. Total survey under 5 minutes.
10. FORMATTING: DO NOT use markdown formatting like **bold** or *italic*. Use plain text only. No asterisks or special formatting characters.

PERSONAL INFO QUESTIONS (after core 7, max 4-6 words each):
${getDomainProfile(domain).personalInfoPrompts.map((p, i) => `${i + 1}. ${p.key}: "${p.question}"`).join('\n')}

Return ONLY a valid JSON object with this exact structure:
{
  "questions": [
    {
      "id": "pd-1" (or "md-1", "pfd-1" for message/portfolio),
      "type": "voice" or "numeric",
      "text": "The question text",
      "collection_intent": "exact_intent_from_required_list",
      "min": 0 (only for numeric type),
      "max": 10 (only for numeric type)
    },
    ... (7 core questions + 5 personal info questions = 12 total)
  ]
}

IMPORTANT:
${purpose === 'message_decision'
  ? `- Message Decision: ALL questions must be "voice" type (NO numeric questions)
- DO NOT create repurchase_intent questions - it's not in the required intents for Message Decision
- Focus on marketing message alignment, customer language, expectations, and marketing mentions`
  : `- Use "numeric" type ONLY for repurchase_intent questions (${purpose === 'product_decision' ? 'Product Decision' : 'Portfolio Decision'} only)
- All other questions must be "voice" type`}
- Each collection_intent must match exactly one from the required list above
- Questions should reference the product name naturally: "${productInfo?.name || 'this product'}"
- **KEEP QUESTIONS SHORT** - Max 10-12 words (TTS should be 3-4 seconds)
- **USE CASUAL, FRIENDLY TONE** - Like talking to a friend, not a survey
- **AVOID LONG EXPLANATIONS** - Gen Z prefers quick, direct questions
- Make questions feel like a natural conversation, not an interview or interrogation
- Use contractions and casual language ("What'd", "How'd", "It's", "You're")
- Sound genuinely curious, not robotic or corporate

**CRITICAL: PURPOSE-SPECIFIC QUESTION REQUIREMENTS**
You MUST create questions that are SPECIFIC to ${purpose === 'product_decision' ? 'PRODUCT DECISION' : purpose === 'message_decision' ? 'MESSAGE DECISION' : 'PORTFOLIO DECISION'}.
${purpose === 'product_decision' 
  ? `- Product Decision questions MUST focus on: problems, improvements, effectiveness, repurchase
  - DO NOT ask about marketing messages, customer language, or portfolio position
  - Examples of CORRECT questions: "What didn't work?", "What would you improve?", "Did it work for you?", "Would you buy it again?" (numeric 0-10)
  - Examples of WRONG questions: "How would you describe it?" (too generic), "What marketing do you remember?" (wrong purpose)
  - MUST include ONE numeric question for repurchase_intent (0-10 scale)`
  : purpose === 'message_decision'
  ? `- Message Decision questions MUST focus on: customer language, marketing alignment, expectations, advertising copy
  - DO NOT ask about product problems, improvements, portfolio position, or REPURCHASE INTENT
  - DO NOT create repurchase_intent questions - it's NOT in the required intents for Message Decision
  - ALL 7 questions MUST be voice type (NO numeric questions)
  - Examples of CORRECT questions: "How would you describe it?", "What did you expect?", "What marketing messages do you remember?", "Did it match the ads?", "What words would you use?"
  - Examples of WRONG questions: "What would you improve?" (wrong purpose), "Would you buy it again?" (wrong purpose - repurchase_intent not needed), "What other products do you use?" (wrong purpose)`
  : `- Portfolio Decision questions MUST focus on: product position, comparison, switching, unique value
  - DO NOT ask about product problems, improvements, or marketing messages
  - Examples of CORRECT questions: "Where does this fit in your routine?", "What other products do you use?", "Would you switch?", "What makes this unique?", "Would you buy it again?" (numeric 0-10)
  - Examples of WRONG questions: "What would you improve?" (wrong purpose), "What marketing do you remember?" (wrong purpose)
  - MUST include ONE numeric question for repurchase_intent (0-10 scale)`}
  
Each question MUST be clearly tied to its collection_intent and MUST be specific to this survey purpose.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are an expert survey designer. Return ONLY valid JSON array, no other text.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7, // 창의성과 일관성의 균형
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return getFallbackQuestions(purpose, productInfo);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    
    // JSON 파싱
    let questions: SurveyTurn[];
    try {
      const parsed = JSON.parse(content);
      // response_format이 json_object이므로 questions 필드에서 가져옴
      questions = parsed.questions || [];
      
      if (!Array.isArray(questions) || questions.length === 0) {
        return getFallbackQuestions(purpose, productInfo);
      }
    } catch (e) {
      return getFallbackQuestions(purpose, productInfo);
    }

    // 검증 및 정규화
    return validateAndNormalizeQuestions(questions, purpose, requiredIntents);
  } catch (error) {
    return getFallbackQuestions(purpose, productInfo);
  }
}

/**
 * 제품 정보를 프롬프트용 텍스트로 변환
 */
function buildProductContext(productInfo?: ProductInfo): string {
  if (!productInfo) return 'No product information available.';
  
  const parts: string[] = [];
  parts.push(`Product Name: ${productInfo.name}`);
  
  if (productInfo.category) {
    parts.push(`Category: ${productInfo.category}`);
  }
  
  if (productInfo.keyBenefits && productInfo.keyBenefits.length > 0) {
    parts.push(`Key Benefits: ${productInfo.keyBenefits.join(', ')}`);
  }
  
  if (productInfo.ingredients && productInfo.ingredients.length > 0) {
    parts.push(`Key Ingredients: ${productInfo.ingredients.join(', ')}`);
  }
  
  if (productInfo.targetSkinType) {
    parts.push(`Target Skin Type: ${productInfo.targetSkinType}`);
  }
  
  return parts.join('\n');
}

/**
 * 질문 검증 및 정규화
 */
function validateAndNormalizeQuestions(
  questions: any[],
  purpose: SurveyPurpose,
  requiredIntents: string[]
): SurveyTurn[] {
  const normalized: SurveyTurn[] = [];
  const usedIntents = new Set<string>();
  
  questions.forEach((q, index) => {
    // 기본 구조 검증
    if (!q.id || !q.text || !q.type) {
      return;
    }

    // collection_intent 설정
    const intent = q.collection_intent || getIntentFromId(q.id, purpose);
    
    // 중복 intent 체크 (개인정보 질문 제외)
    if (q.id.startsWith('pd-') || q.id.startsWith('md-') || q.id.startsWith('pfd-')) {
      if (usedIntents.has(intent) && !['repurchase_intent'].includes(intent)) {
        return;
      }
      usedIntents.add(intent);
    }

    const question: SurveyTurn = {
      id: q.id,
      type: q.type === 'numeric' ? 'numeric' : 'voice',
      text: q.text,
      collectionIntent: intent,
    };

    if (q.type === 'numeric') {
      question.min = q.min ?? 0;
      question.max = q.max ?? 10;
    }

    normalized.push(question);
  });

  return normalized;
}

/**
 * 질문 ID에서 intent 추출 (fallback)
 */
function getIntentFromId(id: string, purpose: SurveyPurpose): string {
  const prefix = purpose === 'product_decision' ? 'pd' : 
                 purpose === 'message_decision' ? 'md' : 'pfd';
  
  if (id.startsWith(`${prefix}-`)) {
    const num = parseInt(id.split('-')[1]);
    // 기본 매핑 (필요시 확장)
    const intentMap: Record<string, Record<number, string>> = {
      'pd': {
        1: 'first_impression',
        2: 'usage_context',
        3: 'perceived_efficacy',
        4: 'complaint_elements',
        5: 'improvement_request',
        6: 'complaint_elements',
        7: 'repurchase_intent',
        8: 'repurchase_intent',
      },
      'md': {
        1: 'pre_use_expectation',
        2: 'pre_use_expectation',
        3: 'actual_impression',
        4: 'customer_language',
        5: 'marketing_alignment',
        6: 'marketing_alignment',
        7: 'actual_impression',
      },
      'pfd': {
        1: 'first_impression',
        2: 'usage_context',
        3: 'portfolio_position',
        4: 'comparison_products',
        5: 'portfolio_position',
        6: 'switching_context',
        7: 'repurchase_intent',
        8: 'repurchase_intent',
      },
    };
    
    return intentMap[prefix]?.[num] || 'first_impression';
  }
  
  return 'first_impression';
}

/**
 * GPT API 실패 시 사용할 fallback 질문
 */
function getFallbackQuestions(
  purpose: SurveyPurpose,
  productInfo?: ProductInfo
): SurveyTurn[] {
  const productName = productInfo?.name || 'this product';
  const keyBenefits = productInfo?.keyBenefits || [];
  
  // 개인 정보 수집 질문 (모든 목적에 공통)
  const personalInfoQuestions: SurveyTurn[] = [
    {
      id: 'info-skin-type',
      type: 'voice',
      text: "What's your skin type? For example, dry, oily, combination, sensitive, or normal?",
      collectionIntent: 'personal_info_skin_type',
    },
    {
      id: 'info-skin-concerns',
      type: 'voice',
      text: "What are your main skin concerns or goals? For example, anti-aging, hydration, acne, brightening, or something else?",
      collectionIntent: 'personal_info_skin_concerns',
    },
    {
      id: 'info-age',
      type: 'voice',
      text: "How old are you?",
      collectionIntent: 'personal_info_age',
    },
    {
      id: 'info-gender',
      type: 'voice',
      text: "What's your gender?",
      collectionIntent: 'personal_info_gender',
    },
    {
      id: 'info-location',
      type: 'voice',
      text: "What state or region are you located in? For example, California, New York, Texas, or another state?",
      collectionIntent: 'personal_info_location',
    },
  ];
  
  switch (purpose) {
    case 'product_decision':
      const pdCore: SurveyTurn[] = [
        // 1. 첫인상 (짧고 친근하게)
        {
          id: 'pd-1',
          type: 'voice',
          text: `What'd you think when you first tried ${productName}?`,
          collectionIntent: 'first_impression',
        },
        // 2. 사용 맥락 (짧고 간결하게)
        {
          id: 'pd-2',
          type: 'voice',
          text: `When do you use ${productName}?`,
          collectionIntent: 'usage_context',
        },
        // 3. 체감 효능 (짧게, 제품 정보 자연스럽게)
        {
          id: 'pd-3',
          type: 'voice',
          text: keyBenefits.length > 0
            ? `Notice any benefits? Like ${keyBenefits[0]} or anything?`
            : `Notice any benefits from using it?`,
          collectionIntent: 'perceived_efficacy',
        },
        // 4. 불만 요소 (짧고 부담 없게)
        {
          id: 'pd-4',
          type: 'voice',
          text: `Anything you'd change about ${productName}?`,
          collectionIntent: 'complaint_elements',
        },
        // 5. 개선 요청 (간결하게)
        {
          id: 'pd-5',
          type: 'voice',
          text: `If you could change one thing, what would it be?`,
          collectionIntent: 'improvement_request',
        },
        // 6. 감정 강도 (짧고 친근하게)
        {
          id: 'pd-6',
          type: 'voice',
          text: `How do you feel about it overall?`,
          collectionIntent: 'emotional_intensity',
        },
        // 7. 재구매 의향 (수치로 측정)
        {
          id: 'pd-7',
          type: 'numeric',
          text: `On a scale of 0 to 10, how likely are you to buy it again?`,
          min: 0,
          max: 10,
          collectionIntent: 'repurchase_intent',
        },
      ];
      
      return [...pdCore, ...personalInfoQuestions];

    case 'message_decision':
      const mdCore: SurveyTurn[] = [
        // 1. 관심 유발 요인 (짧고 친근하게)
        {
          id: 'md-1',
          type: 'voice',
          text: `What made you want to try ${productName}?`,
          collectionIntent: 'pre_use_expectation',
        },
        // 2. 사용 전 기대 (간결하게)
        {
          id: 'md-2',
          type: 'voice',
          text: `What'd you expect it to do?`,
          collectionIntent: 'pre_use_expectation',
        },
        // 3. 실제 경험 (기대 vs 실제)
        {
          id: 'md-3',
          type: 'voice',
          text: `How'd it compare to what you expected?`,
          collectionIntent: 'expectation_gap',
        },
        // 4. 고객 언어 (자연스러운 표현)
        {
          id: 'md-4',
          type: 'voice',
          text: `How would you describe it to a friend?`,
          collectionIntent: 'customer_language',
        },
        // 5. 마케팅 메시지 기억 (자발적 언급)
        {
          id: 'md-5',
          type: 'voice',
          text: `Remember any ads or claims about it?`,
          collectionIntent: 'marketing_alignment',
        },
        // 6. 메시지 일치 여부 (핵심)
        {
          id: 'md-6',
          type: 'voice',
          text: `Did it live up to those claims?`,
          collectionIntent: 'marketing_alignment',
        },
        // 7. 실제 인상 (마무리)
        {
          id: 'md-7',
          type: 'voice',
          text: `What stood out most to you?`,
          collectionIntent: 'actual_impression',
        },
      ];
      
      return [...mdCore, ...personalInfoQuestions];

    case 'portfolio_decision':
      const pfdCore: SurveyTurn[] = [
        // 1. 첫 경험 (짧고 친근하게)
        {
          id: 'pfd-1',
          type: 'voice',
          text: `What made you try ${productName}?`,
          collectionIntent: 'first_impression',
        },
        // 2. 사용 맥락 (간결하게)
        {
          id: 'pfd-2',
          type: 'voice',
          text: `When do you use it?`,
          collectionIntent: 'usage_context',
        },
        // 3. 자사 제품 사용 (포트폴리오 관계)
        {
          id: 'pfd-3',
          type: 'voice',
          text: `Use any other products from our brand?`,
          collectionIntent: 'portfolio_position',
        },
        // 4. 비교 제품 (경쟁/대체)
        {
          id: 'pfd-4',
          type: 'voice',
          text: `Compare it to other products you use?`,
          collectionIntent: 'comparison_products',
        },
        // 5. 포지션 인식 (역할)
        {
          id: 'pfd-5',
          type: 'voice',
          text: `What's its role in your routine?`,
          collectionIntent: 'portfolio_position',
        },
        // 6. 스위칭 맥락 (안정성)
        {
          id: 'pfd-6',
          type: 'voice',
          text: `If it wasn't available, what'd you use instead?`,
          collectionIntent: 'switching_context',
        },
        // 7. 재구매 의향 (수치)
        {
          id: 'pfd-7',
          type: 'numeric',
          text: `On a scale of 0 to 10, how likely are you to buy it again?`,
          min: 0,
          max: 10,
          collectionIntent: 'repurchase_intent',
        },
      ];
      
      return [...pfdCore, ...personalInfoQuestions];
  }
}

/**
 * 각 목적별 질문 세트 (5-10분 내 완료) - 레거시 호환성 유지
 * 제품 정보가 없는 경우 기본 질문 세트 반환
 */
export const SURVEY_QUESTIONS_BY_PURPOSE: Record<SurveyPurpose, SurveyTurn[]> = {
  product_decision: [
    {
      id: 'pd-1',
      type: 'voice',
      text: 'Tell me about your very first experience with our product. What was your initial impression when you first tried it?',
      // 수집 요인: 첫인상, 감정 강도, 기대 vs 실제
    },
    {
      id: 'pd-2',
      type: 'voice',
      text: 'How do you typically use this product? When do you use it, and in what situations?',
      // 수집 요인: 사용 맥락 (when, why, situation)
    },
    {
      id: 'pd-3',
      type: 'voice',
      text: 'What specific benefits or effects have you noticed from using this product? How strong are these effects?',
      // 수집 요인: 체감 효능 (hasEffect, intensity, specificBenefits)
    },
    {
      id: 'pd-4',
      type: 'voice',
      text: 'What aspects of the product do you think could be improved? Be as specific as possible - texture, scent, packaging, absorption, anything.',
      // 수집 요인: 불만 요소 (type, severity, description)
    },
    {
      id: 'pd-5',
      type: 'voice',
      text: 'If you could change just one thing about this product, what would it be? Why is that the most important to you?',
      // 수집 요인: 개선 요청 (improvementRequest), 우선순위
    },
    {
      id: 'pd-6',
      type: 'voice',
      text: 'Have you experienced any irritation, breakouts, or negative reactions from using this product?',
      // 수집 요인: 부작용, 안전성 이슈
    },
    {
      id: 'pd-7',
      type: 'numeric',
      text: 'On a scale of 0 to 10, how likely are you to repurchase this product?',
      min: 0,
      max: 10,
      // 수집 요인: 재구매 의향
    },
    {
      id: 'pd-8',
      type: 'voice',
      text: 'What would make you more likely to repurchase? Or what would make you stop using it?',
      // 수집 요인: 재구매 결정 요인, 단종 위험 요소
    },
  ],

  message_decision: [
    {
      id: 'md-1',
      type: 'voice',
      text: 'What made you interested in trying this product? What specifically caught your attention - was it an ad, a friend\'s recommendation, or something else?',
      // 수집 요인: 관심 유발 요인, 마케팅 채널 효과
    },
    {
      id: 'md-2',
      type: 'voice',
      text: 'What were your expectations before using this product? What did you think it would do for you?',
      // 수집 요인: 사용 전 기대 (whyInterested, whatExpected)
    },
    {
      id: 'md-3',
      type: 'voice',
      text: 'What was your actual experience? How did it compare to what you expected?',
      // 수집 요인: 기대 vs 실제, 불일치 지점
    },
    {
      id: 'md-4',
      type: 'voice',
      text: 'How would you describe this product to a friend? What exact words or phrases would you use?',
      // 수집 요인: 고객 언어 (rawQuotes, keywords), 자발적 표현
    },
    {
      id: 'md-5',
      type: 'voice',
      text: 'What marketing messages or claims do you remember seeing or hearing about this product? Did you see these before or after trying it?',
      // 수집 요인: 마케팅 포인트 언급 (claim, source: spontaneous/prompted)
    },
    {
      id: 'md-6',
      type: 'voice',
      text: 'Did the product live up to those marketing messages? Which ones matched your experience and which ones didn\'t?',
      // 수집 요인: 마케팅 포인트 일치 여부 (alignment: match/mismatch/exaggerated)
    },
    {
      id: 'md-7',
      type: 'voice',
      text: 'What stood out most to you about this product? What\'s the one thing you remember most?',
      // 수집 요인: 실제 인상 (memorableAspects, standoutFeatures)
    },
  ],

  portfolio_decision: [
    {
      id: 'pfd-1',
      type: 'voice',
      text: 'Tell me about your first experience with this product. What made you try it?',
      // 수집 요인: 첫 경험, 시도 동기
    },
    {
      id: 'pfd-2',
      type: 'voice',
      text: 'When do you typically use this product? What situation or time of day? How often?',
      // 수집 요인: 사용 시점/상황 (when, situation, frequency)
    },
    {
      id: 'pfd-3',
      type: 'voice',
      text: 'Do you use any other products from our brand? Which ones, and how do you use them together?',
      // 수집 요인: 자사 제품 사용, 라인업 관계
    },
    {
      id: 'pfd-4',
      type: 'voice',
      text: 'How does this product compare to other products you use for similar purposes? Are there any products you use instead of this one?',
      // 수집 요인: 비교 대상 제품 (same_brand/competitor/alternative), 대체 가능성
    },
    {
      id: 'pfd-5',
      type: 'voice',
      text: 'What role does this product play in your routine? Is it essential, optional, or something you could easily replace?',
      // 수집 요인: 포지션 인식 (role: primary/secondary/alternative/replacement)
    },
    {
      id: 'pfd-6',
      type: 'voice',
      text: 'If this product wasn\'t available, what would you use instead? Would you switch to another product from our brand or a competitor?',
      // 수집 요인: 스위칭 맥락 (wouldSwitch, toWhat, reason)
    },
    {
      id: 'pfd-7',
      type: 'numeric',
      text: 'On a scale of 0 to 10, how likely are you to repurchase this product?',
      min: 0,
      max: 10,
      // 수집 요인: 재구매 의향
    },
    {
      id: 'pfd-8',
      type: 'voice',
      text: 'What\'s the main reason for that score? What would make you more or less likely to repurchase?',
      // 수집 요인: 재구매 점수 이유, 결정 요인
    },
  ],
};

/**
 * 각 목적별 수집 데이터 구조
 */
export interface ProductDecisionData {
  // 사용 맥락
  usageContext?: {
    when?: string;        // 언제 사용하는지
    why?: string;         // 왜 사용하는지
    situation?: string;   // 어떤 상황에서 사용하는지
  };
  
  // 체감 효능
  perceivedEfficacy?: {
    hasEffect: boolean;   // 효과가 있는가
    intensity?: 'low' | 'medium' | 'high';  // 효과 강도
    specificBenefits?: string[];  // 구체적 이점
  };
  
  // 불만 요소
  complaints?: {
    type: 'texture' | 'irritation' | 'absorption' | 'scent' | 'packaging' | 'price' | 'other';
    severity: 'low' | 'medium' | 'high';  // 불만 강도
    description: string;  // 구체적 설명
  }[];
  
  // 감정 강도
  emotionalIntensity?: 'low' | 'medium' | 'high';
  
  // 개선 요청
  improvementRequest?: string;  // "딱 하나만 고친다면?"
  
  // 재구매 의향
  repurchaseIntent?: number;  // 0-10
}

export interface MessageDecisionData {
  // 사용 전 기대
  preExpectation?: {
    whyInterested?: string;  // 왜 관심을 가졌는지
    whatExpected?: string;   // 무엇을 기대했는지
  };
  
  // 실제 인상
  actualImpression?: {
    memorableAspects?: string[];  // 기억에 남는 점
    standoutFeatures?: string[];   // 눈에 띄는 특징
  };
  
  // 마케팅 포인트 언급
  marketingMentions?: {
    claim: string;           // 언급된 마케팅 포인트
    source: 'spontaneous' | 'prompted';  // 자발적 언급인지 질문 유도 후인지
    alignment: 'match' | 'mismatch' | 'exaggerated';  // 기대 vs 실제 일치 여부
  }[];
  
  // 고객 언어
  customerLanguage?: {
    rawQuotes: string[];     // 고객이 실제로 사용한 표현
    keywords: string[];      // 키워드
  };
  
  // 기대 vs 실제 불일치
  expectationGap?: {
    area: string;           // 불일치 영역
    description: string;    // 설명
  }[];
}

export interface PortfolioDecisionData {
  // 비교 대상 제품
  comparisonProducts?: {
    type: 'same_brand' | 'competitor' | 'alternative';
    productName?: string;
    context?: string;  // 언제 비교하는지
  }[];
  
  // 재구매 의향
  repurchaseIntent?: number;  // 0-10
  repurchaseReason?: string;  // 점수 이유
  
  // 사용 시점/상황
  usageContext?: {
    when?: string;        // 언제 사용하는지
    situation?: string;   // 어떤 상황에서 사용하는지
    frequency?: 'daily' | 'weekly' | 'occasional' | 'rare';
  };
  
  // 포지션 인식
  positionPerception?: {
    role: 'primary' | 'secondary' | 'alternative' | 'replacement';
    description?: string;  // "이 제품은 언제 쓰는 제품인가"
  };
  
  // 스위칭 맥락
  switchingContext?: {
    wouldSwitch: boolean;
    toWhat?: string;
    reason?: string;
  };
}

/**
 * 각 목적별 분석 결과 구조
 */
export interface ProductDecisionAnalysis {
  // 개별 응답 단위
  individual?: {
    complaintTags: string[];        // 불만 유형 태깅
    complaintSeverityScore: number; // 불만 강도 스코어
    improvementRequestCluster: string; // 개선 요청 클러스터
  };
  
  // 30개 이상 집계 시
  aggregated?: {
    structuralVsPersonal: {
      structural: number;  // 구조적 결함 비율
      personal: number;    // 개인차 비율
    };
    repurchasePotential: {
      withImprovement: number;  // 개선 시 재구매 상승 가능성
      withoutImprovement: number;
    };
    improvementPriority: {
      issue: string;
      frequency: number;
      severity: number;
      priority: number;  // 우선순위 점수
    }[];
  };
}

export interface MessageDecisionAnalysis {
  // 개별 응답 단위
  individual?: {
    claimHitMiss: {
      claim: string;
      hit: boolean;  // 마케팅 포인트 매칭 여부
    }[];
    customerLanguageRaw: string[];  // 고객 언어 raw quote
    exaggerationFlag: boolean;      // 과장/오해 유발 표현 flag
  };
  
  // 30개 이상 집계 시
  aggregated?: {
    messageAlignmentRate: {
      claim: string;
      matchRate: number;  // 체감 일치율
    }[];
    positiveReactionExpressions: {
      expression: string;
      frequency: number;
    }[];
    discardCopyList: string[];  // 버려야 할 카피 리스트
  };
}

export interface PortfolioDecisionAnalysis {
  // 개별 응답 단위
  individual?: {
    competitorEntities: string[];  // 경쟁/대체 제품 엔티티 추출
    switchingContext: {
      wouldSwitch: boolean;
      toWhat?: string;
    };
    personalPosition: 'primary' | 'secondary' | 'alternative';
  };
  
  // 30개 이상 집계 시
  aggregated?: {
    positionMap: {
      primary: number;
      secondary: number;
      alternative: number;
    };
    lineupOverlap: {
      product: string;
      overlapRate: number;
    }[];
    switchingResistanceFactors: {
      factor: string;
      frequency: number;
    }[];
  };
}

