'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import { RealtimeChannel } from '@supabase/supabase-js';

/**
 * Session Analytics 데이터 타입
 */
export interface SessionAnalyticsData {
  id: string;
  session_uuid: string;
  session_id: string;
  survey_id: string;
  purpose: string;
  analysis_data: any; // comprehensive_analysis의 해당 purpose 데이터
  turns_analysis: any[]; // 전체 turns_analysis 배열
  total_turns: number;
  analysis_timestamp: string;
  statistical_confidence: any;
  overall_sentiment: any;
  sentiment_trend: any;
  created_at: string;
  updated_at: string;
}

/**
 * 집계된 분석 데이터 타입
 */
export interface AggregatedAnalytics {
  totalSessions: number;
  totalTurns: number;
  averageTurns: number;
  aggregatedAnalysis: any; // 목적별 집계된 분석 데이터
  sessions: SessionAnalyticsData[]; // 개별 세션 데이터
}

interface UseSessionAnalyticsResult {
  analytics: AggregatedAnalytics | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  isRealtime: boolean;
}

/**
 * Session Analytics를 Supabase에서 가져오는 Hook (실시간 업데이트 지원)
 * 
 * 설문별, 목적별로 모든 세션의 분석 데이터를 집계하여 반환합니다.
 */
export function useSessionAnalytics(
  surveyId: string,
  purpose: string,
  enableRealtime: boolean = true
): UseSessionAnalyticsResult {
  const [analytics, setAnalytics] = useState<AggregatedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRealtime, setIsRealtime] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);

      // 설문별, 목적별로 모든 세션의 분석 데이터 조회
      const { data, error: fetchError } = await supabase
        .from('session_analytics')
        .select('*')
        .eq('survey_id', surveyId)
        .eq('purpose', purpose)
        .order('analysis_timestamp', { ascending: false });

      if (fetchError) {
        throw fetchError;
      }

      if (!data || data.length === 0) {
        setAnalytics(null);
        setLoading(false);
        return;
      }

      // 데이터 집계
      // NOTE: session_analytics는 UPDATE가 반복되거나, session_uuid가 비/중복될 수 있어
      // totalSessions는 (session_uuid || session_id || id) distinct로 계산합니다.
      const sessionKeys = (data as any[])
        .map((s) => s.session_uuid || s.session_id || s.id)
        .filter((k) => typeof k === 'string' && k.trim().length > 0);
      const totalSessions = new Set(sessionKeys).size || data.length;
      const totalTurns = data.reduce((sum, item) => sum + (item.total_turns || 0), 0);
      const averageTurns = totalSessions > 0 ? totalTurns / totalSessions : 0;

      // 목적별 분석 데이터 집계 (평균, 합계 등)
      const aggregatedAnalysis = aggregateAnalysisData(data, purpose);

      setAnalytics({
        totalSessions,
        totalTurns,
        averageTurns,
        aggregatedAnalysis,
        sessions: data as SessionAnalyticsData[],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch session analytics');
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  };

  // 실시간 구독 설정
  useEffect(() => {
    if (!surveyId || !purpose || !enableRealtime) {
      return;
    }

    // 기존 채널 정리
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    // 실시간 구독 설정
    const channel = supabase
      .channel(`session-analytics-${surveyId}-${purpose}`)
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE 모두 감지
          schema: 'public',
          table: 'session_analytics',
          filter: `survey_id=eq.${surveyId}`,
        },
        (payload) => {
          
          // purpose가 일치하는 경우에만 업데이트
          const updatedData = payload.new as any;
          if (updatedData && updatedData.purpose === purpose) {
            // 데이터 새로고침
            fetchAnalytics();
          } else if (payload.eventType === 'DELETE') {
            // 삭제된 경우 새로고침
            fetchAnalytics();
          }
        }
      )
      .subscribe((status) => {
        setIsRealtime(status === 'SUBSCRIBED');
      });

    channelRef.current = channel;

    // 초기 데이터 로드
    fetchAnalytics();

    // 정리 함수
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      setIsRealtime(false);
    };
  }, [surveyId, purpose, enableRealtime]);

  return {
    analytics,
    loading,
    error,
    refresh: fetchAnalytics,
    isRealtime,
  };
}

/**
 * 분석 데이터 집계 함수
 */
