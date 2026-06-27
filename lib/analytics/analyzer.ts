/**
 * 설문 응답 데이터를 분석하여 통계 수치를 도출하는 로직
 */

import { SurveyInsights, ProductDecisionInsights, MessageDecisionInsights, PortfolioDecisionInsights, SurveyPurpose, VoiceInsights } from './types';
import { analyzeVoiceFromText } from '@/lib/audio/voiceAnalyzer';
import { analyzeWithGPT, analyzeBatchWithGPT } from './gptAnalyzer';

interface ResponseData {
  id: string;
  transcript: string;
  extracted_slots: any;
  sentiment: string | null;
  intent_score: number | null;
  themes: string[] | null;
  response_turns: Array<{
    turn_number: number;
    answer_text: string;
    question_intent: string | null; // null인 경우 꼬리질문(follow-up question)을 의미
    metadata: any;
  }>;
}

/**
 * 설문 응답 데이터를 분석하여 insights 생성
 */
export async function analyzeSurveyResponses(
  responses: ResponseData[],
  purpose: SurveyPurpose
): Promise<SurveyInsights> {
  const totalResponses = responses.length;

  if (totalResponses === 0) {
    // 빈 데이터에 대한 기본값 반환
    return getEmptyInsights(purpose);
  }

  switch (purpose) {
    case 'product_decision':
      return analyzeProductDecision(responses, totalResponses);
    case 'message_decision':
      return analyzeMessageDecision(responses, totalResponses);
    case 'portfolio_decision':
      return analyzePortfolioDecision(responses, totalResponses);
    default:
      throw new Error(`Unknown purpose: ${purpose}`);
  }
}

/**
 * 공통: 재구매 의향 계산
 */
function calculateRepurchaseIntent(responses: ResponseData[]): { score: number; distribution: { '0-3': number; '4-6': number; '7-8': number; '9-10': number } } {
  const repurchaseScores = responses
    .map(r => {
      const score = r.extracted_slots?.repurchase_intent || r.intent_score;
      if (score === null || score === undefined) return null;
      return typeof score === 'number' ? score : parseFloat(String(score));
    })
    .filter((score): score is number => score !== null && !isNaN(score) && score >= 0 && score <= 10);

  const avgScore = repurchaseScores.length > 0
    ? Math.round((repurchaseScores.reduce((a, b) => a + b, 0) / repurchaseScores.length) * 10) / 10
    : 0;

  const distribution = {
    '0-3': repurchaseScores.filter(s => s >= 0 && s <= 3).length,
    '4-6': repurchaseScores.filter(s => s >= 4 && s <= 6).length,
    '7-8': repurchaseScores.filter(s => s >= 7 && s <= 8).length,
    '9-10': repurchaseScores.filter(s => s >= 9 && s <= 10).length,
  };

  return { score: avgScore, distribution };
}

/**
 * Product Decision 분석
 */
async function analyzeProductDecision(responses: ResponseData[], totalResponses: number): Promise<ProductDecisionInsights> {
  // 재구매 의향 계산 (공통 함수 사용)
  const { score: avgRepurchaseIntent, distribution: repurchaseDistribution } = calculateRepurchaseIntent(responses);

  // 불만 유형 추출
  const complaintTypes = await extractComplaintTypes(responses, totalResponses);

  // GPT 분석 결과 가져오기
  const gptAnalyses = await analyzeResponsesWithGPT(responses, 'product_decision');

  // 개선 우선순위 계산
  const improvementPriority = calculateImprovementPriority(responses, totalResponses, gptAnalyses);

  // 이슈 유형 분석 (제품 문제 vs 개인 선호도)
  const structuralVsPersonal = await calculateStructuralVsPersonal(responses, totalResponses);

  // 재구매 잠재력 계산
  const repurchasePotential = await calculateRepurchasePotential(responses, totalResponses, avgRepurchaseIntent);

  // 사용 맥락 분석
  const usageContext = await extractUsageContext(responses, totalResponses);

  // 체감 효능 분석
  const efficacyPerception = await extractEfficacyPerception(responses, totalResponses, gptAnalyses);

  // 감정 강도 분석
  const emotionalIntensity = await calculateEmotionalIntensity(responses, totalResponses, gptAnalyses);

  // 개선 요청 클러스터
  const improvementRequestClusters = await extractImprovementRequestClusters(responses, totalResponses);

  // 단종 위험 분석
  const riskFactors = await calculateRiskFactors(responses, totalResponses);

  return {
    purpose: 'product_decision',
    repurchaseIntent: avgRepurchaseIntent,
    repurchaseDistribution,
    complaintTypes,
    improvementPriority,
    structuralVsPersonal,
    repurchasePotential,
    usageContext,
    efficacyPerception,
    emotionalIntensity,
    improvementRequestClusters,
    riskFactors,
  };
}

/**
 * Message Decision 분석 - 실제 구현
 */
async function analyzeMessageDecision(responses: ResponseData[], totalResponses: number): Promise<MessageDecisionInsights> {
  // GPT 분석 결과 가져오기
  const gptAnalyses = await analyzeResponsesWithGPT(responses, 'message_decision');

  // 마케팅 메시지 일치율 분석
  const messageAlignment = await analyzeMessageAlignment(responses, totalResponses, gptAnalyses);

  // 고객 언어 추출
  const customerLanguage = await extractCustomerLanguage(responses, totalResponses, gptAnalyses);

  // 버려야 할 카피 / 유지해야 할 카피
  const { discardCopyList, keepCopyList } = await categorizeCopyList(messageAlignment);

  // 기대 갭 분석
  const expectationGap = await analyzeExpectationGap(responses, totalResponses, gptAnalyses);

  // 사용 전 기대
  const preExpectation = await extractPreExpectation(responses, totalResponses, gptAnalyses);

  // 실제 인상
  const actualImpression = await extractActualImpression(responses, totalResponses, gptAnalyses);

  // 긍정적 반응 표현
  const positiveReactionExpressions = await extractPositiveReactions(responses, totalResponses, gptAnalyses);

  // 인식된 핵심 가치 -> 실제 구매 트리거
  const recognizedCoreValue = await extractRecognizedCoreValue(responses, totalResponses, gptAnalyses);
  const purchaseTriggers = await extractPurchaseTriggers(responses, totalResponses, gptAnalyses, recognizedCoreValue);

  // 메시지 오해, 과장 지점 탐색 -> 메시지 리스크 포인트
  const messageRiskPoints = await extractMessageRiskPoints(responses, totalResponses, gptAnalyses, messageAlignment);

  // 소비자 광고 카피 인식 인사이트 -> 실사용 언어
  const advertisingCopyRecognition = await extractAdvertisingCopyRecognition(responses, totalResponses, gptAnalyses, customerLanguage);

  return {
    purpose: 'message_decision',
    messageAlignment,
    customerLanguage,
    discardCopyList,
    keepCopyList,
    expectationGap,
    preExpectation,
    actualImpression,
    positiveReactionExpressions,
    recognizedCoreValue,
    purchaseTriggers,
    messageRiskPoints,
    advertisingCopyRecognition,
  };
}

/**
 * Portfolio Decision 분석
 */
async function analyzePortfolioDecision(responses: ResponseData[], totalResponses: number): Promise<PortfolioDecisionInsights> {
  // 재구매 의향 계산 (공통 함수 사용)
  const { score: repurchaseIntent } = calculateRepurchaseIntent(responses);

  // 제품 포지션 맵
  const positionMap = await calculatePositionMap(responses, totalResponses);

  // 비교 제품
  const comparisonProducts = await extractComparisonProducts(responses, totalResponses);

  // 라인업 중복도
  const lineupOverlap = await calculateLineupOverlap(responses, totalResponses);

  // 스위칭 맥락
  const switchingContext = await analyzeSwitchingContext(responses, totalResponses);

  // 스위칭 저항 요인
  const switchingResistanceFactors = await extractSwitchingResistanceFactors(responses, totalResponses);

  // 포지션 상세
  const positionDetails = await extractPositionDetails(responses, totalResponses);

  // 고유 가치
  const uniqueValue = await extractUniqueValue(responses, totalResponses);

  // 역할 인식
  const rolePerception = await extractRolePerception(responses, totalResponses);

  // 사용 맥락
  const usageContext = await extractPortfolioUsageContext(responses, totalResponses);

  return {
    purpose: 'portfolio_decision',
    repurchaseIntent,
    positionMap,
    comparisonProducts,
    lineupOverlap,
    switchingContext,
    switchingResistanceFactors,
    positionDetails,
    uniqueValue,
    rolePerception,
    usageContext,
  };
}

