'use client';

import { useMemo, useEffect, useRef, useState } from 'react';
import { MessageSquare, Star, Heart, Clock, Check, Info, ChevronDown, ChevronUp } from 'lucide-react';
import DashboardCard from './components/DashboardCard';
import ChartCard from './components/ChartCard';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import MaskedText from '@/app/shared/components/MaskedText';
import { useDashboard, useResponses, useProducts, useSurveys } from '@/hooks/useStudioData';
import { supabase } from '@/lib/supabase/client';
// 서버 사이드에서 이미 마스킹 및 전처리가 완료된 데이터를 받음

export default function StudioOverview() {
  const { data: dashboardData, isLoading, error } = useDashboard();
  const { data: recentData } = useResponses('all');
  const { data: productsData } = useProducts();
  const { data: surveysData } = useSurveys();
  const [hasInsights, setHasInsights] = useState(false);
  const [isGettingStartedOpen, setIsGettingStartedOpen] = useState(false);
  const didUserToggleGettingStartedRef = useRef(false);
  const [totalAnalyticsRows, setTotalAnalyticsRows] = useState(0);

  const responseList = dashboardData?.responses || [];
  const recentResponses = recentData?.responses?.slice(0, 5) || [];
  const products = productsData?.products || [];
  const surveys = surveysData?.surveys || [];
  const stats = dashboardData?.stats || {
    totalSessions: 0,
    totalResponses: 0,
    avgIntent: 0,
    promoterPercent: 0,
    recentSessionCount: 0,
  };

  // Insights 존재 여부 확인
  useEffect(() => {
    const checkInsights = async () => {
      if (surveys.length === 0) {
        setHasInsights(false);
        return;
      }

      try {
        const surveyIds = surveys.map((s: any) => s.id);
        const { data, error } = await supabase
          .from('survey_insights')
          .select('id')
          .in('survey_id', surveyIds)
          .limit(1);

        if (!error && data && data.length > 0) {
          setHasInsights(true);
        } else {
          setHasInsights(false);
        }
      } catch (err) {
        setHasInsights(false);
      }
    };

    checkInsights();
  }, [surveys]);

  // session_analytics row count (brand-level, across all surveys)
  useEffect(() => {
    const fetchAnalyticsCount = async () => {
      if (surveys.length === 0) {
        setTotalAnalyticsRows(0);
        return;
      }
      try {
        const surveyIds = surveys.map((s: any) => s.id);
        const { count, error } = await supabase
          .from('session_analytics')
          .select('id', { count: 'exact', head: true })
          .in('survey_id', surveyIds);
        if (!error) {
          setTotalAnalyticsRows(count || 0);
        }
      } catch {
        // ignore (best-effort KPI)
      }
    };
    fetchAnalyticsCount();
  }, [surveys]);

  // KPI 계산
  const totalResponses = stats.totalSessions || 0;
  const recentCount = stats.recentSessionCount || 0;
  const avgResponseTime = stats.avgResponseTime || 0;
  
  // KPI 카드 데이터 메모이제이션
  const kpiData = useMemo(() => ({
    totalResponses,
    totalAnalyticsRows,
    avgResponseTime,
    recentCount,
  }), [totalResponses, totalAnalyticsRows, avgResponseTime, recentCount]);

  // Getting Started 단계별 완료 상태 확인
  const completedSteps = useMemo(() => {
    const hasProduct = products.length > 0;
    const hasSurvey = surveys.length > 0;
    
    return {
      product: hasProduct,
      survey: hasSurvey,
      insights: hasInsights, // survey_insights 테이블에 데이터가 있는지 확인
    };
  }, [products.length, surveys.length, hasInsights]);

  // 모든 단계가 완료되었는지 확인
  const allStepsCompleted = completedSteps.product && completedSteps.survey && completedSteps.insights;
  
  // 데이터가 없을 때 가이드 표시 여부 (모든 단계가 완료되지 않았을 때)
  const shouldShowGuide = !allStepsCompleted && !isLoading && !error;

  // Getting Started 기본 상태:
  // - "Create a Survey" 완료 전(= 설문이 아직 없을 때)은 기본 펼침
  // - 완료 후에는 기본 접힘
  // 사용자가 직접 토글한 이후엔 자동으로 열고/닫지 않음.
  useEffect(() => {
    if (didUserToggleGettingStartedRef.current) return;
    setIsGettingStartedOpen(!completedSteps.survey);
  }, [completedSteps.survey]);

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1200px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error && !dashboardData) {
    return (
      <div className="p-8 max-w-[1200px] mx-auto">
        <Card className="text-center py-12">
          <p className="text-red-600 mb-4">{error.message || 'Failed to load dashboard data'}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Retry
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1200px] mx-auto animate-fade-in">
      <PageHeader
        title="Overview"
        description="Real-time dashboard"
      />

          {/* 사용 가이드 (모든 단계가 완료되지 않았을 때 표시) */}
          {shouldShowGuide && (
            <Card className="mb-8 bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200 animate-slide-in">
              <div className="p-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">Getting Started</h3>
                        <p className="text-slate-700 text-sm mt-1">
                          Follow these steps to start collecting voice feedback.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          didUserToggleGettingStartedRef.current = true;
                          setIsGettingStartedOpen(v => !v);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white/70 hover:bg-white rounded-lg border border-slate-200 transition-colors flex-shrink-0"
                        aria-expanded={isGettingStartedOpen}
                      >
                        {isGettingStartedOpen ? 'Hide' : 'Show'}
                        {isGettingStartedOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    {isGettingStartedOpen ? (
                      <div className="mt-4">
                        <div className="space-y-0">
                          {/* Step 1: Create Product */}
                          <div className="relative">
                            <div className="flex items-start gap-3 pb-3">
                              {completedSteps.product ? (
                                <div className="w-6 h-6 bg-green-500 text-white rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 shadow-md animate-in fade-in duration-300">
                                  <Check className="w-4 h-4" />
                                </div>
                              ) : (
                                <div className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 mt-0.5">
                                  1
                                </div>
                              )}
                              <div className="flex-1 pt-0.5">
                                <p className={`text-sm font-medium transition-all duration-300 ${
                                  completedSteps.product 
                                    ? 'text-green-600 line-through decoration-green-500 decoration-2' 
                                    : 'text-slate-900'
                                }`}>
                                  Create a Product
                                </p>
                                <p className={`text-xs mt-0.5 transition-all duration-300 ${
                                  completedSteps.product 
                                    ? 'text-slate-400 line-through decoration-slate-300' 
                                    : 'text-slate-600'
                                }`}>
                                  Go to <span className="font-medium">Products</span> and add your first product with details like name, category, and key benefits.
                                </p>
                              </div>
                            </div>
                            {/* 연결선 */}
                            {!completedSteps.product && (
                              <div className="absolute left-3 top-9 w-0.5 h-6 bg-blue-200"></div>
                            )}
                          </div>

                          {/* Step 2: Create Survey */}
                          <div className="relative">
                            <div className="flex items-start gap-3 pb-3">
                              {completedSteps.survey ? (
                                <div className="w-6 h-6 bg-green-500 text-white rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 shadow-md animate-in fade-in duration-300">
                                  <Check className="w-4 h-4" />
                                </div>
                              ) : (
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 mt-0.5 transition-all duration-300 ${
                                  completedSteps.product ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600'
                                }`}>
                                  2
                                </div>
                              )}
                              <div className="flex-1 pt-0.5">
                                <p className={`text-sm font-medium transition-all duration-300 ${
                                  completedSteps.survey 
                                    ? 'text-green-600 line-through decoration-green-500 decoration-2' 
                                    : completedSteps.product
                                    ? 'text-slate-900'
                                    : 'text-slate-500'
                                }`}>
                                  Create a Survey
                                </p>
                                <p className={`text-xs mt-0.5 transition-all duration-300 ${
                                  completedSteps.survey 
                                    ? 'text-slate-400 line-through decoration-slate-300' 
                                    : completedSteps.product
                                    ? 'text-slate-600'
                                    : 'text-slate-400'
                                }`}>
                                  Go to <span className="font-medium">Surveys</span> and create a voice survey for your product. Choose a purpose (Product Decision, Message Decision, or Portfolio Decision).
                                </p>
                              </div>
                            </div>
                            {/* 연결선 */}
                            {!completedSteps.survey && (
                              <div className={`absolute left-3 top-9 w-0.5 h-6 transition-colors duration-300 ${
                                completedSteps.product ? 'bg-blue-200' : 'bg-gray-200'
                              }`}></div>
                            )}
                          </div>

                          {/* Step 3: View Insights */}
                          <div className="relative">
                            <div className="flex items-start gap-3">
                              {completedSteps.insights ? (
                                <div className="w-6 h-6 bg-green-500 text-white rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 shadow-md animate-in fade-in duration-300">
                                  <Check className="w-4 h-4" />
                                </div>
                              ) : (
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 mt-0.5 transition-all duration-300 ${
                                  completedSteps.survey ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600'
                                }`}>
                                  3
                                </div>
                              )}
                              <div className="flex-1 pt-0.5">
                                <p className={`text-sm font-medium transition-all duration-300 ${
                                  completedSteps.insights 
                                    ? 'text-green-600 line-through decoration-green-500 decoration-2' 
                                    : completedSteps.survey
                                    ? 'text-slate-900'
                                    : 'text-slate-500'
                                }`}>
                                  View Insights
                                </p>
                                <p className={`text-xs mt-0.5 transition-all duration-300 ${
                                  completedSteps.insights 
                                    ? 'text-slate-400 line-through decoration-slate-300' 
                                    : completedSteps.survey
                                    ? 'text-slate-600'
                                    : 'text-slate-400'
                                }`}>
                                  Check <span className="font-medium">Responses</span> for individual feedback and <span className="font-medium">Insights</span> for aggregated analysis.
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-6 pt-4 border-t border-blue-200 flex gap-3">
                          {!completedSteps.product ? (
                            <a
                              href="/studio/products/new"
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                            >
                              Create Product →
                            </a>
                          ) : !completedSteps.survey ? (
                            <a
                              href="/studio/surveys/new"
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                            >
                              Create Survey →
                            </a>
                          ) : !completedSteps.insights ? (
                            <>
                              <a
                                href="/studio/insights"
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                              >
                                View Insights →
                              </a>
                              <a
                                href="/studio/responses"
                                className="px-4 py-2 bg-white text-blue-600 border-2 border-blue-600 rounded-lg hover:bg-blue-50 transition-colors text-sm font-medium"
                              >
                                View Responses
                              </a>
                            </>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 mt-3">
                        Tip: you can hide this once you’re familiar with the flow.
                      </p>
                    )}
                </div>
              </div>
              </div>
            </Card>
          )}

          {/* 1) KPI Strip (가로 카드 4개) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <DashboardCard
              title="Total Responses"
              value={kpiData.totalResponses.toLocaleString()}
              description="Completed survey sessions"
              icon={<Check className="w-5 h-5" />}
              color="green"
              className="animate-slide-in"
              style={{ animationDelay: '0ms' }}
            />
            <DashboardCard
              title="Total Analytics"
              value={kpiData.totalAnalyticsRows.toLocaleString()}
              description="Completed Analyzed sessions"
              icon={<MessageSquare className="w-5 h-5" />}
              color="blue"
              className="animate-slide-in"
              style={{ animationDelay: '50ms' }}
            />
            <DashboardCard
              title="Recent Activity"
              value={kpiData.recentCount.toString()}
              description="Sessions in last 15 min"
              icon={<Clock className="w-5 h-5" />}
              color="blue"
              live={true}
              className="animate-slide-in"
              style={{ animationDelay: '100ms' }}
            />
            <DashboardCard
              title="Avg Response Time"
              value={kpiData.avgResponseTime > 0 ? `${Math.round(kpiData.avgResponseTime)}s` : 'N/A'}
              description="Average time per response"
              icon={<Clock className="w-5 h-5" />}
              color="purple"
              className="animate-slide-in"
              style={{ animationDelay: '150ms' }}
            />
          </div>

          {/* 2) Survey Progress */}
          {surveys.length > 0 && (
            <Card className="mb-8 animate-slide-in" style={{ animationDelay: '200ms' }}>
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Survey Progress</h2>
                    <p className="text-xs text-slate-500 mt-1">Response counts by survey</p>
                  </div>
                  <a 
                    href="/studio/surveys" 
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                  >
                    View All →
                  </a>
                </div>
                <div className="space-y-3">
                  {surveys.slice(0, 5).map((survey: any) => {
                    const responseCount = survey.responseCount || 0;
                    const hasResponses = responseCount > 0;
                    
                    return (
                      <div
                        key={survey.id}
                        className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:bg-gray-100 transition-all duration-200"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 mb-1 truncate">
                              {survey.name}
                            </h3>
                            <div className="flex items-center gap-3 text-xs text-slate-500">
                              <span>{survey.questionCount || 0} questions</span>
                              <span>•</span>
                              <span className={hasResponses ? 'text-green-600 font-medium' : 'text-slate-400'}>
                                {responseCount} {responseCount === 1 ? 'response' : 'responses'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {hasResponses && (
                              <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded">
                                Active
                              </span>
                            )}
                            {!hasResponses && (
                              <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-600 rounded">
                                No responses
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {surveys.length === 0 && (
                    <div className="text-center py-8 text-slate-500 text-sm">
                      No surveys yet
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* 3) Recent Activity */}
          <Card className="mb-8 animate-slide-in" style={{ animationDelay: '200ms' }}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Recent Activity</h2>
                  <p className="text-xs text-slate-500 mt-1">Latest responses from your surveys</p>
                </div>
                <a 
                  href="/studio/responses" 
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                >
                  View All →
                </a>
              </div>
              
              {/* About the Data Display */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm text-blue-900">
                    <p className="font-medium mb-1">About the Data Display</p>
                    <p className="text-blue-700">
                      The conversation transcripts shown here are simplified summaries for your reference. 
                      Our analysis uses the original, unprocessed voice data with advanced AI models to provide 
                      comprehensive insights. If you notice any discrepancies between what you see and what you remember, 
                      this is because the displayed text is a simplified version, while the analysis is based on the 
                      complete original data.
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                {recentResponses.length > 0 ? (
                  recentResponses.slice(0, 5).map((response: any) => {
                    // 서버 사이드에서 이미 마스킹 및 전처리가 완료된 데이터
                    const preview = response.answer || response.question || '';
                    const displayText = preview.length > 100 ? preview.substring(0, 100) + '...' : preview;
                    
                    return (
                      <div
                        key={response.id}
                        className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:bg-gray-100 transition-all duration-200"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="text-xs font-medium text-blue-600">{response.surveyName || 'Unknown Survey'}</span>
                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs text-slate-500">{response.date || 'N/A'}</span>
                            </div>
                            {displayText && (
                              <p className="text-sm text-slate-900 mb-2 line-clamp-2">
                                <MaskedText text={displayText} />
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-8 text-slate-500 text-sm">
                    No recent responses
                  </div>
                )}
              </div>
            </div>
          </Card>

    </div>
  );
}
