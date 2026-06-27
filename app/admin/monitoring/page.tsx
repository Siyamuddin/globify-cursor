'use client';

import { useEffect, useState } from 'react';
import { Activity, Database, TrendingUp, Clock, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

interface MonitoringData {
  database: {
    totalUsers: number;
    totalBrands: number;
    totalSurveys: number;
    totalResponses: number;
    totalSessions: number;
    estimatedSizeKB: number;
  };
  recentActivity: {
    usersLast24h: number;
    surveysLast24h: number;
    responsesLast24h: number;
    sessionsCompletedLast24h: number;
  };
  performance: {
    completionRate: number;
    avgResponsesPerSurvey: number;
    apiResponseTimeMs: number;
  };
  health: {
    status: string;
    lastChecked: string;
  };
}

export default function MonitoringPage() {
  const { profile } = useAuth();
  const [monitoring, setMonitoring] = useState<MonitoringData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  useEffect(() => {
    loadMonitoring();
    // 30초마다 자동 새로고침
    const interval = setInterval(() => {
      loadMonitoring(true);
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  async function loadMonitoring(silent = false) {
    try {
      if (!silent) setIsLoading(true);
      const response = await fetch('/api/admin/monitoring');
      if (!response.ok) {
        throw new Error('Failed to load monitoring data');
      }
      const data = await response.json();
      setMonitoring(data.monitoring);
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Failed to load monitoring data:', error);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  function formatSize(kb: number) {
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1)} MB`;
    return `${(kb / (1024 * 1024)).toFixed(1)} GB`;
  }

  function getHealthStatus(status: string) {
    if (status === 'healthy') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
          <CheckCircle className="w-3 h-3" />
          정상
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
        <AlertCircle className="w-3 h-3" />
        경고
      </span>
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading monitoring data...</p>
        </div>
      </div>
    );
  }

  if (!monitoring) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <Card>
          <div className="p-6 text-center">
            <p className="text-red-600">Failed to load monitoring data</p>
            <button
              onClick={() => loadMonitoring()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <PageHeader
          title="System Monitoring"
          description="시스템 건강 상태 및 성능 모니터링"
        />
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-500">
            마지막 업데이트: {lastUpdated.toLocaleTimeString('ko-KR')}
          </span>
          <button
            onClick={() => loadMonitoring()}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            새로고침
          </button>
        </div>
      </div>

      {/* 시스템 건강 상태 */}
      <Card className="mb-6">
        <div className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-1">시스템 상태</h3>
              <p className="text-sm text-slate-600">전체 시스템 건강 상태</p>
            </div>
            {getHealthStatus(monitoring.health.status)}
          </div>
        </div>
      </Card>

      {/* 데이터베이스 통계 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <Database className="w-8 h-8 text-blue-600" />
              <span className="text-2xl font-bold text-slate-900">
                {formatSize(monitoring.database.estimatedSizeKB)}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 mb-1">예상 DB 크기</h3>
            <p className="text-xs text-slate-500">전체 데이터베이스 크기 추정치</p>
          </div>
        </Card>

        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <Activity className="w-8 h-8 text-green-600" />
              <span className="text-2xl font-bold text-slate-900">
                {monitoring.performance.completionRate.toFixed(1)}%
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 mb-1">설문 완료율</h3>
            <p className="text-xs text-slate-500">완료된 세션 비율</p>
          </div>
        </Card>

        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <Clock className="w-8 h-8 text-purple-600" />
              <span className="text-2xl font-bold text-slate-900">
                {monitoring.performance.apiResponseTimeMs}ms
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700 mb-1">API 응답 시간</h3>
            <p className="text-xs text-slate-500">마지막 요청 처리 시간</p>
          </div>
        </Card>
      </div>

      {/* 데이터베이스 상세 통계 */}
      <Card className="mb-6">
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">데이터베이스 통계</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <p className="text-2xl font-bold text-slate-900">{monitoring.database.totalUsers.toLocaleString()}</p>
              <p className="text-sm text-slate-600">사용자</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{monitoring.database.totalBrands.toLocaleString()}</p>
              <p className="text-sm text-slate-600">브랜드</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{monitoring.database.totalSurveys.toLocaleString()}</p>
              <p className="text-sm text-slate-600">설문</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{monitoring.database.totalResponses.toLocaleString()}</p>
              <p className="text-sm text-slate-600">응답</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{monitoring.database.totalSessions.toLocaleString()}</p>
              <p className="text-sm text-slate-600">세션</p>
            </div>
          </div>
        </div>
      </Card>

      {/* 최근 활동 (24시간) */}
      <Card className="mb-6">
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-600" />
            최근 24시간 활동
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-2xl font-bold text-blue-600">{monitoring.recentActivity.usersLast24h.toLocaleString()}</p>
              <p className="text-sm text-slate-600">신규 사용자</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-green-600">{monitoring.recentActivity.surveysLast24h.toLocaleString()}</p>
              <p className="text-sm text-slate-600">신규 설문</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-purple-600">{monitoring.recentActivity.responsesLast24h.toLocaleString()}</p>
              <p className="text-sm text-slate-600">신규 응답</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-orange-600">{monitoring.recentActivity.sessionsCompletedLast24h.toLocaleString()}</p>
              <p className="text-sm text-slate-600">완료된 세션</p>
            </div>
          </div>
        </div>
      </Card>

      {/* 성능 지표 */}
      <Card>
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">성능 지표</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm font-semibold text-slate-700 mb-2">설문당 평균 응답 수</p>
              <p className="text-3xl font-bold text-slate-900">
                {monitoring.performance.avgResponsesPerSurvey.toFixed(1)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm font-semibold text-slate-700 mb-2">API 응답 시간</p>
              <p className="text-3xl font-bold text-slate-900">
                {monitoring.performance.apiResponseTimeMs}ms
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