function aggregateAnalysisData(
  sessions: any[],
  purpose: string
): any {
  if (sessions.length === 0) {
    return null;
  }

  // 모든 세션의 analysis_data를 집계
  const analysisDataList = sessions.map(s => s.analysis_data).filter(Boolean);

  if (analysisDataList.length === 0) {
    return null;
  }

  // 공통 필드 집계
  const aggregated: any = {
    total_turns: analysisDataList.reduce((sum, d) => sum + (d.total_turns || 0), 0),
    statistical_confidence: aggregateStatisticalConfidence(analysisDataList),
    overall_sentiment: aggregateOverallSentiment(analysisDataList),
    sentiment_trend: aggregateSentimentTrend(analysisDataList),
  };

  // 목적별 특정 필드 집계
  if (purpose === 'product_decision') {
    aggregated.repurchase_intent_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.repurchase_intent_turns || 0),
      0
    );
    aggregated.complaint_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.complaint_turns || 0),
      0
    );
    aggregated.improvement_request_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.improvement_request_turns || 0),
      0
    );
    // complaint_types 집계
    aggregated.complaint_types = aggregateComplaintTypes(analysisDataList);
  } else if (purpose === 'message_decision') {
    aggregated.expectation_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.expectation_turns || 0),
      0
    );
    aggregated.alignment_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.alignment_turns || 0),
      0
    );
    aggregated.expectation_gap_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.expectation_gap_turns || 0),
      0
    );
  } else if (purpose === 'portfolio_decision') {
    aggregated.position_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.position_turns || 0),
      0
    );
    aggregated.switching_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.switching_turns || 0),
      0
    );
    aggregated.comparison_turns = analysisDataList.reduce(
      (sum, d) => sum + (d.comparison_turns || 0),
      0
    );
  }

  return aggregated;
}

/**
 * 통계적 신뢰도 집계
 */
function aggregateStatisticalConfidence(analysisDataList: any[]): any {
  const confidences = analysisDataList
    .map(d => d.statistical_confidence)
    .filter(Boolean);

  if (confidences.length === 0) {
    return null;
  }

  const avgConfidenceScore = confidences.reduce(
    (sum, c) => sum + (c.confidence_score || 0),
    0
  ) / confidences.length;

  const avgSampleSize = confidences.reduce(
    (sum, c) => sum + (c.sample_size || 0),
    0
  ) / confidences.length;

  return {
    confidence_score: avgConfidenceScore,
    confidence_level: getConfidenceLevel(avgConfidenceScore),
    reliable: avgConfidenceScore >= 0.5,
    sample_size: Math.round(avgSampleSize),
  };
}

/**
 * 전체 감정 분석 집계
 */
function aggregateOverallSentiment(analysisDataList: any[]): any {
  const sentiments = analysisDataList
    .map(d => d.overall_sentiment)
    .filter(Boolean);

  if (sentiments.length === 0) {
    return null;
  }

  const avgScore = sentiments.reduce(
    (sum, s) => sum + (s.average_score || 0),
    0
  ) / sentiments.length;

  const totalPositive = sentiments.reduce(
    (sum, s) => sum + (s.positive_count || 0),
    0
  );

  const totalNegative = sentiments.reduce(
    (sum, s) => sum + (s.negative_count || 0),
    0
  );

  // 키워드 집계 (중복 제거)
  const allPositiveKeywords = new Set<string>();
  const allNegativeKeywords = new Set<string>();
  sentiments.forEach(s => {
    (s.positive_keywords || []).forEach((k: string) => allPositiveKeywords.add(k));
    (s.negative_keywords || []).forEach((k: string) => allNegativeKeywords.add(k));
  });

  return {
    average_score: avgScore,
    positive_count: totalPositive,
    negative_count: totalNegative,
    sentiment_ratio: totalPositive + totalNegative > 0
      ? (totalPositive / (totalPositive + totalNegative)) * 100
      : 0,
    positive_keywords: Array.from(allPositiveKeywords),
    negative_keywords: Array.from(allNegativeKeywords),
  };
}

/**
 * 감정 트렌드 집계
 */
function aggregateSentimentTrend(analysisDataList: any[]): any {
  const trends = analysisDataList
    .map(d => d.sentiment_trend)
    .filter(Boolean);

  if (trends.length === 0) {
    return null;
  }

  const avgEarly = trends.reduce(
    (sum, t) => sum + (t.early_average || 0),
    0
  ) / trends.length;

  const avgLate = trends.reduce(
    (sum, t) => sum + (t.late_average || 0),
    0
  ) / trends.length;

  const change = avgLate - avgEarly;

  return {
    early_average: avgEarly,
    late_average: avgLate,
    change: change,
    trend: change > 0.1 ? 'improving' : change < -0.1 ? 'declining' : 'stable',
  };
}

/**
 * 불만 유형 집계 (Product Decision)
 */
function aggregateComplaintTypes(analysisDataList: any[]): any {
  const complaintTypes: Record<string, number> = {};

  analysisDataList.forEach(d => {
    if (d.complaint_types) {
      Object.entries(d.complaint_types).forEach(([type, count]) => {
        complaintTypes[type] = (complaintTypes[type] || 0) + (count as number);
      });
    }
  });

  return complaintTypes;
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

