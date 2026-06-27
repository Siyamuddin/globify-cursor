'use client';

import { useEffect, useState } from 'react';
import { Users, UserCheck, UserX, Shield, FileText, CheckCircle, Clock, AlertCircle, MessageSquare } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import Link from 'next/link';
import MaskedText from '@/app/shared/components/MaskedText';

interface Stats {
  totalUsers: number;
  adminUsers: number;
  superAdminUsers: number;
  regularUsers: number;
  brandUsers: number;
  pendingApprovals: number;
  approvedBrands: number;
  totalSurveys: number;
  draftSurveys: number;
  activeSurveys: number;
  archivedSurveys: number;
  completedSessions: number;
  abandonedSessions: number;
  totalResponses: number;
  totalAnalytics: number;
  pendingBrandsList: Array<{
    id: string;
    email: string;
    name: string;
    brand_name: string | null;
    created_at: string;
  }>;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    adminUsers: 0,
    superAdminUsers: 0,
    regularUsers: 0,
    brandUsers: 0,
    pendingApprovals: 0,
    approvedBrands: 0,
    totalSurveys: 0,
    draftSurveys: 0,
    activeSurveys: 0,
    archivedSurveys: 0,
    completedSessions: 0,
    abandonedSessions: 0,
    totalResponses: 0,
    totalAnalytics: 0,
    pendingBrandsList: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [recentResponses, setRecentResponses] = useState<any[]>([]);
  const [isFixingAnalytics, setIsFixingAnalytics] = useState(false);
  const [fixStatus, setFixStatus] = useState<{
    step: string;
    message: string;
    missingCount?: number;
    triggeredCount?: number;
  } | null>(null);

  useEffect(() => {
    // 초기 로딩
    loadStats(false);
    loadRecentResponses();
    
    // 30초마다 자동 새로고침 (silent 모드 - 로딩 상태 변경 없이)
    const interval = setInterval(() => {
      loadStats(true); // silent 모드로 상태만 업데이트
      loadRecentResponses();
    }, 30000);
    
    return () => clearInterval(interval);
  }, []);

  async function loadRecentResponses() {
    try {
      const response = await fetch('/api/admin/responses/recent');
      if (!response.ok) {
        throw new Error('Failed to load recent responses');
      }
      const data = await response.json();
      setRecentResponses(data.responses || []);
    } catch (error) {
      console.error('Failed to load recent responses:', error);
    }
  }

