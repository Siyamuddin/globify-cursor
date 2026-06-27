'use client';

import { useState, useEffect, useMemo } from 'react';
import ChartCard from '../components/ChartCard';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import Select from '@/app/shared/components/Select';
import PageHeader from '@/app/shared/components/PageHeader';
import { calculateSignificance, calculateProportionSignificance } from '@/lib/utils/statistics';
import { useSessionAnalytics } from './hooks/useSessionAnalytics';
import { useAllSessionAnalytics } from './hooks/useAllSessionAnalytics';
import { useSurveyAnalyticsCounts } from './hooks/useSurveyAnalyticsCounts';
import { convertProductDecisionData, convertMessageDecisionData, convertPortfolioDecisionData } from './utils/dataConverter';
import GlobalOverview from './components/GlobalOverview';
import VoiceSpecificInsights from './components/VoiceSpecificInsights';
import AudienceSegments from './components/AudienceSegments';
import PurposeBasedTabs from './components/PurposeBasedTabs';
import SkeletonCard from './components/SkeletonCard';
import { useCompletedSessionCount, useSurvey, useSurveys } from '@/hooks/useStudioData';
import { Info } from 'lucide-react';

// Convert **text** to actual bold text
function renderBoldText(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = /\*\*([^*]+)\*\*/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    // Add bold text
    parts.push(<strong key={match.index} className="font-semibold">{match[1]}</strong>);
    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts.length > 0 ? <>{parts}</> : text;
}

/**
 * Session Analytics 데이터를 표시 가능한 형식으로 변환
 * session_analytics의 analysis_data를 집계하여 사용
 */
function convertSessionAnalyticsToInsights(
  analytics: any,
  purpose: string
): any {
  if (!analytics || !analytics.sessions || analytics.sessions.length === 0) {
    return getEmptyInsights(purpose);
  }

  const sessions = analytics.sessions;
  // analysis_data가 null이거나 undefined인 경우를 필터링
  const analysisDataList = sessions
    .map((s: any) => s.analysis_data)
    .filter((data: any) => data !== null && data !== undefined && Object.keys(data).length > 0);
  
  // turns_analysis도 함께 전달 (각 세션의 turns_analysis 배열)
  // turns_analysis는 JSONB 배열이므로, 각 세션의 배열을 합쳐서 전달
  const allTurnsAnalysis: any[] = [];
  sessions.forEach((s: any) => {
    if (s.turns_analysis) {
      // turns_analysis가 배열인 경우
      if (Array.isArray(s.turns_analysis)) {
        allTurnsAnalysis.push(...s.turns_analysis);
      } else {
        // 단일 객체인 경우 배열로 변환
        allTurnsAnalysis.push(s.turns_analysis);
      }
    }
  });
  
  // analysis_data가 비어있으면 빈 인사이트 반환
  if (analysisDataList.length === 0) {
    return getEmptyInsights(purpose);
  }

  // 모든 세션의 analysis_data를 집계
  const base: any = {
    purpose: purpose as any,
  };

  // 공통 필드 집계
  if (analytics.aggregatedAnalysis?.statistical_confidence) {
    base.statistical_confidence = analytics.aggregatedAnalysis.statistical_confidence;
  }
  if (analytics.aggregatedAnalysis?.overall_sentiment) {
    base.overall_sentiment = analytics.aggregatedAnalysis.overall_sentiment;
  }
  if (analytics.aggregatedAnalysis?.sentiment_trend) {
    base.sentiment_trend = analytics.aggregatedAnalysis.sentiment_trend;
  }

  // 목적별 필드 집계 - 실제 JSON 스키마에 맞게 변환
  // turns_analysis도 함께 전달하여 모든 데이터 활용
  if (purpose === 'product_decision') {
    const productData = convertProductDecisionData(analysisDataList, allTurnsAnalysis);
    Object.assign(base, productData);
  } else if (purpose === 'message_decision') {
    const messageData = convertMessageDecisionData(analysisDataList, allTurnsAnalysis);
    Object.assign(base, messageData);
  } else if (purpose === 'portfolio_decision') {
    const portfolioData = convertPortfolioDecisionData(analysisDataList, allTurnsAnalysis);
    Object.assign(base, portfolioData);
  }

  return base;
}

