'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import { SurveyInsights } from '@/lib/analytics/types';
import { RealtimeChannel } from '@supabase/supabase-js';

interface UseSurveyInsightsResult {
  insights: SurveyInsights | null;
  totalResponses: number | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  isRealtime: boolean; // 실시간 업데이트 활성화 여부
}

/**
 * Survey Insights를 Supabase에서 가져오는 Hook (실시간 업데이트 지원)
 * 
 * Supabase Realtime을 통해 survey_insights 테이블의 변경을 감지하고
 * 자동으로 데이터를 업데이트합니다.
 */
export function useSurveyInsights(
  surveyId: string, 
  purpose: string,
  enableRealtime: boolean = true
): UseSurveyInsightsResult {
  const [insights, setInsights] = useState<SurveyInsights | null>(null);
  const [totalResponses, setTotalResponses] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRealtime, setIsRealtime] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const fetchInsights = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('survey_insights')
        .select('insights_data, total_responses, last_analyzed_at')
        .eq('survey_id', surveyId)
        .eq('purpose', purpose)
        .is('campaign_id', null)
        .single();

      if (fetchError) {
        if (fetchError.code === 'PGRST116') {
          // 데이터가 없는 경우
          setInsights(null);
          setTotalResponses(null);
          setLoading(false);
          return;
        }
        throw fetchError;
      }

      if (data && data.insights_data) {
        setInsights(data.insights_data as SurveyInsights);
        setTotalResponses(data.total_responses || null);
      } else {
        setInsights(null);
        setTotalResponses(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch insights');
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
      .channel(`survey-insights-${surveyId}-${purpose}`)
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE 모두 감지
          schema: 'public',
          table: 'survey_insights',
          filter: `survey_id=eq.${surveyId}`,
        },
        (payload) => {
          
          // purpose가 일치하는 경우에만 업데이트
          const updatedData = payload.new as any;
          if (updatedData && updatedData.purpose === purpose) {
            if (updatedData.insights_data) {
              setInsights(updatedData.insights_data as SurveyInsights);
              setTotalResponses(updatedData.total_responses || null);
            }
          } else if (payload.eventType === 'DELETE') {
            // 삭제된 경우 초기화
            setInsights(null);
            setTotalResponses(null);
          }
        }
      )
      .subscribe((status) => {
        setIsRealtime(status === 'SUBSCRIBED');
      });

    channelRef.current = channel;

    // 초기 데이터 로드
    fetchInsights();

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
    insights,
    totalResponses,
    loading,
    error,
    refresh: fetchInsights,
    isRealtime,
  };
        }


