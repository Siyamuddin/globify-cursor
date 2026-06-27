/**
 * Session Analytics 데이터를 실제 JSON 스키마에 맞게 변환하는 유틸리티
 * 
 * 실제 session_analytics 테이블의 analysis_data JSONB 구조를 기반으로 작성됨
 * 디버그: GET /api/debug/analysis-data-structure?survey_id=xxx&purpose=product_decision
 */

/**
 * 실제 JSON 스키마에 맞게 Product Decision 데이터 변환
 * @param analysisDataList - 각 세션의 analysis_data 배열 (session_analytics.analysis_data)
 * @param turnsAnalysisList - 모든 세션의 turns_analysis를 합친 배열 (session_analytics.turns_analysis)
 * 
 * analysis_data는 모달 서버에서 받은 comprehensive_analysis[product_decision] 데이터입니다.
 * 실제 필드명은 모달 서버가 보내는 형식에 따라 달라질 수 있으므로,
 * camelCase와 snake_case를 모두 지원합니다.
 */
export function convertProductDecisionData(analysisDataList: any[], turnsAnalysisList: any[] = []): any {
  // 재구매 의향 관련
  const repurchaseMentions: string[] = [];
  let repurchaseIntentTurns = 0;
  const repurchaseIntents: number[] = [];

  // 불만 관련
  const complaintMentions: string[] = [];
  let complaintTurns = 0;
  const complaintTypesMap: Record<string, number> = {};

  // 개선 요청 관련
  const improvementMentions: string[] = [];
  let improvementRequestTurns = 0;

  // Turn-by-turn 데이터 (analysis_data에서 추출 + turns_analysis 활용)
  const allTurnByTurn: any[] = [...turnsAnalysisList];

  // 추가 필드 추출을 위한 집계 맵
  const usageContextMap: Record<string, { when: Record<string, number>, why: Record<string, number>, situation: Record<string, number> }> = {};
  const efficacyPerceptionMap: Record<string, { hasEffectCount: number, noEffectCount: number, intensity: Record<string, number>, specificBenefits: any[] }> = {};
  const emotionalIntensityMap: Record<string, { low: number, medium: number, high: number }> = {};
  const structuralVsPersonalCounts = { structural: 0, personal: 0 };
  const repurchasePotentialList: any[] = [];
  const improvementRequestClustersMap: Record<string, { count: number, examples: string[] }> = {};
  const riskFactorsList: any[] = [];

  analysisDataList.forEach((data: any) => {
    // 재구매 의향 - analysis_data에서 직접 값 읽기 (camelCase와 snake_case 모두 지원)
    const repurchaseIntentValue = data.repurchaseIntent || data.repurchase_intent;
    if (repurchaseIntentValue !== undefined && repurchaseIntentValue !== null) {
      repurchaseIntents.push(Number(repurchaseIntentValue));
    }
    
    if (data.repurchase_intent_turns) {
      repurchaseIntentTurns += Number(data.repurchase_intent_turns);
    }
    if (data.repurchase_mentions && Array.isArray(data.repurchase_mentions)) {
      repurchaseMentions.push(...data.repurchase_mentions);
    }

    // 불만 유형 (실제 스키마: 객체 형태 {texture: 2, irritation: 1, ...})
    if (data.complaint_types && typeof data.complaint_types === 'object') {
      Object.entries(data.complaint_types).forEach(([type, count]) => {
        complaintTypesMap[type] = (complaintTypesMap[type] || 0) + Number(count);
      });
    }
    if (data.complaint_turns) {
      complaintTurns += Number(data.complaint_turns);
    }
    if (data.complaint_mentions && Array.isArray(data.complaint_mentions)) {
      complaintMentions.push(...data.complaint_mentions);
    }

    // 개선 요청
    if (data.improvement_request_turns) {
      improvementRequestTurns += Number(data.improvement_request_turns);
    }
    if (data.improvement_mentions && Array.isArray(data.improvement_mentions)) {
      improvementMentions.push(...data.improvement_mentions);
    }

    // Turn-by-turn 데이터 (이미 turnsAnalysisList에 포함되어 있음)
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      allTurnByTurn.push(...data.turn_by_turn);
    }

    // usageContext 추출 (camelCase와 snake_case 모두 지원)
    // - per-response 형태: { when: "morning", why: "dryness", situation: "after shower" }
    // - aggregated 형태: { when: {morning: 10, night: 5}, ... }
    const usageContext = data.usageContext || data.usage_context;
    if (usageContext) {
      if (!usageContextMap['all']) usageContextMap['all'] = { when: {}, why: {}, situation: {} };
      ([
        ['when', 'when'],
        ['why', 'why'],
        ['situation', 'situation'],
      ] as const).forEach(([field, target]) => {
        const value = (usageContext as any)[field];
        if (!value) return;
        // aggregated map
        if (typeof value === 'object' && !Array.isArray(value)) {
          Object.entries(value).forEach(([k, v]) => {
            const n = Number(v);
            if (!Number.isFinite(n)) return;
            (usageContextMap['all'] as any)[target][k] = (((usageContextMap['all'] as any)[target][k]) || 0) + n;
          });
          return;
        }
        // array of tags
        if (Array.isArray(value)) {
          value.forEach((item: any) => {
            const k = typeof item === 'string' ? item.trim() : (item?.label || item?.value || '').toString().trim();
            if (!k) return;
            (usageContextMap['all'] as any)[target][k] = (((usageContextMap['all'] as any)[target][k]) || 0) + 1;
          });
          return;
        }
        // single string tag
        if (typeof value === 'string') {
          const k = value.trim();
          if (!k) return;
          (usageContextMap['all'] as any)[target][k] = (((usageContextMap['all'] as any)[target][k]) || 0) + 1;
        }
      });
    }

    // efficacyPerception 추출 (camelCase와 snake_case 모두 지원)
    // - per-response 형태: { hasEffect: true, intensity: "high", specificBenefits: ["hydration", ...] }
    // - aggregated 형태: { hasEffect: 70, intensity: {high: 40, ...}, specificBenefits: [...] }
    const efficacyPerception = data.efficacyPerception || data.efficacy_perception || data.perceivedEfficacy || data.perceived_efficacy;
    if (efficacyPerception) {
      if (!efficacyPerceptionMap['all']) {
        efficacyPerceptionMap['all'] = { hasEffectCount: 0, noEffectCount: 0, intensity: {}, specificBenefits: [] };
      }

      const rawHasEffect = (efficacyPerception as any).hasEffect ?? (efficacyPerception as any).has_effect;
      if (typeof rawHasEffect === 'boolean') {
        if (rawHasEffect) efficacyPerceptionMap['all'].hasEffectCount += 1;
        else efficacyPerceptionMap['all'].noEffectCount += 1;
      } else if (typeof rawHasEffect === 'number') {
        // Treat as percentage already aggregated across sessions
        if (rawHasEffect > 0) efficacyPerceptionMap['all'].hasEffectCount += rawHasEffect;
      }

      const rawIntensity = (efficacyPerception as any).intensity;
      if (rawIntensity) {
        if (typeof rawIntensity === 'string') {
          const k = rawIntensity.trim().toLowerCase();
          if (k) efficacyPerceptionMap['all'].intensity[k] = (efficacyPerceptionMap['all'].intensity[k] || 0) + 1;
        } else if (typeof rawIntensity === 'object' && !Array.isArray(rawIntensity)) {
          Object.entries(rawIntensity).forEach(([k, v]) => {
            const n = Number(v);
            if (!Number.isFinite(n)) return;
            efficacyPerceptionMap['all'].intensity[k] = (efficacyPerceptionMap['all'].intensity[k] || 0) + n;
          });
        }
      }

      const benefits = (efficacyPerception as any).specificBenefits || (efficacyPerception as any).specific_benefits || [];
      if (Array.isArray(benefits)) {
        efficacyPerceptionMap['all'].specificBenefits.push(...benefits);
      } else if (typeof benefits === 'string' && benefits.trim()) {
        efficacyPerceptionMap['all'].specificBenefits.push(benefits.trim());
      }
    }

    // emotionalIntensity 추출 (camelCase와 snake_case 모두 지원)
    // - per-response 형태: "low" | "medium" | "high"
    // - aggregated 형태: { low: 10, medium: 5, high: 2 }
    const emotionalIntensity = data.emotionalIntensity || data.emotional_intensity;
    if (emotionalIntensity) {
      if (!emotionalIntensityMap['all']) {
        emotionalIntensityMap['all'] = { low: 0, medium: 0, high: 0 };
      }
      if (typeof emotionalIntensity === 'string') {
        const k = emotionalIntensity.trim().toLowerCase();
        if (k === 'low' || k === 'medium' || k === 'high') {
          emotionalIntensityMap['all'][k] += 1;
        }
      } else if (typeof emotionalIntensity === 'object') {
        emotionalIntensityMap['all'].low += (emotionalIntensity as any).low || 0;
        emotionalIntensityMap['all'].medium += (emotionalIntensity as any).medium || 0;
        emotionalIntensityMap['all'].high += (emotionalIntensity as any).high || 0;
      }
    }

    // structuralVsPersonal 추출 (camelCase와 snake_case 모두 지원)
    const structuralVsPersonal = data.structuralVsPersonal || data.structural_vs_personal;
    if (structuralVsPersonal) {
      structuralVsPersonalCounts.structural += structuralVsPersonal.structural || 0;
      structuralVsPersonalCounts.personal += structuralVsPersonal.personal || 0;
    }

    // repurchasePotential 추출 (camelCase와 snake_case 모두 지원)
    const repurchasePotential = data.repurchasePotential || data.repurchase_potential;
    if (repurchasePotential) {
      repurchasePotentialList.push(repurchasePotential);
    }

    // improvementRequestClusters 추출 (camelCase와 snake_case 모두 지원)
    const improvementRequestClusters = data.improvementRequestClusters || data.improvement_request_clusters;
    if (improvementRequestClusters && Array.isArray(improvementRequestClusters)) {
      improvementRequestClusters.forEach((cluster: any) => {
        const key = cluster.cluster || 'General';
        if (!improvementRequestClustersMap[key]) {
          improvementRequestClustersMap[key] = { count: 0, examples: [] };
        }
        improvementRequestClustersMap[key].count += cluster.count || 0;
        if (cluster.examples && Array.isArray(cluster.examples)) {
          improvementRequestClustersMap[key].examples.push(...cluster.examples);
        }
      });
    }

    // riskFactors 추출 (camelCase와 snake_case 모두 지원)
    const riskFactors = data.riskFactors || data.risk_factors;
    if (riskFactors) {
      riskFactorsList.push(riskFactors);
    }
  });

  // 불만 유형 집계 및 포맷팅
  const totalComplaints = Object.values(complaintTypesMap).reduce((sum, count) => sum + Number(count), 0);
  const complaintTypes = Object.entries(complaintTypesMap)
    .map(([type, count]) => {
      const countNum = Number(count);
      return {
        type,
        count: countNum,
        severity: countNum >= totalComplaints * 0.3 ? 'high' as const : 
                 countNum >= totalComplaints * 0.1 ? 'medium' as const : 'low' as const,
        percentage: totalComplaints > 0 ? Math.round((countNum / totalComplaints) * 100 * 10) / 10 : 0,
        examples: complaintMentions.filter((mention, idx) => idx < 3), // 처음 3개만 예시로
      };
    })
    .sort((a, b) => b.count - a.count);

  // 재구매 의향 점수 계산
  // 1. analysis_data에서 직접 읽은 값 우선 사용
  // 2. turn_by_turn의 sentiment score를 기반으로 계산
  // 3. mentions만 있으면 추정값 사용
  
  // analysis_data에서 직접 읽은 값이 있으면 우선 사용
  let avgRepurchaseIntent = 0;
  if (repurchaseIntents.length > 0) {
    avgRepurchaseIntent = Math.round((repurchaseIntents.reduce((a, b) => a + b, 0) / repurchaseIntents.length) * 10) / 10;
  } else {
    // turn_by_turn에서 repurchase_intent 관련 턴의 sentiment score를 추출
    const repurchaseScores: number[] = [];
    allTurnByTurn.forEach((turn: any) => {
      // repurchase_intent 관련 턴이거나, score가 있는 경우
      if (turn.question_intent === 'repurchase_intent' || turn.score !== undefined) {
        // sentiment score를 0-10 척도로 변환 (score는 -5 ~ +5 범위일 수 있음)
        let score = turn.score;
        if (score !== undefined && score !== null) {
          // score가 -5~5 범위면 0-10으로 변환
          if (score >= -5 && score <= 5) {
            score = ((score + 5) / 10) * 10; // -5~5를 0~10으로 변환
          }
          // 이미 0-10 범위면 그대로 사용
          if (score >= 0 && score <= 10) {
            repurchaseScores.push(score);
          }
        }
      }
    });

    // 평균 계산
    avgRepurchaseIntent = repurchaseScores.length > 0
      ? Math.round((repurchaseScores.reduce((a, b) => a + b, 0) / repurchaseScores.length) * 10) / 10
      : repurchaseMentions.length > 0 ? 7 : 0; // mentions만 있으면 추정값
  }
  
  // 분포 계산을 위해 repurchaseScores 재계산 (표시용)
  const repurchaseScores: number[] = [...repurchaseIntents];
  allTurnByTurn.forEach((turn: any) => {
    if (turn.question_intent === 'repurchase_intent' || turn.score !== undefined) {
      let score = turn.score;
      if (score !== undefined && score !== null) {
        if (score >= -5 && score <= 5) {
          score = ((score + 5) / 10) * 10;
        }
        if (score >= 0 && score <= 10) {
          repurchaseScores.push(score);
        }
      }
    }
  });

  // 분포 계산
  const distribution = {
    '0-3': repurchaseScores.filter(s => s >= 0 && s <= 3).length,
    '4-6': repurchaseScores.filter(s => s >= 4 && s <= 6).length,
    '7-8': repurchaseScores.filter(s => s >= 7 && s <= 8).length,
    '9-10': repurchaseScores.filter(s => s >= 9 && s <= 10).length,
  };

  // structuralVsPersonal 계산 (비율로 변환)
  const totalStructuralVsPersonal = structuralVsPersonalCounts.structural + structuralVsPersonalCounts.personal;
  const structuralVsPersonal = totalStructuralVsPersonal > 0
    ? {
        structural: Math.round((structuralVsPersonalCounts.structural / totalStructuralVsPersonal) * 100),
        personal: Math.round((structuralVsPersonalCounts.personal / totalStructuralVsPersonal) * 100),
      }
    : null; // 실제 데이터가 없으면 null 반환 (기본값 제거)

  // repurchasePotential 집계 (실제 데이터가 있을 때만 계산)
  const repurchasePotential = repurchasePotentialList.length > 0
    ? {
        withImprovement: Math.round(repurchasePotentialList.reduce((sum, p) => sum + (p.withImprovement || 0), 0) / repurchasePotentialList.length * 10) / 10,
        withoutImprovement: Math.round(repurchasePotentialList.reduce((sum, p) => sum + (p.withoutImprovement || 0), 0) / repurchasePotentialList.length * 10) / 10,
        improvementImpact: Math.round(repurchasePotentialList.reduce((sum, p) => sum + (p.improvementImpact || 0), 0) / repurchasePotentialList.length * 10) / 10,
      }
    : null; // 실제 데이터가 없으면 null 반환 (기본값 제거)

  // usageContext 집계 (실제 데이터가 있을 때만 반환)
  const usageContext = usageContextMap['all'] && (
    Object.keys(usageContextMap['all'].when || {}).length > 0 ||
    Object.keys(usageContextMap['all'].why || {}).length > 0 ||
    Object.keys(usageContextMap['all'].situation || {}).length > 0
  ) ? usageContextMap['all'] : null;

  // efficacyPerception 집계 (실제 데이터가 있을 때만 반환)
  const totalSessions = analysisDataList.length;
  const efficacyPerception = efficacyPerceptionMap['all'] && (
    efficacyPerceptionMap['all'].hasEffectCount > 0 ||
    efficacyPerceptionMap['all'].noEffectCount > 0 ||
    Object.keys(efficacyPerceptionMap['all'].intensity || {}).length > 0 ||
    (efficacyPerceptionMap['all'].specificBenefits && efficacyPerceptionMap['all'].specificBenefits.length > 0)
  ) ? (() => {
      const denom = (efficacyPerceptionMap['all'].hasEffectCount + efficacyPerceptionMap['all'].noEffectCount) || totalSessions || 1;
      const hasEffectPct = Math.round((efficacyPerceptionMap['all'].hasEffectCount / denom) * 100);

      // specificBenefits -> top list with frequency
      const benefitsList = efficacyPerceptionMap['all'].specificBenefits
        .map((b: any) => (typeof b === 'string' ? b : (b?.benefit || b?.text || b)).toString())
        .map((s: string) => s.trim())
        .filter(Boolean);
      const benefitCounts: Record<string, number> = {};
      benefitsList.forEach((b) => {
        benefitCounts[b] = (benefitCounts[b] || 0) + 1;
      });
      const specificBenefits = Object.entries(benefitCounts)
        .map(([benefit, frequency]) => ({
          benefit,
          frequency,
          percentage: totalSessions > 0 ? Math.round((frequency / totalSessions) * 100) : 0,
        }))
        .sort((a, b) => b.frequency - a.frequency);

      return {
        hasEffect: hasEffectPct,
        intensity: efficacyPerceptionMap['all'].intensity,
        specificBenefits,
      };
    })()
    : null;

  // emotionalIntensity 집계 (실제 데이터가 있을 때만 반환)
  const emotionalIntensity = emotionalIntensityMap['all'] && (
    emotionalIntensityMap['all'].low > 0 ||
    emotionalIntensityMap['all'].medium > 0 ||
    emotionalIntensityMap['all'].high > 0
  ) ? {
        low: Math.round(emotionalIntensityMap['all'].low / totalSessions),
        medium: Math.round(emotionalIntensityMap['all'].medium / totalSessions),
        high: Math.round(emotionalIntensityMap['all'].high / totalSessions),
      }
    : null;

  // improvementRequestClusters 집계 (실제 데이터가 있을 때만 반환)
  const totalImprovementRequests = Object.values(improvementRequestClustersMap).reduce((sum, c) => sum + c.count, 0);
  const improvementRequestClusters = totalImprovementRequests > 0
    ? Object.entries(improvementRequestClustersMap).map(([cluster, data]) => ({
        cluster,
        count: data.count,
        percentage: Math.round((data.count / totalImprovementRequests) * 100 * 10) / 10,
        examples: Array.from(new Set(data.examples)).slice(0, 5), // 중복 제거 후 최대 5개
      })).sort((a, b) => b.count - a.count)
    : [];

  // improvementPriority 계산 (개선 요청 빈도 기반, 실제 데이터가 있을 때만)
  const improvementPriorityMap: Record<string, { frequency: number, mentions: string[] }> = {};
  improvementMentions.forEach(mention => {
    if (mention && typeof mention === 'string' && mention.trim()) {
      const key = mention.toLowerCase().trim();
      if (!improvementPriorityMap[key]) {
        improvementPriorityMap[key] = { frequency: 0, mentions: [] };
      }
      improvementPriorityMap[key].frequency++;
      improvementPriorityMap[key].mentions.push(mention);
    }
  });
  const improvementPriority = Object.keys(improvementPriorityMap).length > 0
    ? Object.entries(improvementPriorityMap)
        .map(([issue, data]) => ({
          issue: data.mentions[0] || issue, // 첫 번째 mention 사용
          frequency: data.frequency,
          severity: data.frequency >= 3 ? 3 : data.frequency >= 2 ? 2 : 1,
          priority: data.frequency * (data.frequency >= 3 ? 3 : data.frequency >= 2 ? 2 : 1),
        }))
        .sort((a, b) => b.priority - a.priority)
    : [];

  // riskFactors 집계 (실제 데이터가 있을 때만 반환)
  const riskFactors = riskFactorsList.length > 0
    ? {
        discontinueRisk: Math.round(riskFactorsList.reduce((sum, r) => sum + (r.discontinueRisk || 0), 0) / riskFactorsList.length),
        riskReasons: riskFactorsList
          .flatMap(r => r.riskReasons || [])
          .filter((r: any) => r && r.reason) // 유효한 reason만 필터링
          .reduce((acc: any[], reason: any) => {
            const existing = acc.find(r => r.reason === reason.reason);
            if (existing) {
              existing.count += reason.count || 1;
            } else {
              acc.push({ ...reason, count: reason.count || 1 });
            }
            return acc;
          }, [])
          .sort((a, b) => b.count - a.count),
      }
    : null; // 실제 데이터가 없으면 null 반환 (기본값 제거)

  return {
    repurchaseIntent: avgRepurchaseIntent,
    repurchaseDistribution: distribution,
    complaintTypes,
    improvementPriority,
    structuralVsPersonal,
    repurchasePotential,
    usageContext,
    efficacyPerception,
    emotionalIntensity,
    improvementRequestClusters,
    riskFactors,
    // 실제 스키마 필드
    repurchase_intent_turns: repurchaseIntentTurns,
    repurchase_mentions: repurchaseMentions,
    complaint_turns: complaintTurns,
    complaint_mentions: complaintMentions,
    improvement_request_turns: improvementRequestTurns,
    improvement_mentions: improvementMentions,
    turn_by_turn: allTurnByTurn,
  };
}

