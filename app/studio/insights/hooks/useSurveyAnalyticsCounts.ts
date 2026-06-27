'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';

/**
 * 설문별, 목적별 analytics 수를 가져오는 Hook (여러 설문지용)
 */
export function useSurveyAnalyticsCounts(surveys: Array<{ id: string; purpose: string }>) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!surveys || surveys.length === 0) {
      setCounts({});
      setLoading(false);
      return;
    }

    const fetchCounts = async () => {
      try {
        const countsMap: Record<string, number> = {};

        // 모든 survey_id와 purpose 추출
        const surveyIds = new Set<string>();
        const purposeMap = new Map<string, string>(); // survey.id -> purpose

        surveys.forEach(survey => {
          // survey.id 형식: ${surveyId}_${purpose}
          // UUID는 36자리이므로, 36자리 이후의 첫 번째 _ 위치를 찾음
          let surveyId = '';
          let purpose = '';
          
          if (survey.id.length > 36) {
            const underscoreIndex = survey.id.indexOf('_', 36);
            if (underscoreIndex !== -1) {
              surveyId = survey.id.substring(0, underscoreIndex);
              purpose = survey.id.substring(underscoreIndex + 1);
            } else {
              // _가 없으면 전체를 surveyId로 간주
              surveyId = survey.id;
              purpose = survey.purpose || '';
            }
          } else {
            // 36자리 이하면 전체를 surveyId로 간주
            surveyId = survey.id;
            purpose = survey.purpose || '';
          }
          
          if (surveyId && purpose) {
            surveyIds.add(surveyId);
            purposeMap.set(survey.id, purpose);
          }
        });

        // 한 번에 모든 analytics 조회
        if (surveyIds.size === 0) {
          surveys.forEach(survey => {
            countsMap[survey.id] = 0;
          });
        } else {
          const { data, error } = await supabase
            .from('session_analytics')
            .select('survey_id, purpose')
            .in('survey_id', Array.from(surveyIds));

          if (error) {
            surveys.forEach(survey => {
              countsMap[survey.id] = 0;
            });
          } else {
            // survey_id와 purpose별로 그룹화하여 카운트
            const countMap = new Map<string, number>();
            data?.forEach(item => {
              if (item.survey_id && item.purpose) {
                const key = `${item.survey_id}_${item.purpose}`;
                countMap.set(key, (countMap.get(key) || 0) + 1);
              }
            });

            // 각 설문지별로 카운트 설정
            surveys.forEach(survey => {
              // survey.id 형식: ${surveyId}_${purpose}
              let surveyId = '';
              let purpose = '';
              
              if (survey.id.length > 36) {
                const underscoreIndex = survey.id.indexOf('_', 36);
                if (underscoreIndex !== -1) {
                  surveyId = survey.id.substring(0, underscoreIndex);
                  purpose = survey.id.substring(underscoreIndex + 1);
                } else {
                  surveyId = survey.id;
                  purpose = survey.purpose || '';
                }
              } else {
                surveyId = survey.id;
                purpose = survey.purpose || '';
              }
              
              if (surveyId && purpose) {
                const key = `${surveyId}_${purpose}`;
                countsMap[survey.id] = countMap.get(key) || 0;
              } else {
                countsMap[survey.id] = 0;
              }
            });
          }
        }

        setCounts(countsMap);
      } catch (err) {
        const countsMap: Record<string, number> = {};
        surveys.forEach(survey => {
          countsMap[survey.id] = 0;
        });
        setCounts(countsMap);
      } finally {
        setLoading(false);
      }
    };

    fetchCounts();
  }, [surveys]);

  return { counts, loading };
}

