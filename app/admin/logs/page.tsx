'use client';

import { useEffect, useState } from 'react';
import { Search, Activity, User, FileText, MessageSquare, Calendar, Filter, RefreshCw } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

interface LogEntry {
  id: string;
  type: 'user_activity' | 'survey_activity' | 'response_activity' | 'session_activity';
  action: string;
  description: string;
  user?: {
    id: string;
    email: string;
    name: string;
  };
  metadata?: any;
  timestamp: string;
}

export default function ActivityLogsPage() {
  const { profile } = useAuth();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filteredLogs, setFilteredLogs] = useState<LogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('7d'); // 7d, 30d, 90d, all

  useEffect(() => {
    loadLogs();
  }, [typeFilter, dateFilter]);

  useEffect(() => {
    filterLogs();
  }, [logs]);

  function getDateRange(days: string) {
    if (days === 'all') return { startDate: '', endDate: '' };
    
    const daysNum = parseInt(days);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);
    
    return {
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
    };
  }

  async function loadLogs() {
    try {
      setIsLoading(true);
      const { startDate, endDate } = getDateRange(dateFilter);
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.set('type', typeFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('limit', '100');

      const response = await fetch(`/api/admin/logs?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load logs');
      }
      const data = await response.json();
      setLogs(data.logs || []);
    } catch (error) {
      console.error('Failed to load logs:', error);
    } finally {
      setIsLoading(false);
    }
  }

  function filterLogs() {
    setFilteredLogs(logs);
  }

  function getTypeIcon(type: string) {
    switch (type) {
      case 'user_activity':
        return <User className="w-4 h-4" />;
      case 'survey_activity':
        return <FileText className="w-4 h-4" />;
      case 'response_activity':
        return <MessageSquare className="w-4 h-4" />;
      case 'session_activity':
        return <Activity className="w-4 h-4" />;
      default:
        return <Activity className="w-4 h-4" />;
    }
  }

  function getTypeBadge(type: string) {
    const typeConfig: Record<string, { label: string; color: string; bgColor: string }> = {
      user_activity: { label: '사용자', color: 'text-blue-700', bgColor: 'bg-blue-100' },
      survey_activity: { label: '설문', color: 'text-green-700', bgColor: 'bg-green-100' },
      response_activity: { label: '응답', color: 'text-purple-700', bgColor: 'bg-purple-100' },
      session_activity: { label: '세션', color: 'text-orange-700', bgColor: 'bg-orange-100' },
    };

    const config = typeConfig[type] || typeConfig.user_activity;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.color} ${config.bgColor}`}>
        {config.label}
      </span>
    );
  }

  function formatTimestamp(timestamp: string) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '방금 전';
    if (diffMins < 60) return `${diffMins}분 전`;
    if (diffHours < 24) return `${diffHours}시간 전`;
    if (diffDays < 7) return `${diffDays}일 전`;
    
    return date.toLocaleString('ko-KR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading activity logs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="Activity Logs"
        description="시스템 활동 로그 및 이벤트 추적"
      />

      {/* 필터 */}
      <Card className="mb-6">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 타입 필터 */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Types</option>
              <option value="user_activity">사용자 활동</option>
              <option value="survey_activity">설문 활동</option>
              <option value="response_activity">응답 활동</option>
              <option value="session_activity">세션 활동</option>
            </select>

            {/* 날짜 필터 */}
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="7d">최근 7일</option>
              <option value="30d">최근 30일</option>
              <option value="90d">최근 90일</option>
              <option value="all">전체</option>
            </select>

            {/* 새로고침 버튼 */}
            <button
              onClick={loadLogs}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>
      </Card>

      {/* 로그 목록 */}
      <Card>
        <div className="divide-y divide-slate-200">
          {filteredLogs.length > 0 ? (
            filteredLogs.map((log) => (
              <div key={log.id} className="p-4 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-4">
                  {/* 아이콘 */}
                  <div className="flex-shrink-0 mt-1">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                      {getTypeIcon(log.type)}
                    </div>
                  </div>

                  {/* 내용 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {getTypeBadge(log.type)}
                      <span className="text-sm font-medium text-slate-900">{log.description}</span>
                    </div>
                    
                    {log.user && (
                      <p className="text-xs text-slate-500 mb-1">
                        사용자: {log.user.name} ({log.user.email})
                      </p>
                    )}

                    {log.metadata && (
                      <div className="text-xs text-slate-500 space-y-1">
                        {log.metadata.surveyName && (
                          <p>설문: {log.metadata.surveyName}</p>
                        )}
                        {log.metadata.brandName && (
                          <p>브랜드: {log.metadata.brandName}</p>
                        )}
                        {log.metadata.role && (
                          <p>역할: {log.metadata.role}</p>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-slate-400 mt-2">
                      {formatTimestamp(log.timestamp)}
                    </p>
                  </div>

                  {/* 타임스탬프 */}
                  <div className="flex-shrink-0 text-xs text-slate-400">
                    {new Date(log.timestamp).toLocaleString('ko-KR', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 text-center text-slate-500">
              No activity logs found
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