/**
 * 불만 유형 추출 - 실제 구현
 */
async function extractComplaintTypes(responses: ResponseData[], totalResponses: number) {
  const complaintMap = new Map<string, {
    count: number;
    severity: 'high' | 'medium' | 'low';
    examples: string[];
  }>();

  // GPT 분석 결과 사용
  const gptAnalyses = await analyzeResponsesWithGPT(responses, 'product_decision');

  responses.forEach((response) => {
    const analysis = gptAnalyses.get(response.id);
    
    if (analysis?.complaints) {
      analysis.complaints.forEach((complaint: any) => {
        const type = complaint.type || 'other';
        const existing = complaintMap.get(type) || {
          count: 0,
          severity: 'low' as const,
          examples: [],
        };

        existing.count++;
        
        // 심각도 업데이트 (가장 높은 심각도 유지)
        if (complaint.severity === 'high' || 
            (complaint.severity === 'medium' && existing.severity === 'low')) {
          existing.severity = complaint.severity;
        }

        // 예시 추가 (최대 3개)
        if (complaint.description && existing.examples.length < 3) {
          existing.examples.push(complaint.description);
        }

        complaintMap.set(type, existing);
      });
    }
  });

  // 비율 계산 및 정렬
  return Array.from(complaintMap.entries())
    .map(([type, data]) => ({
      type: formatComplaintType(type),
      count: data.count,
      severity: data.severity,
      percentage: Math.round((data.count / totalResponses) * 100 * 10) / 10,
      examples: data.examples,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10); // 상위 10개만
}

/**
 * 불만 유형 이름 포맷팅
 */
function formatComplaintType(type: string): string {
  const names: Record<string, string> = {
    texture: 'Texture Issues',
    irritation: 'Skin Irritation',
    absorption: 'Absorption Problems',
    scent: 'Scent Issues',
    packaging: 'Packaging Problems',
    efficacy: 'Effectiveness Concerns',
    price: 'Price Concerns',
    other: 'Other Issues',
  };
  return names[type] || type.charAt(0).toUpperCase() + type.slice(1);
}

/**
 * GPT 분석 결과를 사용하여 개선 우선순위 계산 - 실제 구현
 */
function calculateImprovementPriority(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
) {
  const issueMap = new Map<string, {
    frequency: number;
    severity: number;
    descriptions: string[];
  }>();

  responses.forEach((response) => {
    const gptAnalysis = gptAnalyses.get(response.id);
    
    if (gptAnalysis?.complaints) {
      gptAnalysis.complaints.forEach((complaint: any) => {
        const key = complaint.type;
        const existing = issueMap.get(key) || {
          frequency: 0,
          severity: 0,
          descriptions: [],
        };
        
        existing.frequency++;
        const severityScore = complaint.severity === 'high' ? 3 : complaint.severity === 'medium' ? 2 : 1;
        existing.severity = Math.max(existing.severity, severityScore);
        
        if (complaint.description && existing.descriptions.length < 5) {
          existing.descriptions.push(complaint.description);
        }
        
        issueMap.set(key, existing);
      });
    }
  });

  return Array.from(issueMap.entries())
    .map(([issue, data]) => ({
      issue: formatIssueName(issue),
      frequency: data.frequency,
      severity: data.severity,
      priority: Math.round(data.frequency * data.severity * 10), // 우선순위 점수
      impact: data.severity >= 3 ? 'High' : data.severity >= 2 ? 'Medium' : 'Low',
      effort: 'Medium', // 향후 개선 가능 (빈도와 심각도 기반으로 계산)
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 10); // 상위 10개만
}

/**
 * 이슈 타입을 읽기 쉬운 이름으로 변환
 */
function formatIssueName(type: string): string {
  const names: Record<string, string> = {
    texture: 'Texture issues',
    irritation: 'Skin irritation',
    absorption: 'Absorption problems',
    scent: 'Scent issues',
    packaging: 'Packaging problems',
    efficacy: 'Effectiveness concerns',
    other: 'Other issues',
  };
  return names[type] || type;
}

/**
 * Product Issue vs User Difference Analysis
 * Classifies complaints/improvement requests as either:
 * - Product Issue: A problem caused by the product and shared by many users
 * - User Difference: A variation caused by individual user characteristics
 */
async function calculateStructuralVsPersonal(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ structural: number; personal: number }> {
  if (totalResponses === 0) {
    return { structural: 0, personal: 0 };
  }

  // 각 응답에서 불만/개선 요청 추출
  const complaintsAndImprovements: string[] = [];
  
  responses.forEach(response => {
    // transcript에서 불만이나 개선 요청 관련 부분 추출
    const transcript = response.transcript || '';
    
    // extracted_slots에서 불만 정보 추출
    if (response.extracted_slots) {
      const complaints = response.extracted_slots.complaints || [];
      const improvements = response.extracted_slots.improvements || [];
      
      complaints.forEach((c: any) => {
        if (c.description || c.text) {
          complaintsAndImprovements.push(c.description || c.text);
        }
      });
      
      improvements.forEach((i: any) => {
        if (i.description || i.text) {
          complaintsAndImprovements.push(i.description || i.text);
        }
      });
    }
    
    // transcript에서 직접 추출 (간단한 키워드 기반)
    // "too", "not", "don't like", "wish", "better", "improve" 등의 키워드가 있는 문장
    const sentences = transcript.split(/[.!?]\s+/);
    sentences.forEach(sentence => {
      const lowerSentence = sentence.toLowerCase();
      if (
        (lowerSentence.includes('too ') || 
         lowerSentence.includes('not ') || 
         lowerSentence.includes("don't") ||
         lowerSentence.includes('wish') ||
         lowerSentence.includes('better') ||
         lowerSentence.includes('improve') ||
         lowerSentence.includes('change') ||
         lowerSentence.includes('problem')) &&
        complaintsAndImprovements.length < 100 // 너무 많으면 제한
      ) {
        complaintsAndImprovements.push(sentence.trim());
      }
    });
  });

  if (complaintsAndImprovements.length === 0) {
    // 불만/개선 요청이 없으면 기본값 반환
    return { structural: 50, personal: 50 };
  }

  // Gemini API를 사용하여 각 불만/개선 요청을 분류
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
  
  if (!apiKey) {
    // API 키가 없으면 기본값 반환
    return { structural: 50, personal: 50 };
  }

  try {
    // 배치로 처리 (한 번에 최대 20개)
    const batchSize = 20;
    let structuralCount = 0;
    let personalCount = 0;
    let totalClassified = 0;

    for (let i = 0; i < complaintsAndImprovements.length; i += batchSize) {
      const batch = complaintsAndImprovements.slice(i, i + batchSize);
      
      const prompt = `You are analyzing customer feedback to classify issues into two categories:

1. "product_issue": A problem caused by the product and shared by many users
   - Examples: texture too thick, scent too strong, packaging hard to open, absorption slow, product doesn't work as claimed
   - These are objective product problems that affect most users

2. "personal_preference": A variation caused by individual user characteristics
   - Examples: "I prefer lighter texture" (but product works fine), "not suitable for my skin type", "I don't like the scent" (but it's not objectively bad), personal taste differences
   - These are subjective preferences that vary by individual

For each feedback below, classify it as either "product_issue" or "personal_preference".

Return ONLY a JSON array with the classification for each feedback in order:
[
  {"feedback": "feedback text", "classification": "product_issue" or "personal_preference"},
  ...
]

Feedback list:
${batch.map((f, idx) => `${idx + 1}. ${f}`).join('\n')}`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: prompt }]
            }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!response.ok) {
        console.error('Gemini API error:', await response.text());
        continue;
      }

      const data = await response.json();
      const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!resultText) {
        continue;
      }

      try {
        const classifications = JSON.parse(resultText);
        
        if (Array.isArray(classifications)) {
          classifications.forEach((item: any) => {
            if (item.classification === 'product_issue') {
              structuralCount++;
              totalClassified++;
            } else if (item.classification === 'personal_preference') {
              personalCount++;
              totalClassified++;
            }
          });
        }
      } catch (parseError) {
      }
    }

    if (totalClassified === 0) {
      return { structural: 50, personal: 50 };
    }

    // 비율 계산
    const structuralPercent = Math.round((structuralCount / totalClassified) * 100);
    const personalPercent = 100 - structuralPercent;

    return {
      structural: structuralPercent,
      personal: personalPercent,
    };
  } catch (error) {
    // 에러 발생 시 기본값 반환
    return { structural: 50, personal: 50 };
  }
}