/**
 * 재구매 의향 분포 계산
 */
function calculateRepurchaseDistribution(scores: number[]): { '0-3': number; '4-6': number; '7-8': number; '9-10': number } {
  const distribution = { '0-3': 0, '4-6': 0, '7-8': 0, '9-10': 0 };
  scores.forEach(score => {
    if (score >= 0 && score <= 3) distribution['0-3']++;
    else if (score >= 4 && score <= 6) distribution['4-6']++;
    else if (score >= 7 && score <= 8) distribution['7-8']++;
    else if (score >= 9 && score <= 10) distribution['9-10']++;
  });
  return distribution;
}

/**
 * 재구매 잠재력 집계
 */
function aggregateRepurchasePotential(analysisDataList: any[]): any {
  const potentials = analysisDataList
    .map(d => d.repurchasePotential)
    .filter(Boolean);
  
  if (potentials.length === 0) {
    return { withImprovement: 0, withoutImprovement: 0, improvementImpact: 0 };
  }

  const avgWith = potentials.reduce((sum, p) => sum + (p.withImprovement || 0), 0) / potentials.length;
  const avgWithout = potentials.reduce((sum, p) => sum + (p.withoutImprovement || 0), 0) / potentials.length;
  
  return {
    withImprovement: Math.round(avgWith * 10) / 10,
    withoutImprovement: Math.round(avgWithout * 10) / 10,
    improvementImpact: Math.round((avgWith - avgWithout) * 10) / 10,
  };
}

/**
 * 사용 맥락 집계
 */
function aggregateUsageContext(contexts: any[]): any {
  if (contexts.length === 0) {
    return { when: {}, why: {}, situation: {} };
  }

  const aggregated = { when: {} as any, why: {} as any, situation: {} as any };
  
  contexts.forEach(ctx => {
    if (ctx.when) Object.assign(aggregated.when, ctx.when);
    if (ctx.why) Object.assign(aggregated.why, ctx.why);
    if (ctx.situation) Object.assign(aggregated.situation, ctx.situation);
  });

  return aggregated;
}

/**
 * 효능 인식 집계
 */
function aggregateEfficacyPerception(perceptions: any[]): any {
  if (perceptions.length === 0) {
    return { hasEffect: 0, intensity: {}, specificBenefits: [] };
  }

  const avgHasEffect = perceptions.reduce((sum, p) => sum + (p.hasEffect || 0), 0) / perceptions.length;
  const allBenefits: any[] = [];
  
  perceptions.forEach(p => {
    if (p.specificBenefits) {
      allBenefits.push(...(Array.isArray(p.specificBenefits) ? p.specificBenefits : []));
    }
  });

  return {
    hasEffect: Math.round(avgHasEffect),
    intensity: {},
    specificBenefits: allBenefits,
  };
}

/**
 * 감정 강도 집계
 */
function aggregateEmotionalIntensity(intensities: any[]): any {
  if (intensities.length === 0) {
    return { low: 0, medium: 0, high: 0 };
  }

  const avgLow = intensities.reduce((sum, i) => sum + (i.low || 0), 0) / intensities.length;
  const avgMedium = intensities.reduce((sum, i) => sum + (i.medium || 0), 0) / intensities.length;
  const avgHigh = intensities.reduce((sum, i) => sum + (i.high || 0), 0) / intensities.length;

  return {
    low: Math.round(avgLow),
    medium: Math.round(avgMedium),
    high: Math.round(avgHigh),
  };
}

/**
 * 위험 요인 집계
 */
