'use client';

import { useEffect, useState } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { TrendingUp, Users, FileText, MessageSquare, BarChart3, RefreshCw } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

interface AnalyticsData {
  period: string;
  dailyUserActivity: Record<string, number>;
  dailyCompletion: Record<string, { started: number; completed: number }>;
  brandPerformance: Array<{
    brandId: string;
    brandName: string;
    surveyCount: number;
    responseCount: number;
  }>;
  responseQuality: {
    sentiment: {
      positive: number;
      neutral: number;
      negative: number;
      total: number;
    };
    avgIntentScore: number;
  };
  monthlyRetention: Record<string, { new: number; active: number }>;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function AnalyticsPage() {
  const { profile } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  useEffect(() => {
    loadAnalytics();
  }, [period]);

  async function loadAnalytics() {
    try {
      setIsLoading(true);
      const response = await fetch(`/api/admin/analytics?period=${period}`);
      if (!response.ok) {
        throw new Error('Failed to load analytics');
      }
      const data = await response.json();
      setAnalytics(data.analytics);
    } catch (error) {
      console.error('Failed to load analytics:', error);
    } finally {
      setIsLoading(false);
    }
  }

  // 차트 데이터 변환
  const userActivityChartData = analytics
    ? Object.entries(analytics.dailyUserActivity)
        .map(([date, count]) => ({
          date: new Date(date).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }),
          count,
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  const completionChartData = analytics
    ? Object.entries(analytics.dailyCompletion)
        .map(([date, data]) => ({
          date: new Date(date).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }),
          started: data.started,
          completed: data.completed,
          rate: data.started > 0 ? ((data.completed / data.started) * 100).toFixed(1) : 0,
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  const brandChartData = analytics
    ? analytics.brandPerformance.map((brand) => ({
        name: brand.brandName.length > 15 ? brand.brandName.substring(0, 15) + '...' : brand.brandName,
        responses: brand.responseCount,
        surveys: brand.surveyCount,
      }))
    : [];

  const sentimentChartData = analytics
    ? [
        { name: '긍정', value: analytics.responseQuality.sentiment.positive },
        { name: '중립', value: analytics.responseQuality.sentiment.neutral },
        { name: '부정', value: analytics.responseQuality.sentiment.negative },
      ].filter((item) => item.value > 0)
    : [];

  const retentionChartData = analytics
    ? Object.entries(analytics.monthlyRetention)
        .map(([month, data]) => ({
          month,
          신규: data.new,
          활성: data.active,
          유지율: data.new > 0 ? ((data.active / data.new) * 100).toFixed(1) : 0,
        }))
        .sort((a, b) => a.month.localeCompare(b.month))
        .slice(-12) // 최근 12개월
    : [];

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <Card>
          <div className="p-6 text-center">
            <p className="text-red-600">Failed to load analytics data</p>
            <button
              onClick={() => loadAnalytics()}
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
          title="Analytics Dashboard"
          description="전체 시스템 데이터 분석 및 인사이트"
        />
        <div className="flex items-center gap-4">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as '7d' | '30d' | '90d' | 'all')}
            className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="7d">최근 7일</option>
            <option value="30d">최근 30일</option>
            <option value="90d">최근 90일</option>
            <option value="all">전체</option>
          </select>
          <button
            onClick={() => loadAnalytics()}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            새로고침
          </button>
        </div>
      </div>

      {/* 요약 통계 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-2">
              <Users className="w-8 h-8 text-blue-600" />
              <span className="text-2xl font-bold text-slate-900">
                {Object.values(analytics.dailyUserActivity).reduce((a, b) => a + b, 0).toLocaleString()}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">신규 사용자</h3>
            <p className="text-xs text-slate-500">선택한 기간 동안</p>
          </div>
        </Card>

        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-2">
              <FileText className="w-8 h-8 text-green-600" />
              <span className="text-2xl font-bold text-slate-900">
                {Object.values(analytics.dailyCompletion).reduce((a, b) => a + b.completed, 0).toLocaleString()}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">완료된 설문</h3>
            <p className="text-xs text-slate-500">선택한 기간 동안</p>
          </div>
        </Card>

        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-2">
              <MessageSquare className="w-8 h-8 text-purple-600" />
              <span className="text-2xl font-bold text-slate-900">
                {analytics.responseQuality.sentiment.total.toLocaleString()}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">총 응답 수</h3>
            <p className="text-xs text-slate-500">선택한 기간 동안</p>
          </div>
        </Card>

        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-8 h-8 text-orange-600" />
              <span className="text-2xl font-bold text-slate-900">
                {analytics.responseQuality.avgIntentScore.toFixed(1)}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">평균 의도 점수</h3>
            <p className="text-xs text-slate-500">응답 품질 지표</p>
          </div>
        </Card>
      </div>

      {/* 시간대별 사용자 활동 */}
      <Card className="mb-6">
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">시간대별 사용자 활동</h3>
          {userActivityChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={userActivityChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-center text-slate-500 py-12">데이터가 없습니다</p>
          )}
        </div>
      </Card>

      {/* 설문 완료율 추이 */}
      <Card className="mb-6">
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">설문 완료율 추이</h3>
          {completionChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={completionChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="started" stroke="#3b82f6" name="시작" />
                <Line type="monotone" dataKey="completed" stroke="#10b981" name="완료" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-center text-slate-500 py-12">데이터가 없습니다</p>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* 브랜드별 성과 비교 */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">브랜드별 성과 (상위 10개)</h3>
            {brandChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={brandChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={120} />
                  <Tooltip />
                  <Bar dataKey="responses" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-slate-500 py-12">데이터가 없습니다</p>
            )}
          </div>
        </Card>

        {/* 응답 감정 분포 */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">응답 감정 분포</h3>
            {sentimentChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={sentimentChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${percent ? (percent * 100).toFixed(1) : 0}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {sentimentChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-slate-500 py-12">데이터가 없습니다</p>
            )}
          </div>
        </Card>
      </div>

      {/* 사용자 유지율 */}
      <Card>
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">월별 사용자 유지율 (최근 12개월)</h3>
          {retentionChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={retentionChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="신규" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="활성" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-center text-slate-500 py-12">데이터가 없습니다</p>
          )}
        </div>
      </Card>
    </div>
  );
}