/**
 * GPT API로 응답 분석 (캐싱된 결과가 있으면 사용)
 */
async function analyzeResponsesWithGPT(
  responses: ResponseData[],
  purpose: SurveyPurpose
): Promise<Map<string, any>> {
  const results = new Map<string, any>();
  
  // 캐싱된 GPT 분석 결과가 있으면 사용
  // gpt_analysis는 responses 테이블에 있을 수 있지만, 현재 ResponseData 타입에는 없음
  const needsAnalysis = responses.filter(r => !(r as any).gpt_analysis);
  const cached = responses.filter(r => (r as any).gpt_analysis);
  
  cached.forEach(r => {
    if ((r as any).gpt_analysis) {
      results.set(r.id, (r as any).gpt_analysis);
    }
  });
  
  // 새로 분석이 필요한 응답들만 GPT API 호출
  if (needsAnalysis.length > 0) {
    const transcripts = needsAnalysis.map(r => r.transcript);
    const analyses = await analyzeBatchWithGPT(transcripts, purpose);
    
    needsAnalysis.forEach((response, index) => {
      results.set(response.id, analyses[index]);
    });
  }
  
  return results;
}

/**
 * 음성 특성 분석
 */
function analyzeVoiceFeatures(responses: ResponseData[], totalResponses: number): VoiceInsights {
  // 각 응답의 음성 특성 수집
  const speechRates: number[] = [];
  const hesitationScores: number[] = [];
  const emotions: Array<{ positive: number; neutral: number; negative: number }> = [];
  const authenticityScores: number[] = [];
  const emphasisScores: number[] = [];

  responses.forEach(response => {
    // response_turns의 voice_features에서 데이터 추출
    response.response_turns.forEach(turn => {
      if ((turn as any).voice_features) {
        const vf = (turn as any).voice_features;
        
        // 말하는 속도
        if (vf.speech_rate?.wpm) {
          speechRates.push(vf.speech_rate.wpm);
        }
        
        // Hesitation
        if (vf.hesitation?.score !== undefined) {
          hesitationScores.push(vf.hesitation.score);
        }
        
        // 감정
        if (vf.emotion) {
          emotions.push({
            positive: vf.emotion.positive || 0,
            neutral: vf.emotion.neutral || 0,
            negative: vf.emotion.negative || 0,
          });
        }
        
        // 진정성 점수 계산
        const authScore = calculateAuthenticityScore(vf);
        if (authScore !== null) {
          authenticityScores.push(authScore);
        }
        
        // 강조
        if (vf.emphasis?.score !== undefined) {
          emphasisScores.push(vf.emphasis.score);
        }
      }
    });
  });

  // 집계
  const avgSpeechRate = speechRates.length > 0
    ? speechRates.reduce((a, b) => a + b, 0) / speechRates.length
    : 150;

  const speechRateDistribution = {
    fast: speechRates.filter(wpm => wpm > 180).length,
    normal: speechRates.filter(wpm => wpm >= 120 && wpm <= 180).length,
    slow: speechRates.filter(wpm => wpm < 120).length,
  };

  const avgHesitation = hesitationScores.length > 0
    ? hesitationScores.reduce((a, b) => a + b, 0) / hesitationScores.length
    : 0.1;

  const highHesitationRate = hesitationScores.length > 0
    ? hesitationScores.filter(s => s > 0.15).length / hesitationScores.length
    : 0;

  // 감정 집계
  const emotionAggregate = emotions.reduce(
    (acc, e) => ({
      positive: acc.positive + e.positive,
      neutral: acc.neutral + e.neutral,
      negative: acc.negative + e.negative,
    }),
    { positive: 0, neutral: 0, negative: 0 }
  );

  const totalEmotions = emotions.length;
  const emotionDistribution = totalEmotions > 0
    ? {
        positive: emotionAggregate.positive / totalEmotions,
        neutral: emotionAggregate.neutral / totalEmotions,
        negative: emotionAggregate.negative / totalEmotions,
      }
    : { positive: 0.33, neutral: 0.34, negative: 0.33 };

  // 텍스트와 음성 감정 불일치 계산
  // 향후 각 응답의 텍스트 감정과 음성 감정을 비교하여 계산
  const textVoiceMismatch = 0.15; // 기본값

  // 진정성 분포
  const authenticityDistribution = {
    high: authenticityScores.length > 0
      ? authenticityScores.filter(s => s > 0.7).length / authenticityScores.length
      : 0,
    medium: authenticityScores.length > 0
      ? authenticityScores.filter(s => s >= 0.4 && s <= 0.7).length / authenticityScores.length
      : 0,
    low: authenticityScores.length > 0
      ? authenticityScores.filter(s => s < 0.4).length / authenticityScores.length
      : 0,
  };

  const avgEmphasis = emphasisScores.length > 0
    ? emphasisScores.reduce((a, b) => a + b, 0) / emphasisScores.length
    : 0.1;

  const highEmphasisRate = emphasisScores.length > 0
    ? emphasisScores.filter(s => s > 0.1).length / emphasisScores.length
    : 0;

  return {
    speechRate: {
      avg: avgSpeechRate,
      distribution: speechRateDistribution,
    },
    hesitation: {
      avg: avgHesitation,
      highHesitationRate,
    },
    emotion: {
      ...emotionDistribution,
      textVoiceMismatch,
    },
    authenticity: authenticityDistribution,
    emphasis: {
      avgScore: avgEmphasis,
      highEmphasisRate,
    },
  };
}

/**
 * 진정성 점수 계산
 */
function calculateAuthenticityScore(voiceFeatures: any): number | null {
  if (!voiceFeatures) return null;

  const hesitation = voiceFeatures.hesitation?.score || 0;
  const quality = voiceFeatures.quality?.clarity || 0.5;
  const emphasis = voiceFeatures.emphasis?.score || 0;

  // 진정성 = (1 - hesitation) * 0.4 + quality * 0.3 + emphasis * 0.3
  const authenticity = (1 - hesitation) * 0.4 + quality * 0.3 + emphasis * 0.3;

  return Math.max(0, Math.min(1, authenticity));
}

/**
 * 재구매 잠재력 계산
 */
async function calculateRepurchasePotential(
  responses: ResponseData[],
  totalResponses: number,
  currentRepurchaseIntent: number
): Promise<{ withImprovement: number; withoutImprovement: number; improvementImpact: number }> {
  const withoutImprovement = currentRepurchaseIntent;

  // 개선 요청이 있는 응답들의 재구매 의향 분석
  const improvementResponses = responses.filter(r => {
    const transcript = (r.transcript || '').toLowerCase();
    return transcript.includes('improve') || 
           transcript.includes('better') || 
           transcript.includes('wish') ||
           transcript.includes('change') ||
           (r.extracted_slots?.improvements && Array.isArray(r.extracted_slots.improvements) && r.extracted_slots.improvements.length > 0);
  });

  if (improvementResponses.length === 0) {
    return {
      withImprovement: withoutImprovement,
      withoutImprovement,
      improvementImpact: 0,
    };
  }

  const improvementScores = improvementResponses
    .map(r => r.extracted_slots?.repurchase_intent || r.intent_score)
    .filter((score): score is number => score !== null && !isNaN(score) && score >= 0 && score <= 10);

  const avgImprovementScore = improvementScores.length > 0
    ? improvementScores.reduce((a, b) => a + b, 0) / improvementScores.length
    : withoutImprovement;

  const potentialIncrease = Math.max(0, (10 - avgImprovementScore) * 0.3);
  const withImprovement = Math.min(10, Math.round((withoutImprovement + potentialIncrease) * 10) / 10);
  const improvementImpact = Math.round((withImprovement - withoutImprovement) * 10) / 10;

  return {
    withImprovement,
    withoutImprovement,
    improvementImpact,
  };
}

/**
 * 사용 맥락 추출
 */
async function extractUsageContext(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ when: Record<string, number>; why: Record<string, number>; situation: Record<string, number> }> {
  return extractUsageContextByKeywords(responses, totalResponses);
}

/**
 * 키워드 기반 사용 맥락 추출
 */