function aggregateRiskFactors(riskFactors: any[]): any {
  if (riskFactors.length === 0) {
    return { discontinueRisk: 0, riskReasons: [] };
  }

  const avgRisk = riskFactors.reduce((sum, r) => sum + (r.discontinueRisk || 0), 0) / riskFactors.length;
  const allReasons: any[] = [];
  
  riskFactors.forEach(r => {
    if (r.riskReasons) {
      allReasons.push(...(Array.isArray(r.riskReasons) ? r.riskReasons : []));
    }
  });

  return {
    discontinueRisk: Math.round(avgRisk),
    riskReasons: allReasons,
  };
}

/**
 * 빈 Insights 데이터 반환
 */
function getEmptyInsights(purpose: string): any {
  const base: any = {
    purpose: purpose as any,
  };

  if (purpose === 'product_decision') {
    return {
      ...base,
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
  } else if (purpose === 'message_decision') {
    return {
      ...base,
      messageAlignment: [],
      customerLanguage: [],
      discardCopyList: [],
      keepCopyList: [],
      expectationGap: [],
      preExpectation: { whyInterested: [], whatExpected: [] },
      actualImpression: { memorableAspects: [], standoutFeatures: [] },
      positiveReactionExpressions: [],
    };
        } else {
    return {
      ...base,
      repurchaseIntent: 0,
      positionMap: { primary: 0, secondary: 0, alternative: 0 },
      comparisonProducts: [],
      lineupOverlap: [],
      switchingContext: { wouldSwitch: 0, wouldNotSwitch: 0, notSwitchReasons: [] },
      switchingResistanceFactors: [],
      positionDetails: {},
      uniqueValue: [],
      rolePerception: {},
      usageContext: { when: {}, frequency: {} },
    };
  }
}

/**
 * 빈 인사이트 레이아웃 컴포넌트
 * 데이터가 없을 때 표시되는 레이아웃
 */
function EmptyInsightsLayout({ 
  surveyName, 
  purpose, 
  responseCount,
  isRealtime 
}: { 
  surveyName: string; 
  purpose: string; 
  responseCount: number;
  isRealtime: boolean;
}) {
  const purposeLabel = purpose === 'product_decision' ? 'Product Decision' :
                       purpose === 'message_decision' ? 'Message Decision' :
                       purpose === 'portfolio_decision' ? 'Portfolio Decision' : purpose;

  return (
    <div className="space-y-4">
      {/* 설문 정보 카드 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="p-4">
            <h2 className="text-lg font-bold text-slate-900">{surveyName}</h2>
            <div className="flex items-center gap-2 mt-2">
              <Badge status="active" className="bg-purple-100 text-purple-700 border-purple-200">
                {purposeLabel}
              </Badge>
              <Badge status="active">
                {responseCount} responses
              </Badge>
              {isRealtime && (
                <Badge status="active" className="bg-green-100 text-green-700 border-green-200">
                  Live
                </Badge>
              )}
            </div>
          </div>
        </Card>
        <Card>
          <div className="p-4">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">Status</h3>
            <p className="text-sm text-slate-600">Waiting for analysis data...</p>
          </div>
        </Card>
      </div>

      {/* 빈 상태 메시지 */}
      <Card>
        <div className="p-12 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center">
            <Info className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">No Insights Available</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Analysis data will appear here automatically once the analysis server processes completed surveys.
            {isRealtime && ' Updates will appear in real-time.'}
          </p>
          {responseCount === 0 && (
            <p className="text-xs text-slate-500 mt-4">
              No responses have been collected yet for this survey.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}

interface SurveyOption {
  id: string;
  name: string;
  purposes: string[];
  responseCount: number;
}

export default function InsightsPage() {
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>('');
  const [selectedPurpose, setSelectedPurpose] = useState<string>('');
  const [surveys, setSurveys] = useState<SurveyOption[]>([]);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [infoModalContent, setInfoModalContent] = useState<{ title: string; description: string } | null>(null);

  // 설문지 목록 조회 (React Query 사용)
  const { data: surveysData, isLoading: surveysLoading, error: surveysError } = useSurveys();

  useEffect(() => {
    if (surveysData?.surveys) {
      // 설문지 데이터를 포맷팅 (purpose별 분리 없이 설문 ID만)
      const formattedSurveys: SurveyOption[] = surveysData.surveys.map((survey: any) => ({
        id: survey.id,
        name: survey.name,
        purposes: survey.purposes || [],
        responseCount: survey.responseCount || 0,
      }));

      setSurveys(formattedSurveys);
      
      // 첫 번째 설문지를 기본 선택
      if (formattedSurveys.length > 0 && !selectedSurveyId) {
        const firstSurvey = formattedSurveys[0];
        setSelectedSurveyId(firstSurvey.id);
        // 첫 번째 purpose 선택
        if (firstSurvey.purposes.length > 0) {
          setSelectedPurpose(firstSurvey.purposes[0]);
        }
      }
    }
  }, [surveysData, selectedSurveyId]);

  // 선택된 설문지 정보
  const selectedSurvey = surveys.find(s => s.id === selectedSurveyId);
  const { data: selectedSurveyDetail } = useSurvey(selectedSurveyId);
  const { data: completedSessionCountData } = useCompletedSessionCount(selectedSurveyId || 'all');

  // 모든 purposes에 대한 Session Analytics 데이터 가져오기 (Global Overview, Voice Insights용)
  const {
    allAnalytics,
    aggregated: allAnalyticsAggregated,
    loading: allAnalyticsLoading,
    error: allAnalyticsError,
    isRealtime: allAnalyticsRealtime,
  } = useAllSessionAnalytics(selectedSurveyId, true);

  // 선택된 purpose에 대한 Session Analytics 데이터 가져오기 (Purpose-Based Tabs용)
  const {
    analytics: sessionAnalytics,
    loading: sessionAnalyticsLoading,
    error: sessionAnalyticsError,
    isRealtime: sessionAnalyticsRealtime,
  } = useSessionAnalytics(
    selectedSurveyId || '',
    selectedPurpose || '',
    true
  );

  return (
    <div className="p-4 max-w-[1400px] mx-auto animate-fade-in">
          <PageHeader
            title="Insights"
            description="Analyze survey results by survey"
          />

          {/* 설문지 선택 */}
          <Card className="mb-4 animate-slide-in">
            <div className="p-3">
              {surveysLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>Loading surveys...</span>
                </div>
              ) : surveysError ? (
                <div className="text-sm text-red-600">
                  Error: {surveysError.message || 'Failed to load surveys'}
                </div>
              ) : surveys.length === 0 ? (
                <div className="text-sm text-slate-600">
                  No surveys available. Create a survey first.
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <label className="text-sm font-medium text-slate-700 whitespace-nowrap">Select Survey:</label>
                  <Select
                    options={surveys.map(s => ({ 
                      value: s.id, 
                      label: `${s.name} (${s.responseCount} responses)`,
                    }))}
                    value={selectedSurveyId}
                    onChange={(e) => {
                      setSelectedSurveyId(e.target.value);
                      const survey = surveys.find(s => s.id === e.target.value);
                      if (survey && survey.purposes.length > 0) {
                        setSelectedPurpose(survey.purposes[0]);
                      }
                    }}
                    className="flex-1"
                  />
                </div>
              )}
            </div>
          </Card>


      {selectedSurvey && (() => {
            const isLoading = allAnalyticsLoading || sessionAnalyticsLoading;
            const hasError = allAnalyticsError || sessionAnalyticsError;
            
            // 로딩 중 - 스켈레톤 UI 표시
            if (isLoading) {
            return (
                <div className="space-y-6">
                  <GlobalOverview
                    totalSessions={0}
                    totalTurns={0}
                    averageTurns={0}
                    analysisTimestamp={null}
                    statisticalConfidence={null}
                    overallSentiment={null}
                    sentimentTrend={null}
                    loading={true}
                  />
                  <Card>
                    <div className="p-4">
                      <SkeletonCard height={400} />
                    </div>
                  </Card>
                              </div>
                            );
            }
            
            // 에러 발생
            if (hasError) {
                            return (
                <div className="text-center py-12">
                  <p className="text-red-600 mb-2">Error loading insights</p>
                  <p className="text-sm text-slate-500">
                    {allAnalyticsError || sessionAnalyticsError}
                  </p>
                              </div>
                            );
            }
            
            // Global Overview 데이터
            const globalData = allAnalyticsAggregated || {
              totalSessions: 0,
              totalTurns: 0,
              averageTurns: 0,
              latestAnalysisTimestamp: null,
              statisticalConfidence: null,
              overallSentiment: null,
              sentimentTrend: null,
              allTurnsAnalysis: [],
              purposes: selectedSurvey.purposes,
            };

            // Purpose-Based Tabs용 데이터 변환
            let displayData;
            if (sessionAnalytics && selectedPurpose) {
              // sessionAnalytics가 있고 sessions가 있는지 확인
              if (sessionAnalytics.sessions && sessionAnalytics.sessions.length > 0) {
                displayData = convertSessionAnalyticsToInsights(sessionAnalytics, selectedPurpose);
              } else {
                // sessions가 비어있으면 빈 데이터 반환
                displayData = getEmptyInsights(selectedPurpose || 'product_decision');
              }
            } else {
              displayData = getEmptyInsights(selectedPurpose || 'product_decision');
            }

            // Total Sessions should reflect completed sessions:
            // sessions.summary_recommendations IS NOT NULL (joined via campaigns.survey_id)
            const completedSessionCount =
              completedSessionCountData?.count ??
              sessionAnalytics?.totalSessions ??
              globalData.totalSessions ??
              0;

            const significance = calculateSignificance(completedSessionCount);
            
                            return (
              <div className="space-y-6">
                {/* 1. Global Overview */}
                <GlobalOverview
                  totalSessions={completedSessionCount}
                  totalTurns={globalData.totalTurns}
                  averageTurns={globalData.averageTurns}
                  analysisTimestamp={globalData.latestAnalysisTimestamp}
                  statisticalConfidence={globalData.statisticalConfidence}
                  overallSentiment={globalData.overallSentiment}
                  sentimentTrend={globalData.sentimentTrend}
                  loading={false}
                  onInfoClick={(title: string, description: string) => {
                    setInfoModalContent({ title, description });
                    setShowInfoModal(true);
                  }}
                />

                {/* 2. Insights (stacked) */}
                <Card>
                  <div className="p-4 space-y-6">
                    <AudienceSegments
                      surveyId={selectedSurveyId || ''}
                      sessionRows={allAnalytics || []}
                      totalCompletedSessions={completedSessionCount}
                    />

                    <VoiceSpecificInsights
                      turnsAnalysis={globalData.allTurnsAnalysis || []}
                      loading={false}
                      onInfoClick={(title: string, description: string) => {
                        setInfoModalContent({ title, description });
                        setShowInfoModal(true);
                      }}
                    />

                    {selectedSurvey.purposes.length > 0 && (
                      <PurposeBasedTabs
                        purposes={selectedSurvey.purposes}
                        selectedPurpose={selectedPurpose || selectedSurvey.purposes[0]}
                        onPurposeChange={setSelectedPurpose}
                        data={displayData}
                        totalSessions={completedSessionCount}
                        significance={significance}
                        onInfoClick={(title: string, description: string) => {
                          setInfoModalContent({ title, description });
                          setShowInfoModal(true);
                        }}
                        loading={false}
                      />
                    )}
                  </div>
                </Card>
              </div>
            );
          })()}
      
      {/* Info Modal */}
      {showInfoModal && infoModalContent && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => { setShowInfoModal(false); setInfoModalContent(null); }}
        >
          <div
            className="bg-white rounded-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">{infoModalContent.title}</h2>
              <button
                onClick={() => { setShowInfoModal(false); setInfoModalContent(null); }}
                className="text-slate-500 hover:text-slate-700 text-2xl leading-none"
              >
                ×
              </button>
            </div>
            <div className="p-6">
              <div className="text-sm text-slate-600 whitespace-pre-line">
                {infoModalContent.description.split('\n').map((line, idx) => (
                  <div key={idx} className="mb-2">
                    {renderBoldText(line)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