/**
 * 실제 JSON 스키마에 맞게 Message Decision 데이터 변환
 * @param analysisDataList - 각 세션의 analysis_data 배열
 * @param turnsAnalysisList - 모든 세션의 turns_analysis를 합친 배열
 */
export function convertMessageDecisionData(analysisDataList: any[], turnsAnalysisList: any[] = []): any {
  // 실제 analysis_data 구조에 맞게 필드 읽기
  const expectationMentions: string[] = [];
  let expectationTurns = 0;
  const alignmentMentions: string[] = [];
  let alignmentTurns = 0;
  const gapMentions: string[] = [];
  let expectationGapTurns = 0;
  const customerExpressions: string[] = [];
  let customerExpressionsCount = 0;
  const positiveReactionsMentions: string[] = [];
  let positiveReactionsTurns = 0;
  let customerLanguageTurns = 0;
  let marketingMentionsTurns = 0;

  // Message Decision 관련 집계 맵
  const messageAlignmentMap: Record<string, { hitCount: number, missCount: number, spontaneous: number, prompted: number, customerQuotes: string[], alignment: string }> = {};
  const customerLanguageMap: Record<string, { frequency: number, sentiment: string }> = {};
  const discardCopyList: any[] = [];
  const keepCopyList: any[] = [];
  const expectationGapList: any[] = [];
  const preExpectationMap: { whyInterested: Record<string, number>, whatExpected: Record<string, number> } = { whyInterested: {}, whatExpected: {} };
  const actualImpressionMap: { memorableAspects: Record<string, number>, standoutFeatures: Record<string, number> } = { memorableAspects: {}, standoutFeatures: {} };
  const positiveReactionExpressionsMap: Record<string, number> = {};

  analysisDataList.forEach((data: any) => {
    // 실제 필드명으로 읽기 (snake_case)
    if (data.expectation_turns) expectationTurns += Number(data.expectation_turns);
    if (data.expectation_mentions && Array.isArray(data.expectation_mentions)) {
      expectationMentions.push(...data.expectation_mentions);
    }
    if (data.alignment_turns) alignmentTurns += Number(data.alignment_turns);
    if (data.alignment_mentions && Array.isArray(data.alignment_mentions)) {
      alignmentMentions.push(...data.alignment_mentions);
    }
    if (data.expectation_gap_turns) expectationGapTurns += Number(data.expectation_gap_turns);
    if (data.gap_mentions && Array.isArray(data.gap_mentions)) {
      gapMentions.push(...data.gap_mentions);
    }
    if (data.customer_expressions && Array.isArray(data.customer_expressions)) {
      customerExpressions.push(...data.customer_expressions);
      customerExpressionsCount += data.customer_expressions_count || data.customer_expressions.length;
    }
    if (data.positive_reactions_mentions && Array.isArray(data.positive_reactions_mentions)) {
      positiveReactionsMentions.push(...data.positive_reactions_mentions);
    }
    if (data.positive_reactions_turns) positiveReactionsTurns += Number(data.positive_reactions_turns);
    if (data.customer_language_turns) customerLanguageTurns += Number(data.customer_language_turns);
    if (data.marketing_mentions_turns) marketingMentionsTurns += Number(data.marketing_mentions_turns);

    // messageAlignment 추출 - 실제 데이터에는 alignment_mentions만 있음
    // turn_by_turn에서 marketing_mentions를 찾아서 message alignment 계산
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      data.turn_by_turn.forEach((turn: any) => {
        if (turn.question_intent === 'marketing_mentions' || turn.collection_intent === 'marketing_mentions') {
          // marketing mentions가 있으면 alignment 계산 가능
          // 실제로는 alignment_mentions 배열이 비어있으므로 기본 구조만 생성
        }
      });
    }

    // customerLanguage 추출 - customer_expressions를 customerLanguage로 변환
    if (data.customer_expressions && Array.isArray(data.customer_expressions)) {
      data.customer_expressions.forEach((expr: string) => {
        if (typeof expr === 'string' && expr.trim()) {
          const key = expr.trim();
          if (!customerLanguageMap[key]) {
            customerLanguageMap[key] = {
              frequency: 0,
              sentiment: 'neutral', // overall_sentiment에서 판단 가능
            };
          }
          customerLanguageMap[key].frequency += 1;
        }
      });
    }
    
    // overall_sentiment의 positive_keywords를 customerLanguage에 추가
    if (data.overall_sentiment && data.overall_sentiment.positive_keywords) {
      data.overall_sentiment.positive_keywords.forEach((keyword: string) => {
        if (typeof keyword === 'string' && keyword.trim()) {
          const key = keyword.trim();
          if (!customerLanguageMap[key]) {
            customerLanguageMap[key] = {
              frequency: 0,
              sentiment: 'positive',
            };
          }
          customerLanguageMap[key].frequency += 1;
        }
      });
    }
    
    // turn_by_turn에서 customer_language 관련 positive_keywords도 추가
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      data.turn_by_turn.forEach((turn: any) => {
        if (turn.question_intent === 'customer_language' || turn.collection_intent === 'customer_language') {
          if (turn.positive_keywords && Array.isArray(turn.positive_keywords)) {
            turn.positive_keywords.forEach((keyword: string) => {
              if (keyword && typeof keyword === 'string') {
                const key = keyword.trim();
                if (!customerLanguageMap[key]) {
                  customerLanguageMap[key] = {
                    frequency: 0,
                    sentiment: 'positive',
                  };
                }
                customerLanguageMap[key].frequency += 1;
              }
            });
          }
        }
      });
    }

    // discardCopyList 추출 (camelCase와 snake_case 모두 지원)
    const discardCopyListData = data.discardCopyList || data.discard_copy_list;
    if (discardCopyListData && Array.isArray(discardCopyListData)) {
      discardCopyList.push(...discardCopyListData);
    }

    // keepCopyList 추출 (camelCase와 snake_case 모두 지원)
    const keepCopyListData = data.keepCopyList || data.keep_copy_list;
    if (keepCopyListData && Array.isArray(keepCopyListData)) {
      keepCopyList.push(...keepCopyListData);
    }

    // expectationGap 추출 - gap_mentions와 expectation_gap_turns 사용
    if (data.gap_mentions && Array.isArray(data.gap_mentions)) {
      data.gap_mentions.forEach((gap: any) => {
        if (gap && (gap.area || gap.description || typeof gap === 'string')) {
          expectationGapList.push(gap);
        }
      });
    }

    // preExpectation 추출 - turn_by_turn에서 pre_use_expectation 관련 턴 찾기
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      data.turn_by_turn.forEach((turn: any) => {
        if (turn.question_intent === 'pre_use_expectation' || turn.collection_intent === 'pre_use_expectation') {
          // positive_keywords를 whatExpected로, negative_keywords를 whyInterested로 사용
          if (turn.positive_keywords && Array.isArray(turn.positive_keywords)) {
            turn.positive_keywords.forEach((keyword: string) => {
              if (keyword && typeof keyword === 'string') {
                preExpectationMap.whatExpected[keyword] = (preExpectationMap.whatExpected[keyword] || 0) + 1;
              }
            });
          }
        }
      });
    }

    // actualImpression 추출 - turn_by_turn에서 actual_impression과 positive_reactions 관련 턴 찾기
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      data.turn_by_turn.forEach((turn: any) => {
        if (turn.question_intent === 'actual_impression' || turn.collection_intent === 'actual_impression') {
          if (turn.positive_keywords && Array.isArray(turn.positive_keywords)) {
            turn.positive_keywords.forEach((keyword: string) => {
              if (keyword && typeof keyword === 'string') {
                actualImpressionMap.memorableAspects[keyword] = (actualImpressionMap.memorableAspects[keyword] || 0) + 1;
              }
            });
          }
        }
        if (turn.question_intent === 'positive_reactions' || turn.collection_intent === 'positive_reactions') {
          if (turn.positive_keywords && Array.isArray(turn.positive_keywords)) {
            turn.positive_keywords.forEach((keyword: string) => {
              if (keyword && typeof keyword === 'string') {
                actualImpressionMap.standoutFeatures[keyword] = (actualImpressionMap.standoutFeatures[keyword] || 0) + 1;
              }
            });
          }
        }
      });
    }

    // positiveReactionExpressions 추출 - positive_reactions_mentions 사용
    if (data.positive_reactions_mentions && Array.isArray(data.positive_reactions_mentions)) {
      data.positive_reactions_mentions.forEach((expr: any) => {
        const expression = typeof expr === 'string' ? expr : (expr.expression || JSON.stringify(expr));
        const key = typeof expression === 'string' ? expression : JSON.stringify(expression);
        positiveReactionExpressionsMap[key] = (positiveReactionExpressionsMap[key] || 0) + 1;
      });
    }
    
    // turn_by_turn에서 positive_reactions 관련 positive_keywords도 추가
    if (data.turn_by_turn && Array.isArray(data.turn_by_turn)) {
      data.turn_by_turn.forEach((turn: any) => {
        if (turn.question_intent === 'positive_reactions' || turn.collection_intent === 'positive_reactions') {
          if (turn.positive_keywords && Array.isArray(turn.positive_keywords)) {
            turn.positive_keywords.forEach((keyword: string) => {
              if (keyword && typeof keyword === 'string') {
                const key = keyword.trim();
                positiveReactionExpressionsMap[key] = (positiveReactionExpressionsMap[key] || 0) + 1;
              }
            });
          }
        }
      });
    }
  });

  // messageAlignment 집계 - 실제 데이터에는 alignment_mentions가 비어있으므로
  // marketing_mentions와 customer_expressions를 기반으로 기본 구조 생성
  const totalSessions = analysisDataList.length;
  
  // marketing_mentions가 있으면 messageAlignment 생성
  const allMarketingMentions: string[] = [];
  analysisDataList.forEach((data: any) => {
    if (data.marketing_mentions && Array.isArray(data.marketing_mentions)) {
      allMarketingMentions.push(...data.marketing_mentions);
    }
  });
  
  const messageAlignment = allMarketingMentions.length > 0
    ? allMarketingMentions.map((claim: string) => {
        // customer_expressions와 비교하여 matchRate 계산
        const matchingExpressions = customerExpressions.filter(expr => 
          expr.toLowerCase().includes(claim.toLowerCase()) || 
          claim.toLowerCase().includes(expr.toLowerCase())
        );
        const matchRate = customerExpressions.length > 0 
          ? Math.round((matchingExpressions.length / customerExpressions.length) * 100)
          : 0;
        
        return {
          claim,
          matchRate,
          hitCount: matchingExpressions.length,
          missCount: customerExpressions.length - matchingExpressions.length,
          spontaneous: 0,
          prompted: 0,
          customerQuotes: matchingExpressions.slice(0, 3),
          alignment: matchRate >= 70 ? 'match' : matchRate >= 50 ? 'partial' : 'mismatch',
        };
      }).sort((a, b) => b.matchRate - a.matchRate)
    : []; // alignment_mentions가 비어있으면 빈 배열

  // customerLanguage 집계 (실제 데이터가 있을 때만)
  const customerLanguage = Object.keys(customerLanguageMap).length > 0
    ? Object.entries(customerLanguageMap).map(([expression, data]) => ({
        expression: expression.replace(/^"|"$/g, ''), // JSON 문자열인 경우 따옴표 제거
        frequency: data.frequency,
        sentiment: data.sentiment,
      })).sort((a, b) => b.frequency - a.frequency)
    : [];

  // expectationGap 집계 (중복 제거 및 빈도 집계, 실제 데이터가 있을 때만)
  const expectationGapMap: Record<string, { frequency: number, description: string }> = {};
  expectationGapList.forEach((gap: any) => {
    if (gap && (gap.area || gap.description)) {
      const area = gap.area || 'General';
      const description = gap.description || '';
      const key = `${area}_${description}`;
      if (!expectationGapMap[key]) {
        expectationGapMap[key] = {
          frequency: 0,
          description: description,
        };
      }
      expectationGapMap[key].frequency += gap.frequency || 1;
    }
  });
  const expectationGap = Object.keys(expectationGapMap).length > 0
    ? Object.entries(expectationGapMap).map(([key, data]) => {
        const area = key.split('_')[0];
        return {
          area,
          frequency: data.frequency,
          description: data.description,
        };
      }).sort((a, b) => b.frequency - a.frequency)
    : [];

  // preExpectation 집계
  const totalWhyInterested = Object.values(preExpectationMap.whyInterested).reduce((sum, v) => sum + v, 0);
  const totalWhatExpected = Object.values(preExpectationMap.whatExpected).reduce((sum, v) => sum + v, 0);
  const preExpectation = {
    whyInterested: Object.entries(preExpectationMap.whyInterested).map(([reason, frequency]) => ({
      reason,
      frequency,
      percentage: totalWhyInterested > 0 ? Math.round((frequency / totalWhyInterested) * 100 * 10) / 10 : 0,
    })).sort((a, b) => b.frequency - a.frequency),
    whatExpected: Object.entries(preExpectationMap.whatExpected).map(([expectation, frequency]) => ({
      expectation,
      frequency,
      percentage: totalWhatExpected > 0 ? Math.round((frequency / totalWhatExpected) * 100 * 10) / 10 : 0,
    })).sort((a, b) => b.frequency - a.frequency),
  };

  // actualImpression 집계 (실제 데이터가 있을 때만)
  const totalMemorableAspects = Object.values(actualImpressionMap.memorableAspects).reduce((sum, v) => sum + v, 0);
  const totalStandoutFeatures = Object.values(actualImpressionMap.standoutFeatures).reduce((sum, v) => sum + v, 0);
  const actualImpression = (totalMemorableAspects > 0 || totalStandoutFeatures > 0)
    ? {
        memorableAspects: totalMemorableAspects > 0
          ? Object.entries(actualImpressionMap.memorableAspects).map(([aspect, frequency]) => ({
              aspect,
              frequency,
              percentage: Math.round((frequency / totalMemorableAspects) * 100 * 10) / 10,
            })).sort((a, b) => b.frequency - a.frequency)
          : [],
        standoutFeatures: totalStandoutFeatures > 0
          ? Object.entries(actualImpressionMap.standoutFeatures).map(([feature, frequency]) => ({
              feature,
              frequency,
              percentage: Math.round((frequency / totalStandoutFeatures) * 100 * 10) / 10,
            })).sort((a, b) => b.frequency - a.frequency)
          : [],
      }
    : null;

  // positiveReactionExpressions 집계 (실제 데이터가 있을 때만)
  const positiveReactionExpressions = Object.keys(positiveReactionExpressionsMap).length > 0
    ? Object.entries(positiveReactionExpressionsMap)
        .map(([expression, frequency]) => ({
          expression: expression.replace(/^"|"$/g, ''), // JSON 문자열인 경우 따옴표 제거
          frequency,
          useInCopy: frequency >= 3, // 3회 이상이면 카피에 사용 가능
        }))
        .sort((a, b) => b.frequency - a.frequency)
    : [];

  return {
    messageAlignment,
    customerLanguage,
    discardCopyList: discardCopyList.sort((a, b) => (b.matchRate || 0) - (a.matchRate || 0)),
    keepCopyList: keepCopyList.sort((a, b) => (b.matchRate || 0) - (a.matchRate || 0)),
    expectationGap,
    preExpectation,
    actualImpression,
    positiveReactionExpressions,
    // 실제 스키마 필드
    expectation_turns: expectationTurns,
    expectation_mentions: expectationMentions,
    alignment_turns: alignmentTurns,
    alignment_mentions: alignmentMentions,
    expectation_gap_turns: expectationGapTurns,
    gap_mentions: gapMentions,
    customer_expressions: customerExpressions,
    customer_expressions_count: customerExpressionsCount,
  };
}

