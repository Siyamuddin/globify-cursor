import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { computeAudienceRecommendations } from '@/lib/segmentation/audience';
import { getAudienceRecommendationsForSurvey } from '@/lib/segmentation/audienceServer';

/**
 * POST /api/studio/reports/generate
 * Generate a report for a survey based on session analytics data
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();

    // Used to invalidate cached reports when report-content logic/copy changes
    const REPORT_CONTENT_VERSION = '2026-06-27-report-audience-fallback-v5';
    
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

    const body = await request.json();
    const { surveyId, purpose } = body;

    if (!surveyId || !purpose) {
      return NextResponse.json(
        { error: 'surveyId and purpose are required' },
        { status: 400 }
      );
    }

    if (!['product_decision', 'message_decision', 'portfolio_decision'].includes(purpose)) {
      return NextResponse.json(
        { error: 'Invalid purpose. Must be one of: product_decision, message_decision, portfolio_decision' },
        { status: 400 }
      );
    }

    // 설문지 소유권 확인
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id, name, purposes, domain')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (surveyError || !survey) {
      console.error('[REPORT GENERATE] Survey error:', surveyError);
      return NextResponse.json(
        { error: 'Survey not found or access denied' },
        { status: 404 }
      );
    }

    // 설문지의 purposes 배열에 요청한 purpose가 포함되어 있는지 확인
    const surveyPurposes = survey.purposes || [];
    if (!surveyPurposes.includes(purpose)) {
      return NextResponse.json(
        { error: `Purpose '${purpose}' is not available for this survey. Available purposes: ${surveyPurposes.join(', ')}` },
        { status: 400 }
      );
    }

    // Session Analytics 데이터 수집
    const { data: sessionAnalytics, error: analyticsError } = await supabase
      .from('session_analytics')
      .select('*')
      .eq('survey_id', surveyId)
      .eq('purpose', purpose)
      .order('analysis_timestamp', { ascending: false });

    if (analyticsError) {
      console.error('[REPORT GENERATE] Error fetching session analytics:', analyticsError);
      return NextResponse.json(
        { error: 'Failed to fetch analytics data', details: analyticsError.message },
        { status: 500 }
      );
    }

    if (!sessionAnalytics || sessionAnalytics.length === 0) {
      return NextResponse.json(
        { error: 'No analytics data available for this survey and purpose' },
        { status: 404 }
      );
    }

    // 리스폰스 개수 계산
    const analyzedSessionsCount = sessionAnalytics.length;

    // Total responses (for display/clarity; report generation still uses analyzed sessions)
    const { count: totalResponsesCount } = await supabase
      .from('responses')
      .select('*', { count: 'exact', head: true })
      .eq('survey_id', surveyId);

    // 기존 리포트 확인 (데이터 변경 감지)
    const { data: existingReport, error: existingReportError } = await supabase
      .from('reports')
      .select('*')
      .eq('survey_id', surveyId)
      .eq('purpose', purpose)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingReportError && existingReportError.code !== 'PGRST116') {
      console.error('[REPORT GENERATE] Error checking existing report:', existingReportError);
    }

    // 데이터 변경 없으면 기존 리포트 반환
    const existingVersion = (existingReport as any)?.report_content?._meta?.version;
    if (existingReport && existingReport.response_count === analyzedSessionsCount && existingVersion === REPORT_CONTENT_VERSION) {
      return NextResponse.json({
        report: existingReport.report_content,
        responseCount: existingReport.response_count,
        createdAt: existingReport.created_at,
        updatedAt: existingReport.updated_at,
        isCached: true,
      });
    }

    const sanitizeDoublePercents = (input: any): any => {
      if (typeof input === 'string') {
        return input.replace(/%%+/g, '%');
      }
      if (Array.isArray(input)) {
        return input.map(sanitizeDoublePercents);
      }
      if (input && typeof input === 'object') {
        const out: any = {};
        for (const [k, v] of Object.entries(input)) {
          out[k] = sanitizeDoublePercents(v);
        }
        return out;
      }
      return input;
    };

    const normalizeCountLanguage = (input: any, analyzedSessions: number): any => {
      // Fix common model mistakes where turns/other numbers are described as "responses/sessions".
      const replaceInString = (s: string) => {
        const n = String(analyzedSessions);
        return s
          // "out of 19 responses/sessions" -> "out of 3 responses"
          .replace(/\bout of\s+\d+\s+(responses|sessions)\b/gi, `out of ${n} $1`)
          // "of 19 total responses/sessions" -> "of 3 total responses"
          .replace(/\bof\s+\d+\s+total\s+(responses|sessions)\b/gi, `of ${n} total $1`)
          // "total of 19 responses/sessions" -> "total of 3 responses"
          .replace(/\btotal of\s+\d+\s+(responses|sessions)\b/gi, `total of ${n} $1`)
          // "across 19 sessions/responses" -> "across 3 sessions"
          .replace(/\bacross\s+\d+\s+(responses|sessions)\b/gi, `across ${n} $1`);
      };

      if (typeof input === 'string') return replaceInString(input);
      if (Array.isArray(input)) return input.map((v) => normalizeCountLanguage(v, analyzedSessions));
      if (input && typeof input === 'object') {
        const out: any = {};
        for (const [k, v] of Object.entries(input)) out[k] = normalizeCountLanguage(v, analyzedSessions);
        return out;
      }
      return input;
    };

    // GPT API로 리포트 생성
    const rawReportContent = await generateReportWithGPT(sessionAnalytics, purpose, survey.name);
    const reportContent = normalizeCountLanguage(
      sanitizeDoublePercents(rawReportContent),
      analyzedSessionsCount
    );

    // Attach content version metadata (safe, non-PII)
    reportContent._meta = {
      ...(reportContent._meta || {}),
      version: REPORT_CONTENT_VERSION,
      generatedAt: new Date().toISOString(),
      counts: {
        analyzedSessions: analyzedSessionsCount,
        totalResponses: totalResponsesCount || 0,
      },
    };

    // Guardrails: avoid "turns" being mistaken as "responses" inside the report body.
    // In our product vocabulary:
    // - "responses" == completed survey sessions analyzed (analyzedSessionsCount)
    // - "turns" == per-question answers within those sessions
    // The GPT output may confuse these, so we enforce key visible counts to match the UI.
    if (!reportContent.voiceDataHighlights || typeof reportContent.voiceDataHighlights !== 'object') {
      reportContent.voiceDataHighlights = {};
    }
    reportContent.voiceDataHighlights.totalResponses = analyzedSessionsCount;
    if (reportContent.evidence?.statisticalConfidence && typeof reportContent.evidence.statisticalConfidence === 'object') {
      reportContent.evidence.statisticalConfidence.sampleSize = analyzedSessionsCount;
    }
    
    // 차트 데이터를 리포트에 포함
    const dataSummary = summarizeAnalyticsData(sessionAnalytics, purpose);
    if (dataSummary.chartData) {
      reportContent.chartData = dataSummary.chartData;
    }

    // Audience & Targeting (decision-making signals, auto)
    try {
      // Use the same DB-driven fallback logic as Insights to avoid divergence
      const { completedCount: totalCompleted, recommendations } = await getAudienceRecommendationsForSurvey(supabase as any, surveyId, survey.domain);
      const audience = recommendations;
      reportContent.audience = {
        tier: audience.tier,
        snapshot: audience.snapshot,
        segments: audience.segments,
        icp: audience.icp,
        _meta: {
          totalCompleted,
          source: 'responses/response_turns (+survey_turns.collection_intent fallback)',
        },
      };
    } catch {
      // Best-effort: do not block report generation
    }

    // 리포트 저장 (기존 리포트가 있으면 업데이트, 없으면 생성)
    const reportData = {
      survey_id: surveyId,
      brand_id: brand.id,
      purpose,
      report_content: reportContent,
      response_count: analyzedSessionsCount,
    };

    let savedReport;
    if (existingReport) {
      // 기존 리포트 업데이트
      const { data, error: updateError } = await supabase
        .from('reports')
        .update(reportData)
        .eq('id', existingReport.id)
        .select()
        .single();

      if (updateError) {
        console.error('[REPORT GENERATE] Error updating report:', updateError);
        return NextResponse.json(
          { error: 'Failed to save report', details: updateError.message },
          { status: 500 }
        );
      }

      savedReport = data;
    } else {
      // 새 리포트 생성
      const { data, error: insertError } = await supabase
        .from('reports')
        .insert(reportData)
        .select()
        .single();

      if (insertError) {
        console.error('[REPORT GENERATE] Error creating report:', insertError);
        return NextResponse.json(
          { error: 'Failed to save report', details: insertError.message },
          { status: 500 }
        );
      }

      savedReport = data;
    }

    return NextResponse.json({
      report: savedReport.report_content,
      responseCount: savedReport.response_count,
      createdAt: savedReport.created_at,
      updatedAt: savedReport.updated_at,
      isCached: false,
    });
  } catch (error) {
    console.error('[REPORT GENERATE] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to generate report', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

/**
 * GPT API를 사용하여 리포트 생성
 */
