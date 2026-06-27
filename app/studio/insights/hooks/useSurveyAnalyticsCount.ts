'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';

/**
 * 설문별, 목적별 analytics 수를 가져오는 Hook
 */
export function useSurveyAnalyticsCount(surveyId: string, purpose: string) {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!surveyId || !purpose) {
      setCount(null);
      setLoading(false);
      return;
    }

    const fetchCount = async () => {
      try {
        const { count, error } = await supabase
          .from('session_analytics')
          .select('*', { count: 'exact', head: true })
          .eq('survey_id', surveyId)
          .eq('purpose', purpose);

        if (error) {
          setCount(0);
        } else {
          setCount(count || 0);
        }
      } catch (err) {
        setCount(0);
      } finally {
        setLoading(false);
      }
    };

    fetchCount();
  }, [surveyId, purpose]);

  return { count, loading };
}

