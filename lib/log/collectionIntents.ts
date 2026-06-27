/**
 * 설문 질문의 수집 의도(Collection Intent) 정의
 * 각 질문은 명확한 collection_intent를 가져야 하며, 분석 시 이 의도에 따라 데이터를 분류합니다.
 */

/**
 * Product Decision (제품 의사결정) 필수 수집 의도
 */
export const PRODUCT_DECISION_INTENTS = {
  // 절대 필수 요소
  repurchase_intent: {
    description: '재구매 의향',
    purpose: '제품의 지속 가능성과 고객 만족도를 측정하는 핵심 지표',
    extractionFactors: [
      '재구매 의향 점수 (0-10)',
      '재구매 의향 표현 ("would buy again", "definitely", "probably", "maybe", "probably not")',
    ],
    voiceAnalysis: '망설임 빈도가 높으면 불확실성 신호, 말하는 속도가 느리면 신중한 판단 가능',
    questionType: 'numeric', // 0-10 스케일
  },
  complaint_elements: {
    description: '불만 유형',
    purpose: '제품 개선의 우선순위를 결정하는 핵심 데이터',
    extractionFactors: [
      '불만 유형 분류: texture, irritation, absorption, scent, packaging, efficacy, price',
      '불만 키워드: "too thick", "irritates", "doesn\'t absorb", "smells bad", "expensive"',
    ],
    voiceAnalysis: '불만 언급 시 음성 톤 변화, 망설임 증가, 말하는 속도 변화로 진정성 판단',
    questionType: 'voice',
  },
  improvement_request: {
    description: '개선 요청',
    purpose: '제품 개발 방향을 결정하는 핵심 인사이트',
    extractionFactors: [
      '개선 요청 내용: "wish", "better", "improve", "lighter", "less greasy"',
      '개선 우선순위 (빈도 × 심각도)',
    ],
    voiceAnalysis: '개선 요청 시 음성 강도 증가, 말하는 속도 증가로 요청의 강도 측정',
    questionType: 'voice',
  },
  perceived_efficacy: {
    description: '체감 효능',
    purpose: '제품의 가치를 측정하는 핵심 지표',
    extractionFactors: [
      '긍정적 효과 키워드: "work", "effective", "benefit", "moisturizing", "smooth"',
      '효과 체감 비율',
    ],
    voiceAnalysis: '긍정 언급 시 음성 톤 상승, 말하는 속도 증가, 감정 분석으로 진정성 측정',
    questionType: 'voice',
  },
  // 강력 권장 요소
  usage_context: {
    description: '사용 맥락',
    purpose: '제품 포지셔닝과 마케팅 메시지 개발에 필수',
    extractionFactors: [
      '사용 시점: "morning", "night", "daily"',
      '사용 이유: "dry skin", "preventive", "maintenance"',
      '사용 상황: "daily routine", "special occasions"',
    ],
    voiceAnalysis: '맥락 언급 시 답변 길이, 망설임 패턴으로 사용 패턴의 확신도 측정',
    questionType: 'voice',
  },
  emotional_intensity: {
    description: '감정 강도',
    purpose: '고객의 제품에 대한 감정적 연결을 측정',
    extractionFactors: [
      '감정 표현 강도: "love", "hate", "like", "dislike"',
      '감정 강도 분포: low, medium, high',
    ],
    voiceAnalysis: '음성 톤(pitch), 음성 강도(energy), 말하는 속도로 감정 강도 정량화',
    questionType: 'voice',
  },
  discontinuation_risk: {
    description: '단종 위험 신호',
    purpose: '제품의 생존 가능성을 조기 경고',
    extractionFactors: [
      '위험 키워드: "stop", "discontinue", "switch", "not working", "found better"',
      '재구매 의향과의 상관관계',
    ],
    voiceAnalysis: '위험 신호 언급 시 침묵 구간 증가, 망설임 증가, 음성 톤 하락으로 위험도 측정',
    questionType: 'voice',
  },
  first_impression: {
    description: '첫인상',
    purpose: '초기 경험과 기대-실제 차이 파악',
    extractionFactors: [
      '초기 반응 키워드',
      '기대 vs 실제 비교',
    ],
    voiceAnalysis: '초기 반응의 진정성과 강도 측정',
    questionType: 'voice',
  },
} as const;

