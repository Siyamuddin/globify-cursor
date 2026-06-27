'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SessionAnalyticsData } from './useSessionAnalytics';

/**
 * 설문의 모든 purposes에 대한 Session Analytics를 가져오는 Hook
 * Global Overview와 Voice-Specific Insights에 사용
 */
export function useAllSessionAnalytics(
  surveyId: string,
  enableRealtime: boolean = true
) {
  const [allAnalytics, setAllAnalytics] = useState<SessionAnalyticsData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRealtime, setIsRealtime] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const fetchAllAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);

      // 설문의 모든 purposes에 대한 분석 데이터 조회
      const { data, error: fetchError } = await supabase
        .from('session_analytics')
        .select('*')
        .eq('survey_id', surveyId)
        .order('analysis_timestamp', { ascending: false });

      if (fetchError) {
        throw fetchError;
      }

      const analyticsData = (data || []) as SessionAnalyticsData[];
      setAllAnalytics(analyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch analytics');
      setAllAnalytics([]);
    } finally {
      setLoading(false);
    }
  };

  // 실시간 구독 설정
  useEffect(() => {
    if (!surveyId || !enableRealtime) {
      return;
    }

    // 기존 채널 정리
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    // 실시간 구독 설정
    const channel = supabase
      .channel(`all-session-analytics-${surveyId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_analytics',
          filter: `survey_id=eq.${surveyId}`,
        },
        (payload) => {
          fetchAllAnalytics();
        }
      )
      .subscribe((status) => {
        setIsRealtime(status === 'SUBSCRIBED');
      });

    channelRef.current = channel;

    // 초기 데이터 로드
    fetchAllAnalytics();

    // 정리 함수
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      setIsRealtime(false);
    };
  }, [surveyId, enableRealtime]);

  // 집계된 데이터 계산
  // NOTE: 최근 데이터에서 session_uuid가 비거나 중복되는 경우가 있어,
  // totalSessions 계산은 session_uuid -> session_id -> id 순서로 fallback 합니다.
  const aggregated = allAnalytics.length > 0 ? (() => {
    const sessionKeys = allAnalytics
      .map((a) => a.session_uuid || a.session_id || a.id)
      .filter((k) => typeof k === 'string' && k.trim().length > 0);
    const uniqueSessionCount = new Set(sessionKeys).size || allAnalytics.length;
    const totalTurns = allAnalytics.reduce((sum, a) => sum + (a.total_turns || 0), 0);

    return {
      totalSessions: uniqueSessionCount,
      totalTurns,
      averageTurns: uniqueSessionCount > 0 ? totalTurns / uniqueSessionCount : 0,
    latestAnalysisTimestamp: allAnalytics[0]?.analysis_timestamp || null,
    // 통계적 신뢰도 집계 (가장 최근 데이터 사용)
    statisticalConfidence: allAnalytics[0]?.statistical_confidence || null,
    // 전체 감정 집계
    overallSentiment: aggregateOverallSentiment(allAnalytics),
    // 감정 트렌드 집계
    sentimentTrend: allAnalytics[0]?.sentiment_trend || null,
    // 모든 turns_analysis 합치기
    allTurnsAnalysis: (() => {
      const combined = allAnalytics.flatMap(a => {
        // turns_analysis가 배열인지 확인하고 처리
        if (!a.turns_analysis) return [];
        if (Array.isArray(a.turns_analysis)) {
          return a.turns_analysis;
        }
        // 배열이 아닌 경우 (단일 객체 또는 문자열) 처리
        if (typeof a.turns_analysis === 'string') {
          try {
            const parsed = JSON.parse(a.turns_analysis);
            return Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            return [];
          }
        }
        // 단일 객체인 경우 배열로 변환
        return [a.turns_analysis];
      });


      return combined;
    })(),
    // purposes 목록
    purposes: Array.from(new Set(allAnalytics.map(a => a.purpose))),
    };
  })() : null;

  return {
    allAnalytics,
    aggregated,
    loading,
    error,
    refresh: fetchAllAnalytics,
    isRealtime,
  };
}

/**
 * 전체 감정 집계
 */
function aggregateOverallSentiment(analytics: SessionAnalyticsData[]): any {
  if (analytics.length === 0) return null;

  let totalScore = 0;
  let totalPositive = 0;
  let totalNegative = 0;
  let count = 0;

  analytics.forEach(a => {
    if (a.overall_sentiment) {
      totalScore += a.overall_sentiment.average_score || 0;
      totalPositive += a.overall_sentiment.positive_count || 0;
      totalNegative += a.overall_sentiment.negative_count || 0;
      count++;
    }
  });

  if (count === 0) return null;

  return {
    average_score: totalScore / count,
    positive_count: totalPositive,
    negative_count: totalNegative,
    sentiment_ratio: (totalPositive + totalNegative) > 0
      ? (totalPositive / (totalPositive + totalNegative)) * 100
      : 0,
  };
}