function extractUsageContextByKeywords(
  responses: ResponseData[],
  totalResponses: number
): { when: Record<string, number>; why: Record<string, number>; situation: Record<string, number> } {
  const whenMap = new Map<string, number>();
  const whyMap = new Map<string, number>();
  const situationMap = new Map<string, number>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    // WHEN
    if (transcript.includes('morning') || transcript.includes('am')) {
      whenMap.set('Morning routine', (whenMap.get('Morning routine') || 0) + 1);
    }
    if (transcript.includes('night') || transcript.includes('evening') || transcript.includes('pm')) {
      whenMap.set('Night routine', (whenMap.get('Night routine') || 0) + 1);
    }
    if (transcript.includes('after shower') || transcript.includes('shower')) {
      whenMap.set('After shower', (whenMap.get('After shower') || 0) + 1);
    }
    if (transcript.includes('daily') || transcript.includes('every day')) {
      whenMap.set('Daily', (whenMap.get('Daily') || 0) + 1);
    }

    // WHY
    if (transcript.includes('dry skin') || transcript.includes('dryness')) {
      whyMap.set('Dry skin', (whyMap.get('Dry skin') || 0) + 1);
    }
    if (transcript.includes('prevent') || transcript.includes('prevention')) {
      whyMap.set('Preventive care', (whyMap.get('Preventive care') || 0) + 1);
    }
    if (transcript.includes('recommend') || transcript.includes('dermatologist')) {
      whyMap.set('Recommended', (whyMap.get('Recommended') || 0) + 1);
    }

    // SITUATION
    if (transcript.includes('daily') || transcript.includes('routine')) {
      situationMap.set('Daily maintenance', (situationMap.get('Daily maintenance') || 0) + 1);
    }
    if (transcript.includes('seasonal') || transcript.includes('winter') || transcript.includes('summer')) {
      situationMap.set('Seasonal', (situationMap.get('Seasonal') || 0) + 1);
    }
  });

  const when: Record<string, number> = {};
  const why: Record<string, number> = {};
  const situation: Record<string, number> = {};

  whenMap.forEach((count, key) => {
    when[key] = Math.round((count / totalResponses) * 100);
  });

  whyMap.forEach((count, key) => {
    why[key] = Math.round((count / totalResponses) * 100);
  });

  situationMap.forEach((count, key) => {
    situation[key] = Math.round((count / totalResponses) * 100);
  });

  return { when, why, situation };
}

/**
 * 체감 효능 분석
 */