/**
 * Message Decision (메시지 의사결정) 필수 수집 의도
 */
export const MESSAGE_DECISION_INTENTS = {
  // 절대 필수 요소
  message_alignment: {
    description: '마케팅 메시지 일치율',
    purpose: '마케팅 메시지의 효과성을 측정하는 핵심 지표',
    extractionFactors: [
      '마케팅 메시지 키워드 언급 여부: "moisturizes", "smooth", "effective"',
      '일치율 계산 (언급된 키워드 / 전체 키워드)',
      '카피 분류: discardCopyList, keepCopyList',
    ],
    voiceAnalysis: '키워드 언급 시 망설임 여부로 자발성 판단, 말하는 속도로 확신도 측정',
    questionType: 'voice',
  },
  customer_language: {
    description: '고객 언어',
    purpose: '실제 고객이 사용하는 표현을 파악하여 마케팅 메시지 개선',
    extractionFactors: [
      '고객 고유 표현: "love the texture", "feels great", "really works"',
      '자연스러운 언어 패턴',
    ],
    voiceAnalysis: '표현 사용 시 음성 톤 변화, 말하는 속도로 표현의 진정성과 강도 측정',
    questionType: 'voice',
  },
  expectation_gap: {
    description: '기대-실제 차이',
    purpose: '마케팅 메시지와 실제 경험의 차이를 파악',
    extractionFactors: [
      '기대 관련 키워드: "expected", "thought", "actually", "disappointed"',
      '기대 갭 크기 측정',
    ],
    voiceAnalysis: '기대-실제 차이 언급 시 음성 톤 변화, 망설임 증가, 침묵 구간으로 갭의 크기 측정',
    questionType: 'voice',
  },
  // 강력 권장 요소
  pre_use_expectation: {
    description: '사용 전 기대',
    purpose: '마케팅 메시지가 형성한 기대를 파악',
    extractionFactors: [
      '기대 키워드: "expect", "hope", "think", "recommend"',
      '기대 내용: "why interested", "what expected"',
    ],
    voiceAnalysis: '기대 언급 시 말하는 속도, 음성 강도로 기대의 강도 측정',
    questionType: 'voice',
  },
  actual_impression: {
    description: '실제 인상',
    purpose: '실제 경험이 남긴 인상을 파악하여 메시지 개선',
    extractionFactors: [
      '인상 키워드: "remember", "impressed", "standout"',
      '기억에 남는 측면: memorableAspects, standoutFeatures',
    ],
    voiceAnalysis: '인상 언급 시 음성 톤 상승, 말하는 속도 증가, 감정 분석으로 인상의 강도 측정',
    questionType: 'voice',
  },
  positive_reactions: {
    description: '긍정적 반응 표현',
    purpose: '고객의 긍정적 반응을 파악하여 메시지에 활용',
    extractionFactors: [
      '긍정 표현: "love", "great", "amazing", "wonderful"',
      '반응의 진정성',
    ],
    voiceAnalysis: '긍정 표현 시 음성 톤 상승, 음성 강도 증가, 말하는 속도로 반응의 진정성 측정',
    questionType: 'voice',
  },
  marketing_mentions: {
    description: '마케팅 메시지 언급',
    purpose: '고객이 기억하는 마케팅 메시지 파악',
    extractionFactors: [
      '언급된 마케팅 메시지',
      '언급 시점 (사용 전/후)',
    ],
    voiceAnalysis: '마케팅 메시지 언급 시 자발성과 확신도 측정',
    questionType: 'voice',
  },
} as const;

/**
 * Portfolio Decision (포트폴리오 의사결정) 필수 수집 의도
 */