  async function handleFixAnalytics() {
    setIsFixingAnalytics(true);
    setFixStatus({ step: '1단계', message: '설문 목록을 가져오는 중...' });

    try {
      // 1. 전체 설문 목록 가져오기
      const surveysResponse = await fetch('/api/admin/surveys');
      if (!surveysResponse.ok) {
        throw new Error('Failed to fetch surveys');
      }
      const surveysData = await surveysResponse.json();
      const surveys = surveysData.surveys || [];

      if (surveys.length === 0) {
        setFixStatus({
          step: '완료',
          message: '복구할 설문이 없습니다.',
        });
        setIsFixingAnalytics(false);
        return;
      }

      setFixStatus({ step: '2단계', message: '누락된 analytics를 찾는 중...' });

      // 2. 각 설문의 각 purpose에 대해 누락된 analytics 찾기 및 복구
      let totalMissing = 0;
      let totalTriggered = 0;
      const errors: string[] = [];

      for (const survey of surveys) {
        const purposes = survey.purposes || [];
        if (purposes.length === 0) continue;

        for (const purpose of purposes) {
          setFixStatus({
            step: '2단계',
            message: `${survey.name} (${purpose}) 처리 중...`,
          });

          try {
            const fixResponse = await fetch('/api/admin/analytics/fix-missing', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                surveyId: survey.id,
                purpose: purpose,
              }),
            });

            if (!fixResponse.ok) {
              const errorData = await fixResponse.json();
              errors.push(`${survey.name} (${purpose}): ${errorData.error || 'Unknown error'}`);
              continue;
            }

            const fixData = await fixResponse.json();
            totalMissing += fixData.missingCount || 0;
            totalTriggered += fixData.triggeredCount || 0;

            // 작은 딜레이로 서버 부하 방지
            await new Promise(resolve => setTimeout(resolve, 500));
          } catch (error: any) {
            errors.push(`${survey.name} (${purpose}): ${error.message}`);
          }
        }
      }

      setFixStatus({
        step: '완료',
        message: '모든 설문의 analytics 복구를 완료했습니다.',
        missingCount: totalMissing,
        triggeredCount: totalTriggered,
      });

      // 통계 새로고침
      setTimeout(() => {
        loadStats(true);
      }, 2000);
    } catch (error: any) {
      setFixStatus({
        step: '에러',
        message: `복구 중 오류가 발생했습니다: ${error.message}`,
      });
    } finally {
      setIsFixingAnalytics(false);
    }
  }

  async function loadStats(silent: boolean = false) {
    try {
      // 첫 로딩이 아니면 로딩 상태를 변경하지 않음 (silent 모드)
      if (!silent) {
        setIsLoading(true);
      }

      const response = await fetch('/api/admin/users/stats', {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Failed to load stats');
      }
      const data = await response.json();
      setStats(data.stats);
    } catch (error) {
      console.error('Failed to load stats:', error);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="Admin Dashboard"
        description="System overview and management"
      />

      {/* 승인 대기중인 브랜드 - 강조 섹션 (맨 위) */}
      {stats.pendingApprovals > 0 && (
        <Card className="mb-6 border-2 border-orange-500 bg-gradient-to-r from-orange-50 to-red-50 animate-slide-in">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                  <AlertCircle className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-orange-900">승인 대기중인 브랜드</h2>
                  <p className="text-sm text-orange-700">{stats.pendingApprovals}개의 브랜드가 승인을 기다리고 있습니다</p>
                </div>
              </div>
              <Link
                href="/admin/users?status=pending"
                className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-semibold shadow-md"
              >
                승인하기 →
              </Link>
            </div>
            
            {/* 승인 대기중인 브랜드 목록 */}
            <div className="space-y-2 mt-4">
              {stats.pendingBrandsList.slice(0, 5).map((brand) => (
                <div
                  key={brand.id}
                  className="flex items-center justify-between p-3 bg-white rounded-lg border border-orange-200 hover:shadow-md transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center text-white font-semibold text-sm">
                      {brand.brand_name?.[0]?.toUpperCase() || brand.name[0]?.toUpperCase() || '?'}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{brand.brand_name || brand.name}</p>
                      <p className="text-xs text-slate-500">{brand.email}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">
                    {new Date(brand.created_at).toLocaleDateString()}
                  </div>
                </div>
              ))}
              {stats.pendingBrandsList.length > 5 && (
                <p className="text-sm text-orange-700 text-center pt-2">
                  + {stats.pendingBrandsList.length - 5}개 더 보기
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* 주요 통계 카드 - 일렬 배치 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {/* 1. Total Users (어드민/슈퍼어드민 분리) */}
        <Card className="animate-slide-in" style={{ animationDelay: '0ms' }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-slate-500">Total Users</p>
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900 mb-2">{stats.totalUsers.toLocaleString()}</p>
            <div className="space-y-1 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span>일반</span>
                <span className="font-semibold text-slate-700">{stats.regularUsers}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>브랜드</span>
                <span className="font-semibold text-slate-700">{stats.brandUsers}</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-red-600">관리자</span>
                <span className="font-semibold text-red-700">{stats.adminUsers + stats.superAdminUsers}</span>
              </div>
              <div className="flex items-center justify-between text-xs pl-2">
                <span className="text-slate-400">- Super</span>
                <span className="text-slate-600">{stats.superAdminUsers}</span>
              </div>
              <div className="flex items-center justify-between text-xs pl-2">
                <span className="text-slate-400">- Admin</span>
                <span className="text-slate-600">{stats.adminUsers}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* 2. Brand Users */}
        <Card className="animate-slide-in" style={{ animationDelay: '50ms' }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-slate-500">Brand Users</p>
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <UserCheck className="w-5 h-5 text-green-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900 mb-2">{stats.brandUsers.toLocaleString()}</p>
            <div className="space-y-1 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span className="text-green-600">승인됨</span>
                <span className="font-semibold text-green-700">{stats.approvedBrands}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-orange-600">대기중</span>
                <span className="font-semibold text-orange-700">{stats.pendingApprovals}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* 3. Total Surveys */}
        <Card className="animate-slide-in" style={{ animationDelay: '100ms' }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-slate-500">Total Surveys</p>
              <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                <FileText className="w-5 h-5 text-purple-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900 mb-2">{stats.totalSurveys.toLocaleString()}</p>
            <div className="space-y-1 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">준비중</span>
                <span className="font-semibold text-slate-700">{stats.draftSurveys.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-purple-600">진행중</span>
                <span className="font-semibold text-purple-700">{stats.activeSurveys.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">종료됨</span>
                <span className="font-semibold text-slate-600">{stats.archivedSurveys.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* 4. Total Responses */}
        <Card className="animate-slide-in" style={{ animationDelay: '150ms' }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-slate-500">Total Responses</p>
              <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-indigo-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900 mb-2">{stats.totalResponses.toLocaleString()}</p>
            <div className="space-y-1 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span className="text-orange-600">중단된 세션</span>
                <span className="font-semibold text-orange-700">{stats.abandonedSessions.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-green-600">완료된 세션</span>
                <span className="font-semibold text-green-700">{stats.completedSessions.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* 5. Total Analytics */}
        <Card className="animate-slide-in border-2 border-purple-300 bg-gradient-to-br from-purple-50 to-indigo-50" style={{ animationDelay: '200ms' }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-purple-700">Total Analytics</p>
              <div className="w-10 h-10 bg-purple-500 rounded-full flex items-center justify-center shadow-lg">
                <FileText className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-3xl font-bold text-purple-900 mb-2">{stats.totalAnalytics.toLocaleString()}</p>
            <div className="space-y-1 text-xs text-purple-600">
              <div className="flex items-center justify-between">
                <span>분석 완료</span>
                <span className="font-semibold text-purple-700">{stats.totalAnalytics.toLocaleString()}</span>
              </div>
              {stats.completedSessions > 0 && (
                <div className="flex items-center justify-between pt-1 border-t border-purple-200">
                  <span>분석률</span>
                  <span className={`font-semibold ${((stats.totalAnalytics / stats.completedSessions) * 100) < 90 ? 'text-orange-600' : 'text-purple-700'}`}>
                    {((stats.totalAnalytics / stats.completedSessions) * 100).toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Analytics 복구 가이드 (분석률이 낮을 때) */}
      {stats.completedSessions > 0 && ((stats.totalAnalytics / stats.completedSessions) * 100) < 90 && (
        <Card className="mb-6 border-2 border-yellow-400 bg-gradient-to-r from-yellow-50 to-orange-50 animate-slide-in">
          <div className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-yellow-500 rounded-full flex items-center justify-center flex-shrink-0 shadow-lg">
                <AlertCircle className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-yellow-900 mb-2">Analytics 복구 필요</h3>
                <p className="text-sm text-yellow-800 mb-4">
                  분석률이 낮습니다 ({(stats.totalAnalytics / stats.completedSessions * 100).toFixed(1)}%). 
                  서버 문제로 인해 일부 완료된 세션이 분석되지 않았을 수 있습니다.
                </p>
                
                {!fixStatus && !isFixingAnalytics && (
                  <button
                    onClick={handleFixAnalytics}
                    disabled={isFixingAnalytics}
                    className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors font-semibold shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    자동 복구 시작
                  </button>
                )}

                {isFixingAnalytics && (
                  <div className="bg-white rounded-lg p-4 border border-yellow-200">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="inline-block w-5 h-5 border-2 border-yellow-600 border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm font-semibold text-yellow-900">{fixStatus?.step || '처리 중...'}</p>
                    </div>
                    <p className="text-sm text-yellow-800">{fixStatus?.message || 'Analytics 복구를 진행하고 있습니다...'}</p>
                  </div>
                )}

                {fixStatus && !isFixingAnalytics && (
                  <div className="bg-white rounded-lg p-4 border border-green-200 mt-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-green-900 mb-1">복구 완료</p>
                        <p className="text-sm text-green-800 mb-2">
                          {fixStatus.missingCount || 0}개의 누락된 세션을 찾아 {fixStatus.triggeredCount || 0}개의 분석 요청을 전송했습니다.
                        </p>
                        <p className="text-xs text-green-700 mt-3 pt-3 border-t border-green-200">
                          ⏰ 분석은 비동기로 처리되므로 몇 분 후 다시 확인해주세요. 
                          대시보드는 30초마다 자동으로 업데이트됩니다.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Recent Activity */}
      <Card className="mb-6 animate-slide-in" style={{ animationDelay: '300ms' }}>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Recent Activity</h2>
              <p className="text-xs text-slate-500 mt-1">Latest responses from all surveys</p>
            </div>
          </div>
          
          <div className="space-y-3">
            {recentResponses.length > 0 ? (
              recentResponses.slice(0, 5).map((response: any) => {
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
                          <span className="text-xs font-medium text-green-600">{response.brandName || 'Unknown Brand'}</span>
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