async function extractEfficacyPerception(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<{ hasEffect: number; intensity: Record<string, number>; specificBenefits: Array<{ benefit: string; frequency: number; percentage: number }> }> {
  let hasEffectCount = 0;
  const intensityMap = new Map<string, number>();
  const benefitMap = new Map<string, number>();

  responses.forEach((response) => {
    const analysis = gptAnalyses.get(response.id);
    
    const transcript = (response.transcript || '').toLowerCase();
    if (transcript.includes('work') || 
        transcript.includes('effective') || 
        transcript.includes('benefit') ||
        transcript.includes('help') ||
        (analysis?.positives && analysis.positives.length > 0)) {
      hasEffectCount++;
    }

    if (analysis?.positives) {
      analysis.positives.forEach((positive: any) => {
        const intensity = positive.intensity || 'medium';
        intensityMap.set(intensity, (intensityMap.get(intensity) || 0) + 1);
        
        const aspect = positive.aspect || 'other';
        benefitMap.set(aspect, (benefitMap.get(aspect) || 0) + 1);
      });
    }
  });

  const hasEffect = Math.round((hasEffectCount / totalResponses) * 100);

  const intensity: Record<string, number> = {};
  intensityMap.forEach((count, key) => {
    intensity[key] = Math.round((count / totalResponses) * 100);
  });

  const specificBenefits = Array.from(benefitMap.entries())
    .map(([benefit, frequency]) => ({
      benefit: formatBenefitName(benefit),
      frequency,
      percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);

  return {
    hasEffect,
    intensity,
    specificBenefits,
  };
}

/**
 * 효과 이름 포맷팅
 */
function formatBenefitName(benefit: string): string {
  const names: Record<string, string> = {
    moisturizing: 'Moisturizing',
    texture: 'Smooth Texture',
    absorption: 'Quick Absorption',
    scent: 'Pleasant Scent',
    packaging: 'Good Packaging',
    efficacy: 'Effectiveness',
    other: 'Other Benefits',
  };
  return names[benefit] || benefit.charAt(0).toUpperCase() + benefit.slice(1);
}

/**
 * 감정 강도 분석
 */
async function calculateEmotionalIntensity(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<{ low: number; medium: number; high: number }> {
  const intensityCounts = { low: 0, medium: 0, high: 0 };

  responses.forEach((response) => {
    const analysis = gptAnalyses.get(response.id);
    const intensity = (analysis?.emotionalIntensity || 'medium') as 'low' | 'medium' | 'high';
    intensityCounts[intensity]++;
  });

  return {
    low: Math.round((intensityCounts.low / totalResponses) * 100),
    medium: Math.round((intensityCounts.medium / totalResponses) * 100),
    high: Math.round((intensityCounts.high / totalResponses) * 100),
  };
}

/**
 * 개선 요청 클러스터 추출
 */
async function extractImprovementRequestClusters(
  responses: ResponseData[],
  totalResponses: number
): Promise<Array<{ cluster: string; count: number; percentage: number; examples: string[] }>> {
  const improvementRequests: string[] = [];

  responses.forEach(response => {
    const transcript = response.transcript || '';
    
    if (response.extracted_slots?.improvements) {
      const improvements = response.extracted_slots.improvements;
      if (Array.isArray(improvements)) {
        improvements.forEach((imp: any) => {
          if (imp.description || imp.text) {
            improvementRequests.push(imp.description || imp.text);
          }
        });
      }
    }

    const sentences = transcript.split(/[.!?]\s+/);
    sentences.forEach(sentence => {
      const lowerSentence = sentence.toLowerCase();
      if ((lowerSentence.includes('wish') || 
           lowerSentence.includes('better') || 
           lowerSentence.includes('improve') ||
           lowerSentence.includes('change') ||
           lowerSentence.includes('prefer')) &&
          improvementRequests.length < 50) {
        improvementRequests.push(sentence.trim());
      }
    });
  });

  if (improvementRequests.length === 0) {
    return [];
  }

  return clusterImprovementsByKeywords(improvementRequests, totalResponses);
}

/**
 * 키워드 기반 개선 요청 클러스터링
 */
function clusterImprovementsByKeywords(
  requests: string[],
  totalResponses: number
): Array<{ cluster: string; count: number; percentage: number; examples: string[] }> {
  const clusters = new Map<string, string[]>();

  requests.forEach(request => {
    const lowerRequest = request.toLowerCase();
    
    if (lowerRequest.includes('texture') || lowerRequest.includes('thick') || lowerRequest.includes('thin')) {
      const cluster = clusters.get('Texture improvements') || [];
      cluster.push(request);
      clusters.set('Texture improvements', cluster);
    } else if (lowerRequest.includes('packaging') || lowerRequest.includes('bottle') || lowerRequest.includes('pump')) {
      const cluster = clusters.get('Packaging issues') || [];
      cluster.push(request);
      clusters.set('Packaging issues', cluster);
    } else if (lowerRequest.includes('scent') || lowerRequest.includes('smell') || lowerRequest.includes('fragrance')) {
      const cluster = clusters.get('Scent improvements') || [];
      cluster.push(request);
      clusters.set('Scent improvements', cluster);
    } else {
      const cluster = clusters.get('Other improvements') || [];
      cluster.push(request);
      clusters.set('Other improvements', cluster);
    }
  });

  return Array.from(clusters.entries())
    .map(([cluster, examples]) => ({
      cluster,
      count: examples.length,
      percentage: Math.round((examples.length / totalResponses) * 100 * 10) / 10,
      examples: examples.slice(0, 3),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

/**
 * 단종 위험 분석
 */
async function calculateRiskFactors(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ discontinueRisk: number; riskReasons: Array<{ reason: string; count: number; severity: 'high' | 'medium' | 'low' }> }> {
  let discontinueCount = 0;
  const riskReasonsMap = new Map<string, { count: number; severity: 'high' | 'medium' | 'low' }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const intentScore = response.extracted_slots?.repurchase_intent || response.intent_score || 5;
    
    const hasLowIntent = intentScore < 4;
    const mentionsDiscontinue = transcript.includes('stop') || 
                                transcript.includes('discontinue') || 
                                transcript.includes('not use') ||
                                transcript.includes('switch') ||
                                transcript.includes('change product');
    const hasComplaints = transcript.includes('problem') || 
                         transcript.includes('issue') || 
                         transcript.includes('not work') ||
                         transcript.includes('disappointed');

    if (hasLowIntent || mentionsDiscontinue || hasComplaints) {
      discontinueCount++;

      if (hasLowIntent && intentScore < 2) {
        const reason = 'Very low repurchase intent';
        const existing = riskReasonsMap.get(reason) || { count: 0, severity: 'high' as const };
        existing.count++;
        riskReasonsMap.set(reason, existing);
      } else if (transcript.includes('not work') || transcript.includes('no effect')) {
        const reason = 'Not seeing expected results';
        const existing = riskReasonsMap.get(reason) || { count: 0, severity: 'medium' as const };
        existing.count++;
        if (existing.severity === 'low') existing.severity = 'medium';
        riskReasonsMap.set(reason, existing);
      } else if (transcript.includes('better alternative') || transcript.includes('found better')) {
        const reason = 'Found better alternative';
        const existing = riskReasonsMap.get(reason) || { count: 0, severity: 'low' as const };
        existing.count++;
        riskReasonsMap.set(reason, existing);
      } else if (transcript.includes('price') || transcript.includes('expensive')) {
        const reason = 'Price concerns';
        const existing = riskReasonsMap.get(reason) || { count: 0, severity: 'medium' as const };
        existing.count++;
        riskReasonsMap.set(reason, existing);
      }
    }
  });

  const discontinueRisk = Math.round((discontinueCount / totalResponses) * 100);

  const riskReasons = Array.from(riskReasonsMap.entries())
    .map(([reason, data]) => ({
      reason,
      count: data.count,
      severity: data.severity,
    }))
    .sort((a, b) => {
      const severityOrder = { high: 3, medium: 2, low: 1 };
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[b.severity] - severityOrder[a.severity];
      }
      return b.count - a.count;
    })
    .slice(0, 10);

  return {
    discontinueRisk,
    riskReasons,
  };
}

// ============================================================================
// Message Decision 분석 함수들
// ============================================================================

/**
 * 마케팅 메시지 일치율 분석
 * 실제 마케팅 메시지 목록이 필요하므로 현재는 빈 배열 반환
 * 향후 surveys 테이블의 marketing_messages 필드나 별도 마케팅 메시지 데이터와 비교 분석
 */
async function analyzeMessageAlignment(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<Array<{
  claim: string;
  matchRate: number;
  hitCount: number;
  missCount: number;
  spontaneous: number;
  prompted: number;
  customerQuotes: string[];
  alignment: 'match' | 'mismatch' | 'partial';
}>> {
  // 마케팅 메시지 데이터가 없으면 빈 배열 반환
  // 실제 구현 시: surveys 테이블의 marketing_messages 또는 campaigns의 marketing_claims와 비교
  return [];
}

/**
 * 고객 언어 추출
 */
async function extractCustomerLanguage(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<Array<{ expression: string; frequency: number; sentiment: 'positive' | 'neutral' | 'negative'; context?: string }>> {
  const expressionMap = new Map<string, { frequency: number; sentiment: 'positive' | 'neutral' | 'negative' }>();

  responses.forEach(response => {
    const transcript = response.transcript || '';
    const analysis = gptAnalyses.get(response.id);
    const sentiment = (analysis?.sentiment || response.sentiment || 'neutral') as 'positive' | 'neutral' | 'negative';
    
    // 키워드 추출 (간단한 구현)
    const keywords = analysis?.keywords || [];
    keywords.forEach((keyword: string) => {
      const existing = expressionMap.get(keyword) || { frequency: 0, sentiment: 'neutral' as const };
      existing.frequency++;
      existing.sentiment = sentiment;
      expressionMap.set(keyword, existing);
    });
  });

  return Array.from(expressionMap.entries())
    .map(([expression, data]) => ({
      expression,
      frequency: data.frequency,
      sentiment: data.sentiment,
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 20);
}

/**
 * 카피 리스트 분류
 */
async function categorizeCopyList(
  messageAlignment: Array<{ claim: string; matchRate: number; alignment: 'match' | 'mismatch' | 'partial' }>
): Promise<{ discardCopyList: Array<{ claim: string; risk: 'critical' | 'high' | 'medium'; reason: string; matchRate: number }>; keepCopyList: Array<{ claim: string; strength: 'strong' | 'moderate'; reason: string; matchRate: number }> }> {
  const discardCopyList: Array<{ claim: string; risk: 'critical' | 'high' | 'medium'; reason: string; matchRate: number }> = [];
  const keepCopyList: Array<{ claim: string; strength: 'strong' | 'moderate'; reason: string; matchRate: number }> = [];

  messageAlignment.forEach(msg => {
    if (msg.alignment === 'mismatch' && msg.matchRate < 30) {
      discardCopyList.push({
        claim: msg.claim,
        risk: msg.matchRate < 10 ? 'critical' : msg.matchRate < 20 ? 'high' : 'medium',
        reason: 'Low match rate with customer experience',
        matchRate: msg.matchRate,
      });
    } else if (msg.alignment === 'match' && msg.matchRate >= 70) {
      keepCopyList.push({
        claim: msg.claim,
        strength: msg.matchRate >= 90 ? 'strong' : 'moderate',
        reason: 'High match rate with customer experience',
        matchRate: msg.matchRate,
      });
    }
  });

  return { discardCopyList, keepCopyList };
}

/**
 * 기대 갭 분석
 * 사용 전 기대와 실제 경험을 비교하여 차이를 분석
 */
async function analyzeExpectationGap(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<Array<{ area: string; frequency: number; description: string; recommendation?: string }>> {
  const gapMap = new Map<string, { frequency: number; descriptions: string[] }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const analysis = gptAnalyses.get(response.id);
    
    // 기대와 실제의 차이를 나타내는 키워드 확인
    if (transcript.includes('expected') && transcript.includes('but') ||
        transcript.includes('thought') && transcript.includes('actually') ||
        transcript.includes('disappointed') ||
        transcript.includes('different from')) {
      
      // 간단한 키워드 기반 영역 분류
      let area = 'General';
      if (transcript.includes('effect') || transcript.includes('result')) {
        area = 'Effectiveness';
      } else if (transcript.includes('texture') || transcript.includes('feel')) {
        area = 'Texture';
      } else if (transcript.includes('scent') || transcript.includes('smell')) {
        area = 'Scent';
      }

      const existing = gapMap.get(area) || { frequency: 0, descriptions: [] };
      existing.frequency++;
      
      if (analysis?.context && existing.descriptions.length < 3) {
        existing.descriptions.push(analysis.context);
      }
      
      gapMap.set(area, existing);
    }
  });

  return Array.from(gapMap.entries())
    .map(([area, data]) => ({
      area,
      frequency: data.frequency,
      description: data.descriptions.join('; ') || 'Expectation gap identified',
      recommendation: data.frequency >= totalResponses * 0.1 ? 'Consider adjusting marketing messages' : undefined,
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

/**
 * 사용 전 기대 추출
 */
async function extractPreExpectation(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<{ whyInterested: Array<{ reason: string; frequency: number; percentage: number }>; whatExpected: Array<{ expectation: string; frequency: number; percentage: number }> }> {
  const whyMap = new Map<string, number>();
  const whatMap = new Map<string, number>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    // WHY
    if (transcript.includes('recommend') || transcript.includes('saw') || transcript.includes('heard')) {
      whyMap.set('Recommended/Saw online', (whyMap.get('Recommended/Saw online') || 0) + 1);
    }
    if (transcript.includes('ingredient') || transcript.includes('benefit')) {
      whyMap.set('Specific ingredient/benefit', (whyMap.get('Specific ingredient/benefit') || 0) + 1);
    }

    // WHAT
    if (transcript.includes('expect') || transcript.includes('hope') || transcript.includes('think')) {
      // 간단한 키워드 기반 추출
      whatMap.set('General expectation', (whatMap.get('General expectation') || 0) + 1);
    }
  });

  return {
    whyInterested: Array.from(whyMap.entries())
      .map(([reason, frequency]) => ({
        reason,
        frequency,
        percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10),
    whatExpected: Array.from(whatMap.entries())
      .map(([expectation, frequency]) => ({
        expectation,
        frequency,
        percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10),
  };
}

/**
 * 실제 인상 추출
 */
async function extractActualImpression(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<{ memorableAspects: Array<{ aspect: string; frequency: number; percentage: number }>; standoutFeatures: Array<{ feature: string; frequency: number; percentage: number }> }> {
  const memorableMap = new Map<string, number>();
  const standoutMap = new Map<string, number>();

  responses.forEach(response => {
    const analysis = gptAnalyses.get(response.id);
    
    if (analysis?.positives) {
      analysis.positives.forEach((positive: any) => {
        const aspect = positive.aspect || 'other';
        memorableMap.set(aspect, (memorableMap.get(aspect) || 0) + 1);
        if (positive.intensity === 'high') {
          standoutMap.set(aspect, (standoutMap.get(aspect) || 0) + 1);
        }
      });
    }
  });

  return {
    memorableAspects: Array.from(memorableMap.entries())
      .map(([aspect, frequency]) => ({
        aspect: formatBenefitName(aspect),
        frequency,
        percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10),
    standoutFeatures: Array.from(standoutMap.entries())
      .map(([feature, frequency]) => ({
        feature: formatBenefitName(feature),
        frequency,
        percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10),
  };
}

/**
 * 긍정적 반응 표현 추출
 */
async function extractPositiveReactions(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<Array<{ expression: string; frequency: number; useInCopy: boolean }>> {
  const expressionMap = new Map<string, number>();

  responses.forEach(response => {
    const analysis = gptAnalyses.get(response.id);
    const transcript = (response.transcript || '').toLowerCase();
    
    if (analysis?.sentiment === 'positive' || response.sentiment === 'positive') {
      // 긍정적 표현 추출 (간단한 키워드 기반)
      const positiveWords = ['love', 'great', 'amazing', 'wonderful', 'perfect', 'excellent'];
      positiveWords.forEach(word => {
        if (transcript.includes(word)) {
          expressionMap.set(word, (expressionMap.get(word) || 0) + 1);
        }
      });
    }
  });

  return Array.from(expressionMap.entries())
    .map(([expression, frequency]) => ({
      expression,
      frequency,
      useInCopy: frequency >= 3, // 3회 이상 언급되면 카피에 사용 가능
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 20);
}

/**
 * 인식된 핵심 가치 추출
 */
async function extractRecognizedCoreValue(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>
): Promise<Array<{ value: string; frequency: number; percentage: number; purchaseTriggerStrength: 'high' | 'medium' | 'low' }>> {
  const valueMap = new Map<string, { frequency: number; purchaseTriggerCount: number }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const analysis = gptAnalyses.get(response.id);
    
    // 핵심 가치 키워드 추출 (제품의 주요 가치)
    const coreValueKeywords = ['moisturiz', 'hydrat', 'smooth', 'soft', 'effective', 'benefit', 'work', 'result'];
    const purchaseTriggerKeywords = ['buy', 'purchase', 'decid', 'choose', 'because', 'reason', 'why'];
    
    coreValueKeywords.forEach(keyword => {
      if (transcript.includes(keyword)) {
        const value = keyword;
        const existing = valueMap.get(value) || { frequency: 0, purchaseTriggerCount: 0 };
        existing.frequency++;
        
        // 구매 트리거와 연결되어 있는지 확인
        const hasPurchaseTrigger = purchaseTriggerKeywords.some(trigger => 
          transcript.includes(trigger) && 
          (transcript.indexOf(keyword) < transcript.indexOf(trigger) + 50) // 가까운 거리에 있으면 연결된 것으로 간주
        );
        if (hasPurchaseTrigger) {
          existing.purchaseTriggerCount++;
        }
        
        valueMap.set(value, existing);
      }
    });
  });

  return Array.from(valueMap.entries())
    .map(([value, data]) => {
      const triggerRatio = data.purchaseTriggerCount / data.frequency;
      const purchaseTriggerStrength: 'high' | 'medium' | 'low' = 
        triggerRatio >= 0.5 ? 'high' : triggerRatio >= 0.3 ? 'medium' : 'low';
      
      return {
        value,
        frequency: data.frequency,
        percentage: Math.round((data.frequency / totalResponses) * 100 * 10) / 10,
        purchaseTriggerStrength,
      };
    })
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

/**
 * 실제 구매 트리거 추출
 */
async function extractPurchaseTriggers(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>,
  recognizedCoreValue: Array<{ value: string; frequency: number }>
): Promise<Array<{ trigger: string; frequency: number; percentage: number; coreValue?: string }>> {
  const triggerMap = new Map<string, { frequency: number; coreValues: Set<string> }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const analysis = gptAnalyses.get(response.id);
    
    // 구매 트리거 키워드
    const purchaseTriggerPatterns = [
      { pattern: /(?:buy|purchase|decid|choose).*?(?:because|reason|for|due to)/gi, trigger: 'Purchase decision reason' },
      { pattern: /(?:why|what made).*?(?:buy|purchase|try|use)/gi, trigger: 'Purchase motivation' },
      { pattern: /(?:interested|attracted|drawn).*?(?:by|to|because)/gi, trigger: 'Interest trigger' },
    ];
    
    purchaseTriggerPatterns.forEach(({ pattern, trigger }) => {
      if (pattern.test(transcript)) {
        const existing = triggerMap.get(trigger) || { frequency: 0, coreValues: new Set<string>() };
        existing.frequency++;
        
        // 인식된 핵심 가치와 연결
        recognizedCoreValue.forEach(({ value }) => {
          if (transcript.includes(value)) {
            existing.coreValues.add(value);
          }
        });
        
        triggerMap.set(trigger, existing);
      }
    });
  });

  return Array.from(triggerMap.entries())
    .map(([trigger, data]) => ({
      trigger,
      frequency: data.frequency,
      percentage: Math.round((data.frequency / totalResponses) * 100 * 10) / 10,
      coreValue: Array.from(data.coreValues)[0], // 가장 많이 연결된 핵심 가치
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

/**
 * 메시지 오해, 과장 지점 탐색 -> 메시지 리스크 포인트
 */
async function extractMessageRiskPoints(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>,
  messageAlignment: Array<{ claim: string; alignment: 'match' | 'mismatch' | 'partial'; customerQuotes: string[] }>
): Promise<Array<{ claim: string; riskType: 'misunderstanding' | 'exaggeration' | 'mismatch'; frequency: number; severity: 'critical' | 'high' | 'medium'; description: string; customerQuotes: string[]; recommendation?: string }>> {
  const riskPoints: Array<{ claim: string; riskType: 'misunderstanding' | 'exaggeration' | 'mismatch'; frequency: number; severity: 'critical' | 'high' | 'medium'; description: string; customerQuotes: string[]; recommendation?: string }> = [];

  // messageAlignment에서 mismatch나 partial인 것들을 리스크 포인트로 변환
  messageAlignment.forEach(msg => {
    if (msg.alignment === 'mismatch' || msg.alignment === 'partial') {
      const transcript = msg.customerQuotes.join(' ').toLowerCase();
      
      // 오해 지점 탐색
      const misunderstandingKeywords = ['thought', 'expected', 'misunderstood', 'confused', 'not what i thought'];
      const isMisunderstanding = misunderstandingKeywords.some(keyword => transcript.includes(keyword));
      
      // 과장 지점 탐색
      const exaggerationKeywords = ['exaggerat', 'overstat', 'too much', 'not as', 'less than', 'not really'];
      const isExaggeration = exaggerationKeywords.some(keyword => transcript.includes(keyword));
      
      const riskType: 'misunderstanding' | 'exaggeration' | 'mismatch' = 
        isMisunderstanding ? 'misunderstanding' : 
        isExaggeration ? 'exaggeration' : 
        'mismatch';
      
      const severity: 'critical' | 'high' | 'medium' = 
        msg.alignment === 'mismatch' ? 'critical' : 
        isMisunderstanding || isExaggeration ? 'high' : 
        'medium';
      
      riskPoints.push({
        claim: msg.claim,
        riskType,
        frequency: msg.customerQuotes.length,
        severity,
        description: `${riskType === 'misunderstanding' ? '고객이 메시지를 오해함' : riskType === 'exaggeration' ? '메시지가 과장됨' : '메시지와 경험이 일치하지 않음'}`,
        customerQuotes: msg.customerQuotes.slice(0, 5), // 최대 5개만
        recommendation: severity === 'critical' ? '즉시 메시지 수정 필요' : severity === 'high' ? '메시지 재검토 권장' : undefined,
      });
    }
  });

  // expectationGap에서도 리스크 포인트 추출
  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const analysis = gptAnalyses.get(response.id);
    
    // 오해/과장 키워드가 있으면 리스크 포인트로 추가
    const misunderstandingPattern = /(?:thought|expected|misunderstood|confused).*?(?:but|however|actually)/gi;
    const exaggerationPattern = /(?:exaggerat|overstat|too much|not as|less than|not really)/gi;
    
    if (misunderstandingPattern.test(transcript) || exaggerationPattern.test(transcript)) {
      const riskType: 'misunderstanding' | 'exaggeration' = 
        misunderstandingPattern.test(transcript) ? 'misunderstanding' : 'exaggeration';
      
      // 이미 같은 타입의 리스크 포인트가 있는지 확인
      const existing = riskPoints.find(rp => rp.riskType === riskType);
      if (existing) {
        existing.frequency++;
        if (existing.customerQuotes.length < 5) {
          existing.customerQuotes.push(transcript.substring(0, 200)); // 최대 200자
        }
      } else {
        riskPoints.push({
          claim: 'General message risk',
          riskType,
          frequency: 1,
          severity: 'high',
          description: `${riskType === 'misunderstanding' ? '고객이 메시지를 오해함' : '메시지가 과장됨'}`,
          customerQuotes: [transcript.substring(0, 200)],
        });
      }
    }
  });

  return riskPoints
    .sort((a, b) => {
      // severity 우선, 그 다음 frequency
      const severityOrder = { 'critical': 3, 'high': 2, 'medium': 1 };
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[b.severity] - severityOrder[a.severity];
      }
      return b.frequency - a.frequency;
    })
    .slice(0, 15);
}

/**
 * 소비자 광고 카피 인식 인사이트 -> 실사용 언어
 */
async function extractAdvertisingCopyRecognition(
  responses: ResponseData[],
  totalResponses: number,
  gptAnalyses: Map<string, any>,
  customerLanguage: Array<{ expression: string; frequency: number }>
): Promise<Array<{ recognizedCopy: string; frequency: number; customerLanguageEquivalent: string[]; alignment: 'match' | 'partial' | 'mismatch' }>> {
  const recognitionMap = new Map<string, { frequency: number; customerLanguage: Set<string> }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const analysis = gptAnalyses.get(response.id);
    
    // 마케팅 메시지 키워드 (일반적인 광고 카피)
    const marketingKeywords = ['moisturiz', 'hydrat', 'smooth', 'effective', 'anti-aging', 'brighten', 'glow', 'radiant'];
    
    marketingKeywords.forEach(keyword => {
      if (transcript.includes(keyword)) {
        const recognizedCopy = keyword;
        const existing = recognitionMap.get(recognizedCopy) || { frequency: 0, customerLanguage: new Set<string>() };
        existing.frequency++;
        
        // 고객이 실제로 사용한 언어와 매칭
        customerLanguage.forEach(({ expression }) => {
          if (transcript.includes(expression.toLowerCase())) {
            existing.customerLanguage.add(expression);
          }
        });
        
        recognitionMap.set(recognizedCopy, existing);
      }
    });
  });

  return Array.from(recognitionMap.entries())
    .map(([recognizedCopy, data]) => {
      const customerLanguageEquivalent = Array.from(data.customerLanguage);
      const alignment: 'match' | 'partial' | 'mismatch' = 
        customerLanguageEquivalent.length > 0 ? 'match' : 
        data.frequency >= totalResponses * 0.1 ? 'partial' : 
        'mismatch';
      
      return {
        recognizedCopy,
        frequency: data.frequency,
        customerLanguageEquivalent: customerLanguageEquivalent.slice(0, 5), // 최대 5개
        alignment,
      };
    })
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

// ============================================================================
// Portfolio Decision 분석 함수들
// ============================================================================

/**
 * 제품 포지션 맵 계산
 */
async function calculatePositionMap(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ primary: number; secondary: number; alternative: number }> {
  let primaryCount = 0;
  let secondaryCount = 0;
  let alternativeCount = 0;

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    if (transcript.includes('main') || transcript.includes('primary') || transcript.includes('every day') || transcript.includes('always')) {
      primaryCount++;
    } else if (transcript.includes('sometimes') || transcript.includes('occasionally') || transcript.includes('secondary')) {
      secondaryCount++;
    } else {
      alternativeCount++;
    }
  });

  return {
    primary: Math.round((primaryCount / totalResponses) * 100),
    secondary: Math.round((secondaryCount / totalResponses) * 100),
    alternative: Math.round((alternativeCount / totalResponses) * 100),
  };
}

/**
 * 비교 제품 추출
 */
async function extractComparisonProducts(
  responses: ResponseData[],
  totalResponses: number
): Promise<Array<{ product: string; productName?: string; type: 'same_brand' | 'competitor' | 'alternative'; frequency: number; percentage: number; relationship?: string; context?: string }>> {
  const productMap = new Map<string, { frequency: number; type: 'same_brand' | 'competitor' | 'alternative'; contexts: string[] }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    // 제품명 추출 (간단한 패턴 매칭)
    // "compared to", "instead of", "similar to", "like" 등의 키워드 주변에서 제품명 추출
    const comparisonPatterns = [
      /(?:compared to|instead of|similar to|like|better than|worse than)\s+([a-z\s]+?)(?:\.|,|$)/gi,
      /(?:use|used|using)\s+([a-z\s]+?)\s+(?:instead|before|after)/gi,
    ];

    comparisonPatterns.forEach(pattern => {
      const matches = transcript.matchAll(pattern);
      for (const match of matches) {
        const productName = match[1]?.trim();
        if (productName && productName.length > 2 && productName.length < 50) {
          // 간단한 타입 분류 (실제로는 브랜드 데이터와 비교 필요)
          let type: 'same_brand' | 'competitor' | 'alternative' = 'alternative';
          if (transcript.includes('same brand') || transcript.includes('other product from')) {
            type = 'same_brand';
          } else if (transcript.includes('competitor') || transcript.includes('rival')) {
            type = 'competitor';
          }

          const existing = productMap.get(productName) || { frequency: 0, type, contexts: [] };
          existing.frequency++;
          if (existing.contexts.length < 2) {
            existing.contexts.push(match[0]);
          }
          productMap.set(productName, existing);
        }
      }
    });
  });

  return Array.from(productMap.entries())
    .map(([product, data]) => ({
      product,
      type: data.type,
      frequency: data.frequency,
      percentage: Math.round((data.frequency / totalResponses) * 100 * 10) / 10,
      context: data.contexts[0],
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 20);
}

/**
 * 라인업 중복도 계산
 * 같은 브랜드 내 다른 제품과의 중복 정도 분석
 */
async function calculateLineupOverlap(
  responses: ResponseData[],
  totalResponses: number
): Promise<Array<{ product: string; overlapRate: number; risk: 'high' | 'medium' | 'low'; context: string; recommendation?: string }>> {
  // 실제 구현 시: 브랜드의 다른 제품 목록과 비교
  // 현재는 빈 배열 반환 (제품 데이터가 필요한 경우)
  // 향후 products 테이블이나 brands 테이블의 product_list와 비교 분석
  return [];
}

/**
 * 스위칭 맥락 분석
 */
async function analyzeSwitchingContext(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ wouldSwitch: number; wouldNotSwitch: number; toWhat?: Array<{ product: string; type: 'competitor' | 'same_brand' | 'alternative'; reason: string; frequency: number }>; notSwitchReasons?: Array<{ reason: string; frequency: number; percentage: number }> }> {
  let wouldSwitchCount = 0;
  let wouldNotSwitchCount = 0;
  const notSwitchReasonsMap = new Map<string, number>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    const intentScore = response.extracted_slots?.repurchase_intent || response.intent_score || 5;
    
    if (transcript.includes('switch') || transcript.includes('change') || intentScore < 4) {
      wouldSwitchCount++;
    } else {
      wouldNotSwitchCount++;
      
      if (transcript.includes('satisfied') || transcript.includes('happy') || transcript.includes('work')) {
        notSwitchReasonsMap.set('Satisfied with current product', (notSwitchReasonsMap.get('Satisfied with current product') || 0) + 1);
      }
      if (transcript.includes('habit') || transcript.includes('routine')) {
        notSwitchReasonsMap.set('Established routine', (notSwitchReasonsMap.get('Established routine') || 0) + 1);
      }
    }
  });

  return {
    wouldSwitch: Math.round((wouldSwitchCount / totalResponses) * 100),
    wouldNotSwitch: Math.round((wouldNotSwitchCount / totalResponses) * 100),
    notSwitchReasons: Array.from(notSwitchReasonsMap.entries())
      .map(([reason, frequency]) => ({
        reason,
        frequency,
        percentage: Math.round((frequency / totalResponses) * 100 * 10) / 10,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10),
  };
}

/**
 * 스위칭 저항 요인 추출
 */
async function extractSwitchingResistanceFactors(
  responses: ResponseData[],
  totalResponses: number
): Promise<Array<{ factor: string; frequency: number; percentage: number; strength: 'high' | 'medium' | 'low' }>> {
  const factorMap = new Map<string, { frequency: number; strength: 'high' | 'medium' | 'low' }>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    if (transcript.includes('satisfied') || transcript.includes('happy')) {
      const factor = factorMap.get('Satisfaction') || { frequency: 0, strength: 'high' as const };
      factor.frequency++;
      factorMap.set('Satisfaction', factor);
    }
    if (transcript.includes('habit') || transcript.includes('routine')) {
      const factor = factorMap.get('Habit/Routine') || { frequency: 0, strength: 'medium' as const };
      factor.frequency++;
      factorMap.set('Habit/Routine', factor);
    }
  });

  return Array.from(factorMap.entries())
    .map(([factor, data]) => ({
      factor,
      frequency: data.frequency,
      percentage: Math.round((data.frequency / totalResponses) * 100 * 10) / 10,
      strength: data.strength,
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

/**
 * 포지션 상세 추출
 */
async function extractPositionDetails(
  responses: ResponseData[],
  totalResponses: number
): Promise<Record<string, { frequency: number; description: string; characteristics: string[] }>> {
  const positionDetails: Record<string, { frequency: number; descriptions: string[]; characteristics: Set<string> }> = {};

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    let position = 'alternative';
    
    if (transcript.includes('main') || transcript.includes('primary') || transcript.includes('every day') || transcript.includes('always')) {
      position = 'primary';
    } else if (transcript.includes('sometimes') || transcript.includes('occasionally') || transcript.includes('secondary')) {
      position = 'secondary';
    }

    if (!positionDetails[position]) {
      positionDetails[position] = { frequency: 0, descriptions: [], characteristics: new Set() };
    }

    positionDetails[position].frequency++;

    // 특징 추출
    if (transcript.includes('moisturiz')) {
      positionDetails[position].characteristics.add('Moisturizing');
    }
    if (transcript.includes('smooth') || transcript.includes('soft')) {
      positionDetails[position].characteristics.add('Smooth texture');
    }
    if (transcript.includes('quick') || transcript.includes('fast')) {
      positionDetails[position].characteristics.add('Quick absorption');
    }
  });

  const result: Record<string, { frequency: number; description: string; characteristics: string[] }> = {};
  
  Object.entries(positionDetails).forEach(([position, data]) => {
    result[position] = {
      frequency: data.frequency,
      description: `${position} product used by ${Math.round((data.frequency / totalResponses) * 100)}% of customers`,
      characteristics: Array.from(data.characteristics),
    };
  });

  return result;
}

/**
 * 고유 가치 추출
 */
async function extractUniqueValue(
  responses: ResponseData[],
  totalResponses: number
): Promise<Array<{ value: string; frequency: number; uniqueness: 'high' | 'medium' | 'low' }>> {
  const valueMap = new Map<string, number>();
  const gptAnalyses = await analyzeResponsesWithGPT(responses, 'portfolio_decision');

  responses.forEach(response => {
    const analysis = gptAnalyses.get(response.id);
    const transcript = (response.transcript || '').toLowerCase();
    
    // 고유 가치를 나타내는 키워드 추출
    if (transcript.includes('unique') || transcript.includes('special') || transcript.includes('different')) {
      // GPT 분석 결과의 keywords 사용
      if (analysis?.keywords) {
        analysis.keywords.forEach((keyword: string) => {
          valueMap.set(keyword, (valueMap.get(keyword) || 0) + 1);
        });
      }
    }

    // 구체적 가치 추출
    if (transcript.includes('only') || transcript.includes('exclusive')) {
      valueMap.set('Exclusive feature', (valueMap.get('Exclusive feature') || 0) + 1);
    }
  });

  return Array.from(valueMap.entries())
    .map(([value, frequency]) => {
      const percentage = (frequency / totalResponses) * 100;
      let uniqueness: 'high' | 'medium' | 'low' = 'low';
      if (percentage >= 20) uniqueness = 'high';
      else if (percentage >= 10) uniqueness = 'medium';

      return {
        value,
        frequency,
        uniqueness,
      };
    })
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 10);
}

/**
 * 역할 인식 추출
 */
async function extractRolePerception(
  responses: ResponseData[],
  totalResponses: number
): Promise<Record<string, number>> {
  const roleMap = new Map<string, number>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    if (transcript.includes('main') || transcript.includes('primary')) {
      roleMap.set('Primary', (roleMap.get('Primary') || 0) + 1);
    } else if (transcript.includes('secondary') || transcript.includes('support')) {
      roleMap.set('Secondary', (roleMap.get('Secondary') || 0) + 1);
    } else {
      roleMap.set('Alternative', (roleMap.get('Alternative') || 0) + 1);
    }
  });

  const roles: Record<string, number> = {};
  roleMap.forEach((count, role) => {
    roles[role] = Math.round((count / totalResponses) * 100);
  });

  return roles;
}

/**
 * 포트폴리오 사용 맥락 추출
 */
async function extractPortfolioUsageContext(
  responses: ResponseData[],
  totalResponses: number
): Promise<{ when: Record<string, number>; frequency: Record<string, number> }> {
  const whenMap = new Map<string, number>();
  const frequencyMap = new Map<string, number>();

  responses.forEach(response => {
    const transcript = (response.transcript || '').toLowerCase();
    
    if (transcript.includes('morning')) {
      whenMap.set('Morning', (whenMap.get('Morning') || 0) + 1);
    }
    if (transcript.includes('night') || transcript.includes('evening')) {
      whenMap.set('Night', (whenMap.get('Night') || 0) + 1);
    }
    
    if (transcript.includes('daily') || transcript.includes('every day')) {
      frequencyMap.set('Daily', (frequencyMap.get('Daily') || 0) + 1);
    } else if (transcript.includes('weekly') || transcript.includes('week')) {
      frequencyMap.set('Weekly', (frequencyMap.get('Weekly') || 0) + 1);
    } else {
      frequencyMap.set('Occasionally', (frequencyMap.get('Occasionally') || 0) + 1);
    }
  });

  const when: Record<string, number> = {};
  const frequency: Record<string, number> = {};

  whenMap.forEach((count, key) => {
    when[key] = Math.round((count / totalResponses) * 100);
  });

  frequencyMap.forEach((count, key) => {
    frequency[key] = Math.round((count / totalResponses) * 100);
  });

  return { when, frequency };
}

/**
 * 빈 insights 반환
 */
function getEmptyInsights(purpose: SurveyPurpose): SurveyInsights {
  switch (purpose) {
    case 'product_decision':
      return {
        purpose: 'product_decision',
        repurchaseIntent: 0,
        repurchaseDistribution: { '0-3': 0, '4-6': 0, '7-8': 0, '9-10': 0 },
        complaintTypes: [],
        improvementPriority: [],
        structuralVsPersonal: { structural: 0, personal: 0 },
        repurchasePotential: { withImprovement: 0, withoutImprovement: 0, improvementImpact: 0 },
        usageContext: { when: {}, why: {}, situation: {} },
        efficacyPerception: { hasEffect: 0, intensity: {}, specificBenefits: [] },
        emotionalIntensity: { low: 0, medium: 0, high: 0 },
        improvementRequestClusters: [],
        riskFactors: { discontinueRisk: 0, riskReasons: [] },
      };
    case 'message_decision':
      return {
        purpose: 'message_decision',
        messageAlignment: [],
        customerLanguage: [],
        discardCopyList: [],
        keepCopyList: [],
        expectationGap: [],
        preExpectation: { whyInterested: [], whatExpected: [] },
        actualImpression: { memorableAspects: [], standoutFeatures: [] },
        positiveReactionExpressions: [],
        recognizedCoreValue: [],
        purchaseTriggers: [],
        messageRiskPoints: [],
        advertisingCopyRecognition: [],
      };
    case 'portfolio_decision':
      return {
        purpose: 'portfolio_decision',
        repurchaseIntent: 0,
        positionMap: { primary: 0, secondary: 0, alternative: 0 },
        comparisonProducts: [],
        lineupOverlap: [],
        switchingContext: { wouldSwitch: 0, wouldNotSwitch: 0 },
        switchingResistanceFactors: [],
        positionDetails: {},
        uniqueValue: [],
        rolePerception: {},
        usageContext: { when: {}, frequency: {} },
      };
  }
}