export const PORTFOLIO_DECISION_INTENTS = {
  // 절대 필수 요소
  portfolio_position: {
    description: '제품 포지션',
    purpose: '제품의 포트폴리오 내 위치를 파악하는 핵심 지표',
    extractionFactors: [
      '포지션 분류: primary, secondary, alternative',
      '포지션 키워드: "main", "primary", "secondary", "alternative", "backup"',
      '포지션 맵: Primary/Secondary/Alternative 비율',
    ],
    voiceAnalysis: '포지션 언급 시 망설임 여부, 말하는 속도로 포지션의 명확성 측정',
    questionType: 'voice',
  },
  switching_intent: {
    description: '스위칭 의향',
    purpose: '제품의 포트폴리오 내 안정성을 측정',
    extractionFactors: [
      '전환 키워드: "switch", "change", "try different"',
      '재구매 의향과의 상관관계 (repurchase_intent < 4)',
      '스위칭 맥락: wouldSwitch, wouldNotSwitch',
    ],
    voiceAnalysis: '스위칭 언급 시 망설임, 음성 톤 변화, 말하는 속도로 의향의 강도와 확신도 측정',
    questionType: 'voice',
  },
  switching_resistance: {
    description: '스위칭 저항 요인',
    purpose: '제품의 포트폴리오 내 안정성을 측정',
    extractionFactors: [
      '저항 키워드: "satisfied", "happy", "habit", "routine", "works well"',
      '저항 요인 목록',
    ],
    voiceAnalysis: '저항 요인 언급 시 음성 강도, 말하는 속도로 저항의 강도 측정',
    questionType: 'voice',
  },
  // 강력 권장 요소
  comparison_products: {
    description: '비교 제품',
    purpose: '경쟁 제품과의 차별점 파악',
    extractionFactors: [
      '비교 제품명: "compared to", "instead of", "similar to" 뒤의 제품명',
      '비교 맥락',
    ],
    voiceAnalysis: '비교 언급 시 망설임 증가, 침묵 구간으로 비교의 신중함 측정',
    questionType: 'voice',
  },
  unique_value: {
    description: '고유 가치',
    purpose: '제품의 차별화 포인트 파악',
    extractionFactors: [
      '고유성 키워드: "unique", "special", "different", "exclusive"',
      '고유 가치 표현 목록',
    ],
    voiceAnalysis: '고유 가치 언급 시 음성 톤 상승, 말하는 속도로 가치 인식의 강도 측정',
    questionType: 'voice',
  },
  role_perception: {
    description: '역할 인식',
    purpose: '제품의 포트폴리오 내 역할 파악',
    extractionFactors: [
      '역할 표현: "main product", "backup", "alternative"',
      '역할 인식: Primary/Secondary/Alternative',
    ],
    voiceAnalysis: '역할 언급 시 망설임, 말하는 속도로 역할 인식의 명확성 측정',
    questionType: 'voice',
  },
  usage_context: {
    description: '사용 맥락',
    purpose: '포트폴리오 내 제품의 사용 패턴 파악',
    extractionFactors: [
      '사용 시점: "morning", "night", "daily", "weekly", "occasionally"',
      '사용 빈도: when, frequency',
    ],
    voiceAnalysis: '맥락 언급 시 답변 길이, 망설임 패턴으로 사용 패턴의 확신도 측정',
    questionType: 'voice',
  },
  repurchase_intent: {
    description: '재구매 의향',
    purpose: 'Product Decision과 동일하게 포트폴리오 의사결정에도 중요',
    extractionFactors: [
      '재구매 의향 점수 (0-10)',
      '재구매 의향 표현',
    ],
    voiceAnalysis: '망설임 빈도가 높으면 불확실성 신호, 말하는 속도가 느리면 신중한 판단 가능',
    questionType: 'numeric', // 0-10 스케일
  },
  first_impression: {
    description: '첫인상',
    purpose: '초기 경험과 포트폴리오 내 첫 인식 파악',
    extractionFactors: [
      '초기 반응 키워드',
      '포트폴리오 내 첫 인식',
    ],
    voiceAnalysis: '초기 반응의 진정성과 강도 측정',
    questionType: 'voice',
  },
} as const;

