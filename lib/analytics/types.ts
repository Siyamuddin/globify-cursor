/**
 * 분석 결과 타입 정의
 * insights 페이지에서 사용하는 데이터 구조와 일치
 */

export type SurveyPurpose = 'product_decision' | 'message_decision' | 'portfolio_decision';

// 음성 분석 결과
export interface VoiceInsights {
  speechRate: {
    avg: number; // 평균 말하는 속도 (WPM)
    distribution: {
      fast: number; // > 180 WPM
      normal: number; // 120-180 WPM
      slow: number; // < 120 WPM
    };
  };
  hesitation: {
    avg: number; // 평균 hesitation score (0-1)
    highHesitationRate: number; // hesitation > 0.15 비율
  };
  emotion: {
    positive: number;
    neutral: number;
    negative: number;
    textVoiceMismatch: number; // 텍스트와 음성 감정 불일치 비율
  };
  authenticity: {
    high: number; // 진정성 높은 응답 비율 (> 0.7)
    medium: number; // 0.4-0.7
    low: number; // < 0.4
  };
  emphasis: {
    avgScore: number; // 평균 강조 점수
    highEmphasisRate: number; // 강조 높은 응답 비율
  };
}

// Product Decision 분석 결과
export interface ProductDecisionInsights {
  purpose: 'product_decision';
  repurchaseIntent: number; // 0-10
  repurchaseDistribution: {
    '0-3': number;
    '4-6': number;
    '7-8': number;
    '9-10': number;
  };
  complaintTypes: Array<{
    type: string;
    count: number;
    severity: 'high' | 'medium' | 'low';
    percentage: number;
    examples: string[];
  }>;
  improvementPriority: Array<{
    issue: string;
    frequency: number;
    severity: number;
    priority: number;
    impact?: string;
    effort?: string;
  }>;
  structuralVsPersonal: {
    structural: number; // Product Issue: A problem caused by the product and shared by many users
    personal: number;   // User Difference: A variation caused by individual user characteristics
  };
  repurchasePotential: {
    withImprovement: number;
    withoutImprovement: number;
    improvementImpact: number;
  };
  usageContext: {
    when: Record<string, number>;
    why: Record<string, number>;
    situation: Record<string, number>;
  };
  efficacyPerception: {
    hasEffect: number;
    intensity: Record<string, number>;
    specificBenefits: Array<{
      benefit: string;
      frequency: number;
      percentage: number;
    }>;
  };
  emotionalIntensity: {
    low: number;
    medium: number;
    high: number;
  };
  improvementRequestClusters: Array<{
    cluster: string;
    count: number;
    percentage: number;
    examples: string[];
  }>;
  riskFactors: {
    discontinueRisk: number;
    riskReasons: Array<{
      reason: string;
      count: number;
      severity: 'high' | 'medium' | 'low';
    }>;
  };
}

// Message Decision 분석 결과
export interface MessageDecisionInsights {
  purpose: 'message_decision';
  voiceInsights?: VoiceInsights; // 음성 분석 결과
  messageAlignment: Array<{
    claim: string;
    matchRate: number;
    hitCount: number;
    missCount: number;
    spontaneous: number;
    prompted: number;
    customerQuotes: string[];
    alignment: 'match' | 'mismatch' | 'partial';
  }>;
  customerLanguage: Array<{
    expression: string;
    frequency: number;
    sentiment: 'positive' | 'neutral' | 'negative';
    context?: string;
  }>;
  discardCopyList: Array<{
    claim: string;
    risk: 'critical' | 'high' | 'medium';
    reason: string;
    matchRate: number;
  }>;
  keepCopyList: Array<{
    claim: string;
    strength: 'strong' | 'moderate';
    reason: string;
    matchRate: number;
  }>;
  expectationGap: Array<{
    area: string;
    frequency: number;
    description: string;
    recommendation?: string;
  }>;
  preExpectation: {
    whyInterested: Array<{
      reason: string;
      frequency: number;
      percentage: number;
    }>;
    whatExpected: Array<{
      expectation: string;
      frequency: number;
      percentage: number;
    }>;
  };
  actualImpression: {
    memorableAspects: Array<{
      aspect: string;
      frequency: number;
      percentage: number;
    }>;
    standoutFeatures: Array<{
      feature: string;
      frequency: number;
      percentage: number;
    }>;
  };
  positiveReactionExpressions: Array<{
    expression: string;
    frequency: number;
    useInCopy: boolean;
  }>;
  // 인식된 핵심 가치 -> 실제 구매 트리거
  recognizedCoreValue: Array<{
    value: string;
    frequency: number;
    percentage: number;
    purchaseTriggerStrength: 'high' | 'medium' | 'low'; // 구매 트리거로서의 강도
  }>;
  purchaseTriggers: Array<{
    trigger: string;
    frequency: number;
    percentage: number;
    coreValue?: string; // 연결된 핵심 가치
  }>;
  // 메시지 오해, 과장 지점 탐색 -> 메시지 리스크 포인트
  messageRiskPoints: Array<{
    claim: string;
    riskType: 'misunderstanding' | 'exaggeration' | 'mismatch';
    frequency: number;
    severity: 'critical' | 'high' | 'medium';
    description: string;
    customerQuotes: string[];
    recommendation?: string;
  }>;
  // 소비자 광고 카피 인식 인사이트 -> 실사용 언어 (customerLanguage와 연결)
  advertisingCopyRecognition: Array<{
    recognizedCopy: string; // 인식된 광고 카피
    frequency: number;
    customerLanguageEquivalent: string[]; // 고객이 실제로 사용한 언어
    alignment: 'match' | 'partial' | 'mismatch';
  }>;
}

// Portfolio Decision 분석 결과
export interface PortfolioDecisionInsights {
  purpose: 'portfolio_decision';
  voiceInsights?: VoiceInsights; // 음성 분석 결과
  repurchaseIntent: number; // 0-10
  positionMap: {
    primary: number;
    secondary: number;
    alternative: number;
  };
  comparisonProducts: Array<{
    product: string;
    productName?: string; // 호환성을 위해 추가
    type: 'same_brand' | 'competitor' | 'alternative';
    frequency: number;
    percentage: number;
    relationship?: string;
    context?: string; // 호환성을 위해 추가
  }>;
  lineupOverlap: Array<{
    product: string;
    overlapRate: number;
    risk: 'high' | 'medium' | 'low';
    context: string;
    recommendation?: string;
  }>;
  switchingContext: {
    wouldSwitch: number;
    wouldNotSwitch: number;
    toWhat?: Array<{
      product: string;
      type: 'competitor' | 'same_brand' | 'alternative';
      reason: string;
      frequency: number;
    }>;
    notSwitchReasons?: Array<{
      reason: string;
      frequency: number;
      percentage: number;
    }>;
  };
  switchingResistanceFactors: Array<{
    factor: string;
    frequency: number;
    percentage: number;
    strength: 'high' | 'medium' | 'low';
  }>;
  positionDetails: Record<string, {
    frequency: number;
    description: string;
    characteristics: string[];
  }>;
  uniqueValue: Array<{
    value: string;
    frequency: number;
    uniqueness: 'high' | 'medium' | 'low';
  }>;
  rolePerception: Record<string, number>;
  usageContext: {
    when: Record<string, number>;
    frequency: Record<string, number>;
  };
}

export type SurveyInsights = ProductDecisionInsights | MessageDecisionInsights | PortfolioDecisionInsights;