async function generateReportWithGPT(
  sessionAnalytics: any[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision',
  surveyName: string
): Promise<any> {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY not configured');
  }

  // 데이터 요약 생성
  const dataSummary = summarizeAnalyticsData(sessionAnalytics, purpose);

  // 목적별 프롬프트 생성
  const prompt = generateReportPrompt(dataSummary, purpose, surveyName);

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
            content: 'You are an expert business analyst specializing in customer feedback analysis and decision-making support. Generate comprehensive, actionable reports based on survey data.',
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
      throw new Error(`GPT API error: ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const reportText = data.choices[0].message.content;
    
    // JSON 파싱
    const report = JSON.parse(reportText);
    
    return report;
  } catch (error) {
    console.error('[REPORT GENERATE] GPT API error:', error);
    // 실패 시 기본 리포트 반환
    return getDefaultReport(purpose);
  }
}

/**
 * Session Analytics 데이터 요약 (상세 버전 - 최대한 많은 인사이트 도출)
 */
function summarizeAnalyticsData(
  sessionAnalytics: any[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): any {
  const totalSessions = sessionAnalytics.length;
  const totalTurns = sessionAnalytics.reduce((sum, s) => sum + (s.total_turns || 0), 0);
  const averageTurns = totalSessions > 0 ? totalTurns / totalSessions : 0;

  // 목적별 집계
  const aggregated: any = {
    totalSessions,
    totalTurns,
    averageTurns,
    overallSentiment: aggregateOverallSentiment(sessionAnalytics),
    statisticalConfidence: aggregateStatisticalConfidence(sessionAnalytics),
    sentimentTrend: aggregateSentimentTrend(sessionAnalytics),
    _definitions: {
      responses: 'Completed survey sessions analyzed (equals totalSessions). Do NOT treat turns as responses.',
      turns: 'Per-question answers within those sessions (equals totalTurns).',
    },
  };

  // 목적별 특정 필드 집계
  if (purpose === 'product_decision') {
    aggregated.repurchaseIntent = aggregateRepurchaseIntent(sessionAnalytics);
    aggregated.complaints = aggregateComplaints(sessionAnalytics);
    aggregated.improvementRequests = aggregateImprovementRequests(sessionAnalytics);
    aggregated.complaintTypes = aggregateComplaintTypes(sessionAnalytics);
    aggregated.repurchaseDistribution = aggregateRepurchaseDistribution(sessionAnalytics);
    // 추가 분석
    aggregated.usageContext = aggregateUsageContext(sessionAnalytics);
    aggregated.efficacyPerception = aggregateEfficacyPerception(sessionAnalytics);
    aggregated.emotionalIntensity = aggregateEmotionalIntensity(sessionAnalytics);
    aggregated.keywords = aggregateKeywords(sessionAnalytics);
    aggregated.responsePatterns = analyzeResponsePatterns(sessionAnalytics);
  } else if (purpose === 'message_decision') {
    aggregated.expectations = aggregateExpectations(sessionAnalytics);
    aggregated.alignment = aggregateAlignment(sessionAnalytics);
    aggregated.expectationGaps = aggregateExpectationGaps(sessionAnalytics);
    // 추가 분석
    aggregated.customerLanguage = aggregateCustomerLanguage(sessionAnalytics);
    aggregated.marketingAlignment = aggregateMarketingAlignment(sessionAnalytics);
    aggregated.marketingMentions = aggregateMarketingMentions(sessionAnalytics);
    aggregated.preUseExpectations = aggregatePreUseExpectations(sessionAnalytics);
    aggregated.actualImpressions = aggregateActualImpressions(sessionAnalytics);
    aggregated.positiveReactions = aggregatePositiveReactions(sessionAnalytics);
    aggregated.keywords = aggregateKeywords(sessionAnalytics);
    aggregated.responsePatterns = analyzeResponsePatterns(sessionAnalytics);
  } else if (purpose === 'portfolio_decision') {
    aggregated.position = aggregatePosition(sessionAnalytics);
    aggregated.switching = aggregateSwitching(sessionAnalytics);
    aggregated.comparison = aggregateComparison(sessionAnalytics);
    // 추가 분석
    aggregated.competitivePosition = aggregateCompetitivePosition(sessionAnalytics);
    aggregated.switchingResistance = aggregateSwitchingResistance(sessionAnalytics);
    aggregated.portfolioUsageContext = aggregatePortfolioUsageContext(sessionAnalytics);
    aggregated.uniqueValue = aggregateUniqueValue(sessionAnalytics);
    aggregated.switchingResistanceMentions = aggregateSwitchingResistanceMentions(sessionAnalytics);
    aggregated.keywords = aggregateKeywords(sessionAnalytics);
    aggregated.responsePatterns = analyzeResponsePatterns(sessionAnalytics);
  }

  // 모든 목적에 공통으로 적용되는 추가 분석
  aggregated.responseQuality = analyzeResponseQuality(sessionAnalytics);
  aggregated.temporalPatterns = analyzeTemporalPatterns(sessionAnalytics);
  aggregated.correlationAnalysis = analyzeCorrelations(sessionAnalytics, purpose);

  // 차트 데이터 생성
  aggregated.chartData = generateChartData(sessionAnalytics, purpose, aggregated);

  // 고객 응답 텍스트 샘플 수집
  aggregated.customerQuotes = collectCustomerQuotes(sessionAnalytics, purpose);

  return aggregated;
}

/**
 * Normalize turn intent keys for report generation, especially for Message Decision.
 * - Prefer collection_intent, fall back to question_intent
 * - Normalize spaces to underscores
 * - Apply minimal aliases so report aggregation matches the survey intent taxonomy
 */
function getNormalizedTurnIntent(turn: any): string {
  const raw = (turn?.collection_intent || turn?.question_intent || '').toString().trim();
  if (!raw) return '';
  const key = raw.replace(/\s+/g, '_').toLowerCase();

  // Aliases
  if (key === 'pre_use_expectation') return 'expectation';
  if (key === 'message_alignment') return 'alignment';
  // Portfolio Decision aliases
  if (key === 'portfolio_position') return 'position';
  if (key === 'comparison_products') return 'comparison';
  if (key === 'switching_intent') return 'switching';
  return key;
}

/**
 * 고객 응답 텍스트 샘플 수집
 */
function collectCustomerQuotes(
  sessionAnalytics: any[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): any[] {
  const quotes: any[] = [];
  const intentMap: Record<string, Record<string, string>> = {
    product_decision: {
      complaint: 'complaint',
      improvement_request: 'suggestion',
      repurchase_intent: 'feedback',
    },
    message_decision: {
      customer_language: 'customer_language',
      expectation: 'expectation',
      expectation_gap: 'gap',
      alignment: 'alignment',
      marketing_mentions: 'marketing_mentions',
      actual_impression: 'actual_impression',
      positive_reactions: 'positive_reactions',
    },
    portfolio_decision: {
      position: 'position',
      switching: 'switching',
      comparison: 'comparison',
      usage_context: 'usage_context',
      switching_resistance: 'switching_resistance',
      unique_value: 'unique_value',
    },
  };

  const relevantIntents = Object.keys(intentMap[purpose] || {});

  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (turn.answer_text && intent && relevantIntents.includes(intent)) {
          // 감정 분석
          let sentiment = 'neutral';
          if (turn.sentiment) {
            sentiment = turn.sentiment.toLowerCase();
          } else if (turn.sentiment_score) {
            if (turn.sentiment_score > 0.6) sentiment = 'positive';
            else if (turn.sentiment_score < 0.4) sentiment = 'negative';
          }

          quotes.push({
            quote: turn.answer_text.substring(0, 200), // 최대 200자
            category: intentMap[purpose][intent] || intent,
            sentiment: sentiment,
            intent,
          });
        }
      });
    }
  });

  // 다양한 카테고리와 감정을 포함하도록 샘플링
  const sampledQuotes: any[] = [];
  const categoryMap: Record<string, any[]> = {};

  quotes.forEach(q => {
    const key = `${q.category}_${q.sentiment}`;
    if (!categoryMap[key]) categoryMap[key] = [];
    categoryMap[key].push(q);
  });

  // 각 카테고리-감정 조합에서 최대 2개씩 선택
  Object.values(categoryMap).forEach(categoryQuotes => {
    sampledQuotes.push(...categoryQuotes.slice(0, 2));
  });

  return sampledQuotes.slice(0, 10); // 최대 10개
}

/**
 * 감정 트렌드 집계
 */
function aggregateSentimentTrend(sessionAnalytics: any[]): any {
  const trends = sessionAnalytics
    .map(s => s.sentiment_trend)
    .filter(Boolean);

  if (trends.length === 0) return null;

  const avgEarly = trends.reduce((sum, t) => sum + (t.early_average || 0), 0) / trends.length;
  const avgLate = trends.reduce((sum, t) => sum + (t.late_average || 0), 0) / trends.length;
  const change = avgLate - avgEarly;

  return {
    earlyAverage: avgEarly,
    lateAverage: avgLate,
    change: change,
    trend: change > 0.1 ? 'improving' : change < -0.1 ? 'declining' : 'stable',
  };
}

/**
 * 불만 유형 집계 (Product Decision)
 */
function aggregateComplaintTypes(sessionAnalytics: any[]): any {
  const complaintTypes: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.complaint_types) {
      Object.entries(s.analysis_data.complaint_types).forEach(([type, count]) => {
        complaintTypes[type] = (complaintTypes[type] || 0) + (count as number);
      });
    }
  });

  return complaintTypes;
}

/**
 * 재구매 의도 워드클라우드 데이터 생성 (Product Decision)
 * 텍스트 응답에서 키워드를 추출하여 워드클라우드 형태로 제공
 */
function aggregateRepurchaseDistribution(sessionAnalytics: any[]): any {
  const wordMap: Record<string, number> = {};
  const allResponses: string[] = [];

  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        if (turn.collection_intent === 'repurchase_intent' && turn.answer_text) {
          const text = turn.answer_text.toLowerCase();
          allResponses.push(turn.answer_text);
          
          // 재구매 의도 관련 키워드 추출
          const repurchaseKeywords = [
            'definitely', 'absolutely', 'for sure', 'certainly', 'always', 'yes', 'yeah', 'yep', 'sure',
            'probably', 'likely', 'maybe', 'perhaps', 'might', 'possibly', 'could',
            'probably not', 'likely not', 'doubt', 'unlikely', 'no', 'nope', 'never', 'wouldn\'t', 'won\'t',
            'buy again', 'repurchase', 'would buy', 'will buy', 'would get', 'will get',
            'love it', 'like it', 'enjoy', 'satisfied', 'happy', 'pleased',
            'not sure', 'not certain', 'hesitate', 'think about', 'consider'
          ];
          
          // 키워드 매칭 및 빈도 계산
          repurchaseKeywords.forEach(keyword => {
            if (text.includes(keyword)) {
              wordMap[keyword] = (wordMap[keyword] || 0) + 1;
            }
          });
          
          // 일반적인 단어도 추출 (2-15자, 불용어 제외)
          const words = text.match(/\b[a-z]{2,15}\b/g) || [];
          const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'her', 'its', 'our', 'their']);
          
          words.forEach((word: string) => {
            if (!stopWords.has(word) && word.length >= 2) {
              wordMap[word] = (wordMap[word] || 0) + 1;
            }
          });
        }
      });
    }
  });

  // 상위 키워드 정렬 (최소 2회 이상 언급된 것만)
  const topWords = Object.entries(wordMap)
    .filter(([, count]) => count >= 2)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 30)
    .map(([word, count]) => ({
      word: word.charAt(0).toUpperCase() + word.slice(1),
      count,
      name: word,
    }));

  return {
    words: topWords,
    totalResponses: allResponses.length,
    uniqueWords: Object.keys(wordMap).length,
  };
}

/**
 * 차트 데이터 생성 (목적별로 다양한 차트 생성)
 */
function generateChartData(
  sessionAnalytics: any[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision',
  aggregated: any
): any {
  const charts: any = {};

  // Sentiment distribution should be session-based (not turn-based) to avoid negative/over-100% artifacts.
  // We derive a single sentiment label per session from overall_sentiment counts when available.
  const sessionSentimentCounts = (() => {
    let positive = 0;
    let negative = 0;
    let neutral = 0;
    for (const s of sessionAnalytics || []) {
      const os = s?.overall_sentiment;
      const pos = typeof os?.positive_count === 'number' ? os.positive_count : 0;
      const neg = typeof os?.negative_count === 'number' ? os.negative_count : 0;
      if (pos === 0 && neg === 0) {
        neutral++;
      } else if (pos > neg) {
        positive++;
      } else if (neg > pos) {
        negative++;
      } else {
        neutral++;
      }
    }
    return { positive, negative, neutral };
  })();

  if (purpose === 'product_decision') {
    // 재구매 의도 워드클라우드 (텍스트 응답 기반)
    if (aggregated.repurchaseDistribution && aggregated.repurchaseDistribution.words) {
      charts.repurchaseDistribution = aggregated.repurchaseDistribution.words;
    } else if (aggregated.repurchaseIntent && aggregated.repurchaseIntent.distribution) {
      // 숫자 기반 분포가 있는 경우 (fallback)
      charts.repurchaseDistribution = Object.entries(aggregated.repurchaseIntent.distribution).map(([range, count]) => ({
        word: `Score ${range}`,
        count,
        name: range,
      }));
    }

    // 불만 유형 차트
    if (aggregated.complaintTypes) {
      charts.complaintTypes = Object.entries(aggregated.complaintTypes)
        .sort(([, a], [, b]) => (b as number) - (a as number))
        .slice(0, 10)
        .map(([type, count]) => ({
          type: type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' '),
          count,
          name: type,
        }));
    }

    // 감정 분포 차트 (session-based)
    charts.sentimentDistribution = [
      { sentiment: 'Positive', count: sessionSentimentCounts.positive, name: 'Positive' },
      { sentiment: 'Negative', count: sessionSentimentCounts.negative, name: 'Negative' },
      { sentiment: 'Neutral', count: sessionSentimentCounts.neutral, name: 'Neutral' },
    ];

    // 사용 맥락 차트
    if (aggregated.usageContext && aggregated.usageContext.when) {
      charts.usageContext = Object.entries(aggregated.usageContext.when)
        .sort(([, a], [, b]) => (b as number) - (a as number))
        .slice(0, 8)
        .map(([when, count]) => ({
          when: when.charAt(0).toUpperCase() + when.slice(1),
          count,
          name: when,
        }));
    }

    // 효능 인식 차트
    if (aggregated.efficacyPerception) {
      charts.efficacyPerception = [
        { category: 'Has Effect', count: aggregated.efficacyPerception.hasEffect || 0, name: 'Has Effect' },
        { category: 'No Effect', count: aggregated.efficacyPerception.noEffect || 0, name: 'No Effect' },
      ];
    }

    // 감정 강도 차트
    if (aggregated.emotionalIntensity) {
      charts.emotionalIntensity = Object.entries(aggregated.emotionalIntensity).map(([level, count]) => ({
        level: level.charAt(0).toUpperCase() + level.slice(1),
        count,
        name: level,
      }));
    }
  } else if (purpose === 'message_decision') {
    // 기대치 vs 실제 차트
    if (aggregated.expectationGaps) {
      charts.expectationGaps = [
        { category: 'Met Expectations', count: aggregated.expectationGaps.met || 0, name: 'Met' },
        { category: 'Exceeded Expectations', count: aggregated.expectationGaps.exceeded || 0, name: 'Exceeded' },
        { category: 'Below Expectations', count: aggregated.expectationGaps.below || 0, name: 'Below' },
      ];
    }

    // 감정 분포 차트 (session-based)
    charts.sentimentDistribution = [
      { sentiment: 'Positive', count: sessionSentimentCounts.positive, name: 'Positive' },
      { sentiment: 'Negative', count: sessionSentimentCounts.negative, name: 'Negative' },
      { sentiment: 'Neutral', count: sessionSentimentCounts.neutral, name: 'Neutral' },
    ];
  } else if (purpose === 'portfolio_decision') {
    // 포지셔닝 차트
    if (aggregated.competitivePosition) {
      charts.competitivePosition = Object.entries(aggregated.competitivePosition)
        .sort(([, a], [, b]) => (b as number) - (a as number))
        .slice(0, 8)
        .map(([position, count]) => ({
          position: position.charAt(0).toUpperCase() + position.slice(1).replace(/_/g, ' '),
          count,
          name: position,
        }));
    }

    // 감정 분포 차트 (session-based)
    charts.sentimentDistribution = [
      { sentiment: 'Positive', count: sessionSentimentCounts.positive, name: 'Positive' },
      { sentiment: 'Negative', count: sessionSentimentCounts.negative, name: 'Negative' },
      { sentiment: 'Neutral', count: sessionSentimentCounts.neutral, name: 'Neutral' },
    ];
  }

  // 감정 트렌드 차트 (모든 목적)
  if (aggregated.sentimentTrend) {
    charts.sentimentTrend = [
      { phase: 'Early', score: aggregated.sentimentTrend.earlyAverage, name: 'Early' },
      { phase: 'Late', score: aggregated.sentimentTrend.lateAverage, name: 'Late' },
    ];
  }

  // 키워드 워드클라우드 데이터 (상위 20개)
  if (aggregated.keywords && aggregated.keywords.topKeywords) {
    charts.topKeywords = aggregated.keywords.topKeywords.slice(0, 20).map((kw: any) => ({
      keyword: kw.word,
      count: kw.count,
      name: kw.word,
    }));
  }

  return charts;
}

/**
 * 사용 맥락 집계 (Product Decision)
 */
function aggregateUsageContext(sessionAnalytics: any[]): any {
  const whenMap: Record<string, number> = {};
  const whyMap: Record<string, number> = {};
  const situationMap: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.usage_context) {
      const uc = s.analysis_data.usage_context;
      if (uc.when) {
        Object.entries(uc.when).forEach(([key, value]) => {
          whenMap[key] = (whenMap[key] || 0) + (value as number);
        });
      }
      if (uc.why) {
        Object.entries(uc.why).forEach(([key, value]) => {
          whyMap[key] = (whyMap[key] || 0) + (value as number);
        });
      }
      if (uc.situation) {
        Object.entries(uc.situation).forEach(([key, value]) => {
          situationMap[key] = (situationMap[key] || 0) + (value as number);
        });
      }
    }
  });

  return {
    when: whenMap,
    why: whyMap,
    situation: situationMap,
  };
}

/**
 * 효능 인식 집계 (Product Decision)
 */
function aggregateEfficacyPerception(sessionAnalytics: any[]): any {
  let hasEffect = 0;
  let noEffect = 0;
  const intensityMap: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.perceived_efficacy) {
      const pe = s.analysis_data.perceived_efficacy;
      if (pe.has_effect) hasEffect++;
      else noEffect++;
      if (pe.intensity) {
        Object.entries(pe.intensity).forEach(([key, value]) => {
          intensityMap[key] = (intensityMap[key] || 0) + (value as number);
        });
      }
    }
  });

  return {
    hasEffect,
    noEffect,
    intensity: intensityMap,
  };
}

/**
 * 감정 강도 집계
 */
function aggregateEmotionalIntensity(sessionAnalytics: any[]): any {
  const intensityMap: Record<string, number> = { low: 0, medium: 0, high: 0 };

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.emotional_intensity) {
      const ei = s.analysis_data.emotional_intensity;
      if (ei.low) intensityMap.low += ei.low;
      if (ei.medium) intensityMap.medium += ei.medium;
      if (ei.high) intensityMap.high += ei.high;
    }
  });

  return intensityMap;
}

/**
 * 키워드 집계 (모든 응답에서)
 */
function aggregateKeywords(sessionAnalytics: any[]): any {
  const keywordMap: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    // overall_sentiment의 키워드
    if (s.overall_sentiment) {
      (s.overall_sentiment.positive_keywords || []).forEach((kw: string) => {
        keywordMap[kw.toLowerCase()] = (keywordMap[kw.toLowerCase()] || 0) + 1;
      });
      (s.overall_sentiment.negative_keywords || []).forEach((kw: string) => {
        keywordMap[kw.toLowerCase()] = (keywordMap[kw.toLowerCase()] || 0) + 1;
      });
    }

    // turns_analysis에서 키워드 추출
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        if (turn.answer_text) {
          // 간단한 키워드 추출 (2글자 이상 단어)
          const words = turn.answer_text.toLowerCase().match(/\b[a-z]{2,}\b/g) || [];
          words.forEach((word: string) => {
            if (word.length >= 2 && word.length <= 15) {
              keywordMap[word] = (keywordMap[word] || 0) + 1;
            }
          });
        }
      });
    }
  });

  // 상위 키워드 정렬
  const topKeywords = Object.entries(keywordMap)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 50)
    .map(([word, count]) => ({ word, count }));

  return {
    topKeywords,
    totalUniqueKeywords: Object.keys(keywordMap).length,
  };
}

/**
 * 응답 패턴 분석
 */
function analyzeResponsePatterns(sessionAnalytics: any[]): any {
  const patterns: any = {
    averageResponseLength: 0,
    detailedResponses: 0,
    briefResponses: 0,
    questionTypesDistribution: {} as Record<string, number>,
  };

  let totalLength = 0;
  let totalResponses = 0;

  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        if (turn.answer_text) {
          const length = turn.answer_text.length;
          totalLength += length;
          totalResponses++;
          
          if (length > 100) patterns.detailedResponses++;
          else if (length < 30) patterns.briefResponses++;

          if (turn.collection_intent) {
            patterns.questionTypesDistribution[turn.collection_intent] = 
              (patterns.questionTypesDistribution[turn.collection_intent] || 0) + 1;
          }
        }
      });
    }
  });

  patterns.averageResponseLength = totalResponses > 0 ? Math.round(totalLength / totalResponses) : 0;

  return patterns;
}

/**
 * 응답 품질 분석
 */
function analyzeResponseQuality(sessionAnalytics: any[]): any {
  let totalTurns = 0;
  let totalSessions = sessionAnalytics.length;
  let sessionsWithDetailedResponses = 0;

  sessionAnalytics.forEach(s => {
    totalTurns += s.total_turns || 0;
    if (s.total_turns && s.total_turns >= 5) {
      sessionsWithDetailedResponses++;
    }
  });

  return {
    averageTurnsPerSession: totalSessions > 0 ? (totalTurns / totalSessions).toFixed(1) : 0,
    detailedResponseRate: totalSessions > 0 ? ((sessionsWithDetailedResponses / totalSessions) * 100).toFixed(1) : 0,
    totalTurns,
  };
}

/**
 * 시간적 패턴 분석
 */
function analyzeTemporalPatterns(sessionAnalytics: any[]): any {
  const patterns: any = {
    byHour: {} as Record<number, number>,
    byDay: {} as Record<string, number>,
  };

  sessionAnalytics.forEach(s => {
    if (s.analysis_timestamp) {
      const date = new Date(s.analysis_timestamp);
      const hour = date.getHours();
      const day = date.toLocaleDateString('en-US', { weekday: 'short' });
      
      patterns.byHour[hour] = (patterns.byHour[hour] || 0) + 1;
      patterns.byDay[day] = (patterns.byDay[day] || 0) + 1;
    }
  });

  return patterns;
}

/**
 * 상관관계 분석
 */
function analyzeCorrelations(
  sessionAnalytics: any[],
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'
): any {
  const correlations: any = {};

  if (purpose === 'product_decision') {
    // 재구매 의도와 불만의 상관관계
    const repurchaseComplaintPairs: Array<{ repurchase: number; complaints: number }> = [];
    
    sessionAnalytics.forEach(s => {
      let repurchaseScore: number | null = null;
      let complaintCount = 0;

      if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
        s.turns_analysis.forEach((turn: any) => {
          if (turn.collection_intent === 'repurchase_intent' && turn.numeric_value !== null) {
            repurchaseScore = turn.numeric_value;
          }
          if (turn.collection_intent === 'complaint_elements') {
            complaintCount++;
          }
        });
      }

      if (repurchaseScore !== null) {
        repurchaseComplaintPairs.push({ repurchase: repurchaseScore, complaints: complaintCount });
      }
    });

    if (repurchaseComplaintPairs.length > 0) {
      const avgRepurchaseWithComplaints = repurchaseComplaintPairs
        .filter(p => p.complaints > 0)
        .reduce((sum, p) => sum + p.repurchase, 0) / Math.max(1, repurchaseComplaintPairs.filter(p => p.complaints > 0).length);
      
      const avgRepurchaseWithoutComplaints = repurchaseComplaintPairs
        .filter(p => p.complaints === 0)
        .reduce((sum, p) => sum + p.repurchase, 0) / Math.max(1, repurchaseComplaintPairs.filter(p => p.complaints === 0).length);

      correlations.repurchaseVsComplaints = {
        withComplaints: avgRepurchaseWithComplaints.toFixed(1),
        withoutComplaints: avgRepurchaseWithoutComplaints.toFixed(1),
        impact: (avgRepurchaseWithoutComplaints - avgRepurchaseWithComplaints).toFixed(1),
      };
    }
  }

  return correlations;
}

/**
 * 고객 언어 집계 (Message Decision)
 */
function aggregateCustomerLanguage(sessionAnalytics: any[]): any {
  const languagePatterns: string[] = [];
  const uniquePhrases: Set<string> = new Set();

  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'customer_language' && turn.answer_text) {
          languagePatterns.push(turn.answer_text);
          // 짧은 구문 추출
          const phrases = turn.answer_text.split(/[.!?]/).filter((p: string) => p.trim().length > 10 && p.trim().length < 100);
          phrases.forEach((p: string) => uniquePhrases.add(p.trim()));
        }
      });
    }
  });

  return {
    totalPatterns: languagePatterns.length,
    uniquePhrases: Array.from(uniquePhrases).slice(0, 20),
    samplePatterns: languagePatterns.slice(0, 10),
  };
}

/**
 * Message Decision: marketing mentions (what messages they remember)
 */
function aggregateMarketingMentions(sessionAnalytics: any[]): any {
  const mentions: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'marketing_mentions' && turn.answer_text) {
          mentions.push(turn.answer_text);
        }
      });
    }
  });
  return {
    totalMentions: mentions.length,
    sampleMentions: mentions.slice(0, 10),
  };
}

function aggregatePreUseExpectations(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const raw = (turn?.collection_intent || turn?.question_intent || '').toString().trim();
        const key = raw.replace(/\s+/g, '_').toLowerCase();
        if (key === 'pre_use_expectation' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

function aggregateActualImpressions(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'actual_impression' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

function aggregatePositiveReactions(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'positive_reactions' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

/**
 * 마케팅 정렬 집계 (Message Decision)
 */
function aggregateMarketingAlignment(sessionAnalytics: any[]): any {
  const alignmentScores: number[] = [];
  let aligned = 0;
  let misaligned = 0;

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.marketing_alignment) {
      const ma = s.analysis_data.marketing_alignment;
      if (ma.alignment_score !== undefined) {
        alignmentScores.push(ma.alignment_score);
        if (ma.alignment_score >= 0.7) aligned++;
        else if (ma.alignment_score < 0.4) misaligned++;
      }
    }
  });

  return {
    averageAlignment: alignmentScores.length > 0 
      ? (alignmentScores.reduce((a, b) => a + b, 0) / alignmentScores.length).toFixed(2)
      : null,
    alignedCount: aligned,
    misalignedCount: misaligned,
    totalAssessments: alignmentScores.length,
  };
}

/**
 * 경쟁적 포지셔닝 집계 (Portfolio Decision)
 */
function aggregateCompetitivePosition(sessionAnalytics: any[]): any {
  const positionMap: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.position_map) {
      Object.entries(s.analysis_data.position_map).forEach(([position, count]) => {
        positionMap[position] = (positionMap[position] || 0) + (count as number);
      });
    }
  });

  return positionMap;
}

/**
 * 전환 저항 집계 (Portfolio Decision)
 */
function aggregateSwitchingResistance(sessionAnalytics: any[]): any {
  let highResistance = 0;
  let lowResistance = 0;
  const resistanceFactors: Record<string, number> = {};

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.switching_resistance) {
      const sr = s.analysis_data.switching_resistance;
      if (sr.resistance_level === 'high') highResistance++;
      else if (sr.resistance_level === 'low') lowResistance++;
      
      if (sr.factors) {
        Object.entries(sr.factors).forEach(([factor, count]) => {
          resistanceFactors[factor] = (resistanceFactors[factor] || 0) + (count as number);
        });
      }
    }
  });

  return {
    highResistance,
    lowResistance,
    resistanceFactors,
  };
}

/**
 * 전체 감정 집계
 */
function aggregateOverallSentiment(sessionAnalytics: any[]): any {
  const sentiments = sessionAnalytics
    .map(s => s.overall_sentiment)
    .filter(Boolean);

  if (sentiments.length === 0) return null;

  const avgScore = sentiments.reduce((sum, s) => sum + (s.average_score || 0), 0) / sentiments.length;
  const totalPositive = sentiments.reduce((sum, s) => sum + (s.positive_count || 0), 0);
  const totalNegative = sentiments.reduce((sum, s) => sum + (s.negative_count || 0), 0);

  return {
    averageScore: avgScore,
    positiveCount: totalPositive,
    negativeCount: totalNegative,
    sentimentRatio: totalPositive + totalNegative > 0
      ? (totalPositive / (totalPositive + totalNegative)) * 100
      : 0,
  };
}

/**
 * 통계적 신뢰도 집계
 */
function aggregateStatisticalConfidence(sessionAnalytics: any[]): any {
  const confidences = sessionAnalytics
    .map(s => s.statistical_confidence)
    .filter(Boolean);

  if (confidences.length === 0) return null;

  const avgConfidenceScore = confidences.reduce((sum, c) => sum + (c.confidence_score || 0), 0) / confidences.length;
  const avgSampleSize = confidences.reduce((sum, c) => sum + (c.sample_size || 0), 0) / confidences.length;

  return {
    confidenceScore: avgConfidenceScore,
    confidenceLevel: getConfidenceLevel(avgConfidenceScore),
    reliable: avgConfidenceScore >= 0.5,
    sampleSize: Math.round(avgSampleSize),
  };
}

/**
 * 텍스트에서 재구매 의도 점수 추출 (0-10 스케일)
 */
function extractRepurchaseIntentFromText(text: string): number | null {
  if (!text) return null;
  
  const lowerText = text.toLowerCase();
  
  // 명확한 긍정 표현 (9-10점)
  if (lowerText.match(/\b(definitely|absolutely|for sure|certainly|always|100%|always will)\b/)) {
    return 9.5;
  }
  
  // 강한 긍정 표현 (8-9점)
  if (lowerText.match(/\b(yes,? i would|yes definitely|yes absolutely|definitely would|would definitely|would buy again|will buy again|will repurchase|would repurchase)\b/)) {
    return 8.5;
  }
  
  // 긍정 표현 (7-8점)
  if (lowerText.match(/\b(yes|yeah|yep|sure|probably would|likely would|would probably|probably will|likely will|would buy|will buy)\b/)) {
    return 7.5;
  }
  
  // 중립적 긍정 (5-7점)
  if (lowerText.match(/\b(maybe|perhaps|might|possibly|could|might consider|maybe would|perhaps would)\b/)) {
    return 6;
  }
  
  // 부정적 표현 (2-4점)
  if (lowerText.match(/\b(probably not|likely not|probably wouldn't|likely wouldn't|probably won't|likely won't|doubt|unlikely)\b/)) {
    return 3;
  }
  
  // 강한 부정 표현 (0-2점)
  if (lowerText.match(/\b(no|nope|definitely not|absolutely not|never|wouldn't|won't|will not|would not|no way|not at all)\b/)) {
    return 1;
  }
  
  // 숫자 직접 언급 (0-10)
  const numberMatch = lowerText.match(/\b([0-9]|ten)\b/);
  if (numberMatch) {
    const num = numberMatch[1] === 'ten' ? 10 : parseInt(numberMatch[1]);
    if (num >= 0 && num <= 10) {
      return num;
    }
  }
  
  return null;
}

/**
 * 재구매 의도 집계 (Product Decision) - 숫자와 텍스트 모두 지원
 */
function aggregateRepurchaseIntent(sessionAnalytics: any[]): any {
  // turns_analysis에서 repurchase_intent 값 추출
  const intents: number[] = [];
  const textResponses: string[] = [];
  
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        if (turn.collection_intent === 'repurchase_intent') {
          // 숫자 값이 있으면 사용
          if (turn.numeric_value !== null && turn.numeric_value !== undefined) {
            intents.push(turn.numeric_value);
          } 
          // 숫자 값이 없으면 텍스트에서 추출 시도
          else if (turn.answer_text) {
            textResponses.push(turn.answer_text);
            const extractedScore = extractRepurchaseIntentFromText(turn.answer_text);
            if (extractedScore !== null) {
              intents.push(extractedScore);
            }
          }
        }
      });
    }
  });

  if (intents.length === 0) {
    // 텍스트 응답이 있지만 의도를 추출하지 못한 경우
    if (textResponses.length > 0) {
      return {
        average: null,
        highIntentCount: 0,
        lowIntentCount: 0,
        totalResponses: textResponses.length,
        textOnlyResponses: textResponses.length,
        note: 'Text responses found but repurchase intent could not be quantified. Review text responses manually.',
      };
    }
    return null;
  }

  const avgIntent = intents.reduce((sum, i) => sum + i, 0) / intents.length;
  const highIntent = intents.filter(i => i >= 7).length;
  const lowIntent = intents.filter(i => i <= 3).length;
  const textExtractedCount = textResponses.length;

  return {
    average: Math.round(avgIntent * 10) / 10,
    highIntentCount: highIntent,
    lowIntentCount: lowIntent,
    totalResponses: intents.length,
    textExtractedCount: textExtractedCount,
    distribution: {
      '0-3': intents.filter(i => i >= 0 && i <= 3).length,
      '4-6': intents.filter(i => i >= 4 && i <= 6).length,
      '7-8': intents.filter(i => i >= 7 && i <= 8).length,
      '9-10': intents.filter(i => i >= 9 && i <= 10).length,
    },
  };
}

/**
 * 불만 사항 집계 (Product Decision)
 */
function aggregateComplaints(sessionAnalytics: any[]): any {
  const complaintTypes: Record<string, number> = {};
  let totalComplaints = 0;

  sessionAnalytics.forEach(s => {
    if (s.analysis_data && s.analysis_data.complaint_types) {
      Object.entries(s.analysis_data.complaint_types).forEach(([type, count]) => {
        complaintTypes[type] = (complaintTypes[type] || 0) + (count as number);
        totalComplaints += count as number;
      });
    }
  });

  return {
    complaintTypes,
    totalComplaints,
  };
}

/**
 * 개선 요청 집계 (Product Decision)
 */
function aggregateImprovementRequests(sessionAnalytics: any[]): any {
  const requests: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        if (turn.collection_intent === 'improvement_request' && turn.answer_text) {
          requests.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalRequests: requests.length,
    sampleRequests: requests.slice(0, 10), // 샘플 10개
  };
}

/**
 * 기대치 집계 (Message Decision)
 */
function aggregateExpectations(sessionAnalytics: any[]): any {
  const expectations: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'expectation' && turn.answer_text) {
          expectations.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalExpectations: expectations.length,
    sampleExpectations: expectations.slice(0, 10),
  };
}

/**
 * 정렬 집계 (Message Decision)
 */
function aggregateAlignment(sessionAnalytics: any[]): any {
  const alignments: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'alignment' && turn.answer_text) {
          alignments.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalAlignments: alignments.length,
    sampleAlignments: alignments.slice(0, 10),
  };
}

/**
 * 기대치 차이 집계 (Message Decision)
 */
function aggregateExpectationGaps(sessionAnalytics: any[]): any {
  const gaps: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'expectation_gap' && turn.answer_text) {
          gaps.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalGaps: gaps.length,
    sampleGaps: gaps.slice(0, 10),
  };
}

/**
 * 포지셔닝 집계 (Portfolio Decision)
 */
function aggregatePosition(sessionAnalytics: any[]): any {
  const positions: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'position' && turn.answer_text) {
          positions.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalPositions: positions.length,
    samplePositions: positions.slice(0, 10),
  };
}

/**
 * 전환 집계 (Portfolio Decision)
 */
function aggregateSwitching(sessionAnalytics: any[]): any {
  const switching: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'switching' && turn.answer_text) {
          switching.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalSwitching: switching.length,
    sampleSwitching: switching.slice(0, 10),
  };
}

/**
 * 비교 집계 (Portfolio Decision)
 */
function aggregateComparison(sessionAnalytics: any[]): any {
  const comparisons: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'comparison' && turn.answer_text) {
          comparisons.push(turn.answer_text);
        }
      });
    }
  });

  return {
    totalComparisons: comparisons.length,
    sampleComparisons: comparisons.slice(0, 10),
  };
}

function aggregatePortfolioUsageContext(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'usage_context' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

function aggregateUniqueValue(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'unique_value' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

function aggregateSwitchingResistanceMentions(sessionAnalytics: any[]): any {
  const items: string[] = [];
  sessionAnalytics.forEach(s => {
    if (s.turns_analysis && Array.isArray(s.turns_analysis)) {
      s.turns_analysis.forEach((turn: any) => {
        const intent = getNormalizedTurnIntent(turn);
        if (intent === 'switching_resistance' && turn.answer_text) items.push(turn.answer_text);
      });
    }
  });
  return { total: items.length, samples: items.slice(0, 10) };
}

/**
 * 신뢰도 레벨 계산
 */
function getConfidenceLevel(score: number): string {
  if (score >= 0.8) return 'very_high';
  if (score >= 0.6) return 'high';
  if (score >= 0.4) return 'medium';
  if (score >= 0.2) return 'low';
  return 'very_low';
}

/**
 * 리포트 프롬프트 생성
 */
function generateReportPrompt(
  dataSummary: any,
  purpose: 'product_decision' | 'message_decision' | 'portfolio_decision',
  surveyName: string
): string {
  const purposeLabels: Record<string, string> = {
    product_decision: 'Product Decision',
    message_decision: 'Message Decision',
    portfolio_decision: 'Portfolio Decision',
  };

  const purposeContext: Record<string, string> = {
    product_decision: `
Focus on:
- Product improvement recommendations
- Repurchase intent analysis
- Complaint patterns and severity
- Key product strengths and weaknesses
- Actionable product development insights`,
    message_decision: `
Focus on:
- Marketing message effectiveness
- Customer expectations vs. reality
- Message alignment with product experience
- Communication gaps and opportunities
- Actionable messaging strategy recommendations

Hard constraints (Message Decision):
- Your recommendations must be about messaging (claims, positioning, angle, copy, landing page, creative, audience targeting).
- Do NOT recommend product reformulation or product feature changes unless the data explicitly says messaging is NOT the problem.
- Assume "responses" means completed sessions. Never call turns/questions "responses".`,
    portfolio_decision: `
Focus on:
- Product positioning in the market
- Competitive comparison insights
- Switching behavior analysis
- Unique value proposition identification
- Actionable portfolio strategy recommendations

Hard constraints (Portfolio Decision):
- Recommendations must be about portfolio strategy: positioning, bundling, placement in routine, differentiation vs alternatives, switching barriers, and competitive framing.
- Do NOT drift into product improvement recommendations unless the data explicitly centers on product issues (and even then, frame it as portfolio implications).`,
  };

  const messageDecisionAddendum =
    purpose === 'message_decision'
      ? `

MESSAGE DECISION OUTPUT REQUIREMENTS (critical):
- The core deliverable is marketing copy guidance derived from VOICE: what words customers naturally use, and what messages they remember.
- You MUST include a top-level object "messagingResearch" in the returned JSON with this exact schema:
  "messagingResearch": {
    "topRememberedMessages": ["..."],               // what they remember from marketing (from marketingMentions / turns_analysis)
    "customerLanguagePhrases": ["..."],             // exact phrases customers used (from customerLanguage.uniquePhrases / turns_analysis)
    "recommendedAngles": [
      {
        "angle": "Short name for the angle",
        "why": "Why this angle fits the voice data",
        "proofPoints": ["..."],                     // what to back it with (based on what they said)
        "risks": ["..."]                            // what to avoid or overclaim
      }
    ],
    "copyVariants": [
      {
        "headline": "Headline",
        "subheadline": "Subheadline",
        "bullets": ["Bullet 1", "Bullet 2", "Bullet 3"],
        "tone": "e.g., clinical / friendly / premium / playful",
        "audienceFit": "Who this variant fits (directional)",
        "whyItWorks": "Tie back to customer language + remembered messages"
      }
    ],
    "doDont": {
      "do": ["..."],                                // do's for copy/claims
      "dont": ["..."]                               // don'ts for copy/claims
    },
    "messageRealityGaps": [
      {
        "gap": "Claim vs reality gap",
        "evidence": "What in voice data suggests this",
        "rewrite": "Safer rewrite that matches customer language"
      }
    ],
    "dataCollectionPlan": {
      "missingSignals": ["..."],                     // e.g., "not enough remembered messages", "few customer-language phrases"
      "nextQuestions": [
        {
          "question": "Exact question to ask next",
          "intent": "marketing_mentions | customer_language | expectation_gap | alignment",
          "why": "Why this will strengthen copy recommendations"
        }
      ],
      "samplingGoal": "What additional data to collect next (no exact counts; directional)"
    }
  }

- IMPORTANT: Do not drift into product-improvement recommendations. Keep the recommendations about messaging and copy.
- Use exact customer phrases whenever possible. If you include a quote, keep it short (<= 120 chars).
- If there is not enough data (e.g., fewer than 3 meaningful remembered messages OR fewer than 3 meaningful customer-language phrases), you MUST still fill "dataCollectionPlan" with concrete next questions and a samplingGoal.
`
      : '';

  return `Generate a comprehensive, detailed business report for a ${purposeLabels[purpose]} voice survey.

SURVEY NAME: ${surveyName}

DETAILED ANALYTICS DATA:
${JSON.stringify(dataSummary, null, 2)}

${purposeContext[purpose]}
${messageDecisionAddendum}

IMPORTANT INSTRUCTIONS:
- Terminology guardrail: "responses" == completed survey sessions analyzed (totalSessions). "turns" == per-question answers (totalTurns). Never describe totalTurns as "responses".
- This is a VOICE survey, so the data comes from actual spoken customer responses, not written surveys
- Use specific numbers, percentages, and metrics from the data
- If you include a percent sign, include it exactly once (never output "%%"). If the value already contains "%", do not add another "%".
- Reference actual customer quotes and responses when available
- Include chart data descriptions that explain what the visualizations show
- Make insights specific and actionable, not generic
- Explain WHY each finding matters for business decisions
- Connect data points to real business impact
- Extract MAXIMUM insights from the data - don't just summarize, analyze deeply
- Look for patterns, correlations, and hidden insights in the data
- Use ALL available data fields: keywords, response patterns, correlations, temporal patterns, etc.
- Provide statistical significance and confidence intervals where applicable
- Identify unexpected findings and anomalies
- Connect multiple data points to form comprehensive insights

REPORT STRUCTURE (return as JSON):
{
  "summary": "Comprehensive executive summary (3-4 sentences) that captures the essence of customer voice feedback",
  "decisionAdvice": {
    "recommendation": "Specific, actionable decision recommendation with clear rationale (2-3 sentences). MUST include exact data: 'Based on [specific metric] showing [exact number/percentage], we recommend [specific action] because [data interpretation]'",
    "confidence": "Confidence level (high/medium/low) with explanation",
    "keyFindings": [
      {
        "finding": "Specific finding from voice data with exact numbers (e.g., 'Texture complaints occurred 15 times, representing 30% of all complaints')",
        "impact": "Business impact explanation based on the data",
        "data": "Supporting metric with exact numbers (e.g., '15 occurrences, 30% of total complaints, affecting 60% of customers')",
        "interpretation": "What this data means and why it matters"
      }
    ]
  },
  "evidence": {
    "dataPoints": [
      {
        "metric": "Specific metric name (e.g., 'Top Complaint Type', 'Average Repurchase Intent', 'Complaint Frequency')",
        "value": "Actual value or percentage with context (e.g., 'Texture: 15 occurrences (30% of all complaints)', 'Average repurchase intent: 6.2/10 (with texture complaints: 4.2/10, without: 7.8/10)')",
        "interpretation": "What this means for the business with specific reasoning (e.g., 'Texture complaints represent the largest category, affecting 60% of customers who mentioned complaints. The 3.6 point difference in repurchase intent between those with and without texture complaints indicates this is a critical issue affecting customer loyalty.')",
        "comparison": "Comparison to other metrics if relevant (e.g., '30% higher than second-place irritation complaints', '3.6 points lower than average')"
      }
    ],
    "sentiment": {
      "overall": "Overall sentiment description",
      "positivePercent": "Percentage of positive responses (use a single % sign at most, never '%%')",
      "negativePercent": "Percentage of negative responses (use a single % sign at most, never '%%')",
      "trend": "Sentiment trend over time (improving/declining/stable)"
    },
    "statisticalConfidence": {
      "level": "Confidence level",
      "score": "Confidence score",
      "sampleSize": "Number of responses",
      "reliability": "How reliable this data is"
    },
    "charts": {
      "descriptions": [
        {
          "chartName": "Name of chart (e.g., 'Complaint Types', 'Repurchase Distribution', 'Sentiment Trend')",
          "description": "What this chart shows",
          "keyTakeaway": "Main insight from this chart",
          "data": "Chart data summary",
          "chartType": "bar" | "pie" | "line" | "wordcloud",
          "chartKey": "Key to match chart data (e.g., 'complaintTypes', 'repurchaseDistribution', 'sentimentTrend', 'topKeywords')"
        }
      ]
    },
    "customerQuotes": [
      {
        "quote": "Actual customer response text (if available)",
        "category": "Category (e.g., complaint, praise, suggestion)",
        "sentiment": "Sentiment of this quote"
      }
    ]
  },
  "actionItems": [
    {
      "priority": "high" | "medium" | "low",
      "action": "Specific action to take (e.g., 'Address texture complaints by reformulating product formula')",
      "rationale": "Why this action is needed, with specific data (e.g., 'Texture complaints occurred 15 times (30% of all complaints), making it the #1 customer pain point. This directly impacts repurchase intent, which averages 4.2/10 for customers with texture complaints vs 7.8/10 for those without.')",
      "expectedImpact": "What impact this will have, with data-based reasoning (e.g., 'Addressing texture issues could potentially increase repurchase intent from 4.2 to 7.0+ based on correlation analysis showing 3.6 point difference between complaint vs non-complaint groups')",
      "timeline": "Suggested timeline",
      "dataSupport": "Exact data supporting this action (e.g., '15 texture complaints, 30% of total, correlation: -3.6 points to repurchase intent')"
    }
  ],
  "insights": [
    {
      "title": "Specific insight title (e.g., 'Texture Complaints Dominate Customer Feedback')",
      "description": "Detailed insight description with specific data points. MUST include exact numbers: 'Texture complaints were mentioned 15 times across 12 different sessions, representing 30% of all complaint mentions. This makes texture the #1 complaint category, followed by irritation (12 mentions, 24%) and absorption issues (8 mentions, 16%).'",
      "data": "Supporting data with exact numbers (e.g., '15 texture complaints, 12 irritation complaints, 8 absorption complaints. Total: 50 complaints across 25 sessions. Texture = 30%, Irritation = 24%, Absorption = 16%')",
      "implication": "What this means for business strategy, with data interpretation (e.g., 'The concentration of complaints in texture (30%) suggests this is a systemic product issue rather than individual preference. Given that customers with texture complaints show 3.6 points lower repurchase intent on average, addressing this could significantly improve customer retention.')",
      "chartReference": "Reference to relevant chart if applicable (use exact chartName from charts.descriptions)",
      "specificExamples": "Specific examples from customer quotes if available (e.g., 'Customers specifically mentioned: \"too thick\", \"doesn't absorb well\", \"feels greasy\"')"
    }
  ],
  "deepAnalysis": {
    "patterns": ["Pattern 1", "Pattern 2", "Pattern 3"],
    "correlations": [
      {
        "relationship": "What correlates with what",
        "strength": "Strong/Moderate/Weak",
        "businessImpact": "What this means"
      }
    ],
    "anomalies": ["Unexpected finding 1", "Unexpected finding 2"],
    "statisticalInsights": [
      {
        "metric": "Metric name",
        "value": "Value",
        "significance": "Statistical significance",
        "confidenceInterval": "Confidence interval if applicable"
      }
    ]
  },
  "voiceDataHighlights": {
    "totalResponses": "Total number of completed survey sessions analyzed (must match totalSessions, not totalTurns)",
    "averageResponseLength": "Average length of responses",
    "keyThemes": ["Theme 1", "Theme 2", "Theme 3"],
    "unexpectedFindings": ["Finding 1", "Finding 2"]
  }
}

CRITICAL: 
- Use actual numbers and percentages from the data
- Reference specific chart data when describing visualizations
- Include actual customer quotes when available in sample data
- Make recommendations specific to the voice survey findings
- Explain the business impact of each insight
- Connect voice feedback patterns to actionable business decisions
- Extract MAXIMUM insights from ALL available data fields
- Analyze patterns, correlations, and hidden insights
- Use keywords, response patterns, temporal patterns, correlation analysis
- Identify statistical significance and confidence intervals
- Find unexpected findings and anomalies
- Connect multiple data points to form comprehensive insights
- For each chart, specify chartKey that matches the chartData keys (e.g., "complaintTypes", "repurchaseDistribution", "sentimentTrend", "topKeywords", "usageContext", "efficacyPerception", "emotionalIntensity", "expectationGaps", "competitivePosition")
- For each chart, specify chartType: "bar", "pie", "line", or "wordcloud"
- For repurchase intent: Use wordcloud chart type to show key phrases and words from customer responses (not numeric distribution)

DECISION CLARITY REQUIREMENTS:
- NEVER say "improve the product" or "address complaints" without specifics
- ALWAYS specify: WHAT to improve, HOW to improve it, and WHY (with data)
- Example BAD: "Improve product quality" or "Address main complaints"
- Example GOOD: "Reformulate product texture by reducing viscosity 20-30% to address 15 texture complaints (30% of total). This is critical because texture complaints correlate with 3.6 point drop in repurchase intent. Specifically, customers mentioned 'too thick' (8 times) and 'doesn't absorb well' (7 times), suggesting viscosity reduction and absorption enhancers are needed."
- For each recommendation, provide: specific action + method + data justification + implementation details
- Decision advice must be actionable: "Do X by doing Y because Z (data)"
- Instead of "improve texture", say "Reduce product viscosity by 20-30% and add absorption enhancers to address 15 texture complaints where customers specifically mentioned 'too thick' and 'doesn't absorb well'"

Make this report comprehensive, detailed, and impossible to get from generic surveys. This is unique voice data that provides deep customer insights. Extract every possible insight within statistical confidence limits.`;
}

/**
 * 기본 리포트 반환 (GPT API 실패 시)
 */
function getDefaultReport(purpose: 'product_decision' | 'message_decision' | 'portfolio_decision'): any {
  const base: any = {
    summary: 'Report generation is in progress. Please try again later.',
    decisionAdvice: {
      recommendation: 'Insufficient data available for analysis.',
      confidence: 'low',
      keyFindings: [],
    },
    evidence: {
      dataPoints: [],
      sentiment: 'Unable to determine',
      statisticalConfidence: 'Unable to determine',
    },
    actionItems: [],
    insights: [],
  };

  if (purpose === 'message_decision') {
    base.messagingResearch = {
      topRememberedMessages: [],
      customerLanguagePhrases: [],
      recommendedAngles: [],
      copyVariants: [],
      doDont: { do: [], dont: [] },
      messageRealityGaps: [],
      dataCollectionPlan: {
        missingSignals: [],
        nextQuestions: [],
        samplingGoal: '',
      },
    };
  }

  return base;
}