/**
 * 실제 JSON 스키마에 맞게 Portfolio Decision 데이터 변환
 * @param analysisDataList - 각 세션의 analysis_data 배열
 * @param turnsAnalysisList - 모든 세션의 turns_analysis를 합친 배열
 */
export function convertPortfolioDecisionData(analysisDataList: any[], turnsAnalysisList: any[] = []): any {
  const positionMentions: string[] = [];
  let positionTurns = 0;
  const switchingMentions: string[] = [];
  let switchingTurns = 0;
  const comparisonMentions: string[] = [];
  let comparisonTurns = 0;
  const uniqueValueMentions: string[] = [];

  const positionMap = { primary: 0, secondary: 0, alternative: 0 };

  // Portfolio Decision 관련 집계 맵
  const comparisonProductsMap: Record<string, { frequency: number, type: string, context: string }> = {};
  const lineupOverlapList: any[] = [];
  const switchingContextMap: { wouldSwitch: number, wouldNotSwitch: number, toWhat: any[], notSwitchReasons: Record<string, number> } = {
    wouldSwitch: 0,
    wouldNotSwitch: 0,
    toWhat: [],
    notSwitchReasons: {},
  };
  const switchingResistanceFactorsMap: Record<string, { frequency: number, strength: string }> = {};
  const positionDetailsMap: Record<string, { frequency: number, description: string, characteristics: string[] }> = {};
  const rolePerceptionMap: Record<string, number> = {};
  const usageContextMap: { when: Record<string, number>, frequency: Record<string, number> } = { when: {}, frequency: {} };
  let repurchaseIntent = 0;

  analysisDataList.forEach((data: any) => {
    if (data.position_turns) positionTurns += Number(data.position_turns);
    if (data.position_mentions && Array.isArray(data.position_mentions)) {
      positionMentions.push(...data.position_mentions);
    }
    if (data.switching_turns) switchingTurns += Number(data.switching_turns);
    if (data.switching_mentions && Array.isArray(data.switching_mentions)) {
      switchingMentions.push(...data.switching_mentions);
    }
    if (data.comparison_turns) comparisonTurns += Number(data.comparison_turns);
    if (data.comparison_mentions && Array.isArray(data.comparison_mentions)) {
      comparisonMentions.push(...data.comparison_mentions);
    }
    if (data.unique_value_mentions && Array.isArray(data.unique_value_mentions)) {
      uniqueValueMentions.push(...data.unique_value_mentions);
    }

    // positionMap 추출 (camelCase와 snake_case 모두 지원)
    const positionMapData = data.positionMap || data.position_map;
    if (positionMapData) {
      positionMap.primary += positionMapData.primary || 0;
      positionMap.secondary += positionMapData.secondary || 0;
      positionMap.alternative += positionMapData.alternative || 0;
    }

    // comparisonProducts 추출 (camelCase와 snake_case 모두 지원)
    const comparisonProducts = data.comparisonProducts || data.comparison_products;
    if (comparisonProducts && Array.isArray(comparisonProducts)) {
      comparisonProducts.forEach((comp: any) => {
        const product = comp.product || comp;
        const key = typeof product === 'string' ? product : JSON.stringify(product);
        if (!comparisonProductsMap[key]) {
          comparisonProductsMap[key] = {
            frequency: 0,
            type: comp.type || 'competitor',
            context: comp.context || '',
          };
        }
        comparisonProductsMap[key].frequency += comp.frequency || 1;
      });
    }

    // lineupOverlap 추출 (camelCase와 snake_case 모두 지원)
    const lineupOverlap = data.lineupOverlap || data.lineup_overlap;
    if (lineupOverlap && Array.isArray(lineupOverlap)) {
      lineupOverlapList.push(...lineupOverlap);
    }

    // switchingContext 추출 (camelCase와 snake_case 모두 지원)
    const switchingContext = data.switchingContext || data.switching_context;
    if (switchingContext) {
      switchingContextMap.wouldSwitch += switchingContext.wouldSwitch || switchingContext.would_switch || 0;
      switchingContextMap.wouldNotSwitch += switchingContext.wouldNotSwitch || switchingContext.would_not_switch || 0;
      const toWhat = switchingContext.toWhat || switchingContext.to_what;
      if (toWhat && Array.isArray(toWhat)) {
        switchingContextMap.toWhat.push(...toWhat);
      }
      const notSwitchReasons = switchingContext.notSwitchReasons || switchingContext.not_switch_reasons;
      if (notSwitchReasons && Array.isArray(notSwitchReasons)) {
        notSwitchReasons.forEach((reason: any) => {
          const reasonText = reason.reason || reason;
          switchingContextMap.notSwitchReasons[reasonText] = (switchingContextMap.notSwitchReasons[reasonText] || 0) + (reason.frequency || 1);
        });
      }
    }

    // switchingResistanceFactors 추출 (camelCase와 snake_case 모두 지원)
    const switchingResistanceFactors = data.switchingResistanceFactors || data.switching_resistance_factors;
    if (switchingResistanceFactors && Array.isArray(switchingResistanceFactors)) {
      switchingResistanceFactors.forEach((factor: any) => {
        const factorText = factor.factor || factor;
        const key = typeof factorText === 'string' ? factorText : JSON.stringify(factorText);
        if (!switchingResistanceFactorsMap[key]) {
          switchingResistanceFactorsMap[key] = {
            frequency: 0,
            strength: factor.strength || 'medium',
          };
        }
        switchingResistanceFactorsMap[key].frequency += factor.frequency || 1;
      });
    }

    // positionDetails 추출 (camelCase와 snake_case 모두 지원)
    const positionDetails = data.positionDetails || data.position_details;
    if (positionDetails && typeof positionDetails === 'object') {
      Object.entries(positionDetails).forEach(([position, details]: [string, any]) => {
        if (!positionDetailsMap[position]) {
          positionDetailsMap[position] = {
            frequency: 0,
            description: details.description || '',
            characteristics: [],
          };
        }
        positionDetailsMap[position].frequency += details.frequency || 1;
        if (details.characteristics && Array.isArray(details.characteristics)) {
          positionDetailsMap[position].characteristics.push(...details.characteristics);
        }
      });
    }

    // rolePerception 추출 (camelCase와 snake_case 모두 지원)
    const rolePerception = data.rolePerception || data.role_perception;
    if (rolePerception && typeof rolePerception === 'object') {
      Object.entries(rolePerception).forEach(([role, percentage]: [string, any]) => {
        rolePerceptionMap[role] = (rolePerceptionMap[role] || 0) + Number(percentage);
      });
    }

    // usageContext 추출 (camelCase와 snake_case 모두 지원)
    const usageContext = data.usageContext || data.usage_context;
    if (usageContext) {
      if (usageContext.when && typeof usageContext.when === 'object') {
        Object.entries(usageContext.when).forEach(([when, count]: [string, any]) => {
          usageContextMap.when[when] = (usageContextMap.when[when] || 0) + Number(count);
        });
      }
      if (usageContext.frequency && typeof usageContext.frequency === 'object') {
        Object.entries(usageContext.frequency).forEach(([freq, count]: [string, any]) => {
          usageContextMap.frequency[freq] = (usageContextMap.frequency[freq] || 0) + Number(count);
        });
      }
    }

    // repurchaseIntent 추출 (camelCase와 snake_case 모두 지원)
    const repurchaseIntentValue = data.repurchaseIntent || data.repurchase_intent;
    if (repurchaseIntentValue !== undefined && repurchaseIntentValue !== null) {
      repurchaseIntent += Number(repurchaseIntentValue);
    }
  });

  // positionMap 비율 계산 (실제 데이터가 있을 때만)
  const totalPosition = positionMap.primary + positionMap.secondary + positionMap.alternative;
  const positionMapPercentages = totalPosition > 0
    ? {
        primary: Math.round((positionMap.primary / totalPosition) * 100),
        secondary: Math.round((positionMap.secondary / totalPosition) * 100),
        alternative: Math.round((positionMap.alternative / totalPosition) * 100),
      }
    : null; // 실제 데이터가 없으면 null 반환

  // comparisonProducts 집계
  const totalComparisons = Object.values(comparisonProductsMap).reduce((sum, c) => sum + c.frequency, 0);
  const comparisonProducts = Object.entries(comparisonProductsMap).map(([product, data]) => ({
    product,
    type: data.type,
    frequency: data.frequency,
    percentage: totalComparisons > 0 ? Math.round((data.frequency / totalComparisons) * 100 * 10) / 10 : 0,
    context: data.context,
  })).sort((a, b) => b.frequency - a.frequency);

  // switchingContext 집계 (실제 데이터가 있을 때만)
  const totalSwitching = switchingContextMap.wouldSwitch + switchingContextMap.wouldNotSwitch;
  const switchingContext = (totalSwitching > 0 || switchingContextMap.toWhat.length > 0 || Object.keys(switchingContextMap.notSwitchReasons).length > 0)
    ? {
        wouldSwitch: totalSwitching > 0 ? Math.round((switchingContextMap.wouldSwitch / totalSwitching) * 100) : 0,
        wouldNotSwitch: totalSwitching > 0 ? Math.round((switchingContextMap.wouldNotSwitch / totalSwitching) * 100) : 0,
        toWhat: switchingContextMap.toWhat.filter((item: any) => item && (item.product || item)), // 유효한 항목만 필터링
        notSwitchReasons: Object.keys(switchingContextMap.notSwitchReasons).length > 0
          ? Object.entries(switchingContextMap.notSwitchReasons).map(([reason, frequency]) => ({
              reason,
              frequency,
              percentage: 0, // 필요시 계산
            })).sort((a, b) => b.frequency - a.frequency)
          : [],
      }
    : null;

  // switchingResistanceFactors 집계 (실제 데이터가 있을 때만)
  const switchingResistanceFactors = Object.keys(switchingResistanceFactorsMap).length > 0
    ? Object.entries(switchingResistanceFactorsMap).map(([factor, data]) => ({
        factor: factor.replace(/^"|"$/g, ''), // JSON 문자열인 경우 따옴표 제거
        frequency: data.frequency,
        percentage: 0, // 필요시 계산
        strength: data.strength,
      })).sort((a, b) => b.frequency - a.frequency)
    : [];

  // positionDetails 집계 (실제 데이터가 있을 때만)
  const positionDetails: Record<string, any> = {};
  Object.entries(positionDetailsMap).forEach(([position, data]) => {
    if (data.frequency > 0 || data.description || (data.characteristics && data.characteristics.length > 0)) {
      positionDetails[position] = {
        frequency: data.frequency,
        description: data.description,
        characteristics: Array.from(new Set(data.characteristics.filter((c: any) => c))), // 중복 제거 및 유효한 항목만
      };
    }
  });

  // rolePerception 비율 계산 (실제 데이터가 있을 때만)
  const totalRolePerception = Object.values(rolePerceptionMap).reduce((sum, v) => sum + v, 0);
  const rolePerception = totalRolePerception > 0
    ? Object.fromEntries(
        Object.entries(rolePerceptionMap).map(([role, value]) => [
          role,
          Math.round((value / totalRolePerception) * 100),
        ])
      )
    : null;

  // usageContext 확인 (실제 데이터가 있을 때만)
  const hasUsageContext = Object.keys(usageContextMap.when || {}).length > 0 || Object.keys(usageContextMap.frequency || {}).length > 0;

  // repurchaseIntent 평균 계산
  const avgRepurchaseIntent = analysisDataList.length > 0
    ? Math.round((repurchaseIntent / analysisDataList.length) * 10) / 10
    : 0;

  return {
    repurchaseIntent: avgRepurchaseIntent,
    positionMap: positionMapPercentages,
    comparisonProducts,
    lineupOverlap: lineupOverlapList.sort((a, b) => (b.overlapRate || 0) - (a.overlapRate || 0)),
    switchingContext,
    switchingResistanceFactors,
    positionDetails: Object.keys(positionDetails).length > 0 ? positionDetails : null,
    uniqueValue: uniqueValueMentions.length > 0
      ? uniqueValueMentions.map(value => ({
          value: typeof value === 'string' ? value : JSON.stringify(value),
          frequency: 1,
          uniqueness: 'medium' as const,
        }))
      : [],
    rolePerception,
    usageContext: hasUsageContext ? usageContextMap : null,
    // 실제 스키마 필드
    position_turns: positionTurns,
    position_mentions: positionMentions,
    switching_turns: switchingTurns,
    switching_mentions: switchingMentions,
    comparison_turns: comparisonTurns,
    comparison_mentions: comparisonMentions,
    unique_value_mentions: uniqueValueMentions,
  };
}