/**
 * 개인 정보 수집 의도
 */
export const PERSONAL_INFO_INTENTS = {
  personal_info_skin_type: {
    description: '피부 타입',
    purpose: '고객 세그먼트 분석 및 제품 추천',
    extractionFactors: [
      '피부 타입: "dry", "oily", "combination", "sensitive", "normal"',
    ],
    voiceAnalysis: 'N/A',
    questionType: 'voice',
  },
  personal_info_skin_concerns: {
    description: '피부 고민',
    purpose: '고객 니즈 파악 및 제품 매칭',
    extractionFactors: [
      '피부 고민: "anti-aging", "hydration", "acne", "brightening" 등',
    ],
    voiceAnalysis: 'N/A',
    questionType: 'voice',
  },
  personal_info_age: {
    description: '나이',
    purpose: '연령대별 분석 및 세그먼트 분석',
    extractionFactors: [
      '나이 범위: "20s", "30s", "40s", "50s", "60s"',
    ],
    voiceAnalysis: 'N/A',
    questionType: 'voice',
  },
  personal_info_gender: {
    description: '성별',
    purpose: '성별별 분석 및 세그먼트 분석',
    extractionFactors: [
      '성별: "female", "male", "non-binary", "prefer not to say"',
    ],
    voiceAnalysis: 'N/A',
    questionType: 'voice',
  },
  personal_info_location: {
    description: '지역',
    purpose: '지역별 환경 차이 고려 (기후, 습도 등)',
    extractionFactors: [
      '주/지역: "California", "New York", "Texas" 등',
    ],
    voiceAnalysis: 'N/A',
    questionType: 'voice',
  },
} as const;

/**
 * 모든 수집 의도 타입
 */
export type CollectionIntent =
  | keyof typeof PRODUCT_DECISION_INTENTS
  | keyof typeof MESSAGE_DECISION_INTENTS
  | keyof typeof PORTFOLIO_DECISION_INTENTS
  | keyof typeof PERSONAL_INFO_INTENTS;

/**
 * 목적별 필수 수집 의도 목록
 */
export const REQUIRED_INTENTS_BY_PURPOSE = {
  product_decision: [
    'repurchase_intent',
    'complaint_elements',
    'improvement_request',
    'perceived_efficacy',
    'usage_context',
    'emotional_intensity',
    'discontinuation_risk',
  ] as const,
  message_decision: [
    'message_alignment',
    'customer_language',
    'expectation_gap',
    'pre_use_expectation',
    'actual_impression',
    'positive_reactions',
    'marketing_mentions',
  ] as const,
  portfolio_decision: [
    'portfolio_position',
    'switching_intent',
    'switching_resistance',
    'comparison_products',
    'unique_value',
    'role_perception',
    'usage_context',
  ] as const,
} as const;

/**
 * 수집 의도 정보 가져오기
 */
export function getIntentInfo(intent: CollectionIntent) {
  if (intent in PRODUCT_DECISION_INTENTS) {
    return PRODUCT_DECISION_INTENTS[intent as keyof typeof PRODUCT_DECISION_INTENTS];
  }
  if (intent in MESSAGE_DECISION_INTENTS) {
    return MESSAGE_DECISION_INTENTS[intent as keyof typeof MESSAGE_DECISION_INTENTS];
  }
  if (intent in PORTFOLIO_DECISION_INTENTS) {
    return PORTFOLIO_DECISION_INTENTS[intent as keyof typeof PORTFOLIO_DECISION_INTENTS];
  }
  if (intent in PERSONAL_INFO_INTENTS) {
    return PERSONAL_INFO_INTENTS[intent as keyof typeof PERSONAL_INFO_INTENTS];
  }
  return null;
}

/**
 * 목적별 필수 의도 목록 가져오기
 */
export function getRequiredIntents(purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'): readonly string[] {
  return REQUIRED_INTENTS_BY_PURPOSE[purpose];
}

