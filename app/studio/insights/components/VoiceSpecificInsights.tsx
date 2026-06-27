'use client';

import { useEffect, useRef, useState } from 'react';
import Card from '@/app/shared/components/Card';
import ChartCard from '../../components/ChartCard';
import Badge from '@/app/shared/components/Badge';
import { Info } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, ScatterChart, Scatter, Cell, PieChart, Pie, Legend } from 'recharts';
import { SkeletonChartCard } from './SkeletonCard';
import EmptyState from './EmptyState';

interface VoiceSpecificInsightsProps {
  turnsAnalysis: any[];
  loading?: boolean;
  onInfoClick?: (title: string, description: string) => void;
}

/**
 * Voice-Specific Insights 컴포넌트
 * 보이스 설문만이 제공할 수 있는 인사이트를 시각화
 */
export default function VoiceSpecificInsights({
  turnsAnalysis,
  loading = false,
  onInfoClick,
}: VoiceSpecificInsightsProps) {

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonChartCard height={200} />
        <SkeletonChartCard height={200} />
        <SkeletonChartCard height={200} />
        <SkeletonChartCard height={200} />
      </div>
    );
  }

  // 코어 질문 의도 목록 (기본 질문 의도)
  const coreQuestionIntents = new Set([
    'first_impression',
    'usage_context',
    'perceived_efficacy',
    'complaint_elements',
    'improvement_request',
    'pre_use_expectation',
    'actual_impression',
    'marketing_alignment',
    'customer_language',
    'comparison_products',
    'repurchase_intent',
    'switching_context',
    'portfolio_position',
  ]);

  // 질문 의도별 감정 집계 (코어 질문 기준으로 클러스터링)
  const sentimentByQuestionIntent = (() => {
    // 코어 질문 의도별로 그룹화 (파생 질문은 코어 질문으로 통합)
    const intentMap: Record<string, { 
      sentiments: number[], 
      count: number, 
      questionText?: string,
      isCore: boolean,
      derivedCount: number
    }> = {};
    
    turnsAnalysis
      .filter((turn: any) => {
        // question_intent가 있거나 question_text가 있어야 함
        const hasIntent = turn.question_intent !== undefined && turn.question_intent !== null;
        const hasQuestionText = turn.question_text !== undefined && turn.question_text !== null;
        // sentiment 데이터가 있어야 함
        const hasSentimentData = turn.sentiment_analysis !== undefined || 
                                turn.voice_analysis?.emotion !== undefined ||
                                turn.score !== undefined;
        // 개인정보 질문 제외 (personal_info_*로 시작하는 intent)
        const isPersonalInfo = hasIntent && turn.question_intent.startsWith('personal_info_');
        return (hasIntent || hasQuestionText) && hasSentimentData && !isPersonalInfo;
      })
      .forEach((turn: any) => {
        // sentiment 계산
        let sentiment = 0;
        if (turn.sentiment_analysis) {
          const pos = turn.sentiment_analysis.positive_count || 0;
          const neg = turn.sentiment_analysis.negative_count || 0;
          const total = pos + neg;
          if (total > 0) {
            sentiment = pos / total; // 0-1 범위로 정규화
          } else if (turn.voice_analysis?.emotion?.detected === 'positive') {
            sentiment = 0.7;
          } else if (turn.voice_analysis?.emotion?.detected === 'negative') {
            sentiment = 0.3;
          } else {
            sentiment = 0.5; // neutral
          }
        } else if (turn.score !== undefined) {
          sentiment = (turn.score + 5) / 10; // -5~5 범위를 0-1로 변환
        } else if (turn.voice_analysis?.emotion) {
          const emotion = turn.voice_analysis.emotion.detected;
          if (emotion === 'positive') sentiment = 0.7;
          else if (emotion === 'negative') sentiment = 0.3;
          else sentiment = 0.5;
        }

        // 코어 질문 의도 파악
        let coreIntent: string = 'Unknown';
        const isCore = turn.question_intent && coreQuestionIntents.has(turn.question_intent);
        
        if (isCore) {
          // 코어 질문 의도가 있으면 그대로 사용
          coreIntent = turn.question_intent;
        } else if (turn.question_intent) {
          // 파생 질문이지만 question_intent가 있으면 코어 의도로 매핑 시도
          // (예: "first_impression_followup" -> "first_impression")
          const parts = turn.question_intent.split('_');
          if (parts.length >= 2) {
            const baseIntent = parts[0] + '_' + parts[1];
            if (coreQuestionIntents.has(baseIntent)) {
              coreIntent = baseIntent;
            } else {
              // 매핑 실패 시 question_intent 그대로 사용
              coreIntent = turn.question_intent;
            }
          } else {
            // 매핑 실패 시 question_intent 그대로 사용
            coreIntent = turn.question_intent;
          }
        } else {
          // question_intent가 없으면 "Unknown"으로 분류
          coreIntent = 'Unknown';
        }
        
        if (!intentMap[coreIntent]) {
          intentMap[coreIntent] = {
            sentiments: [],
            count: 0,
            questionText: turn.question_text || turn.questionText,
            isCore: isCore,
            derivedCount: 0,
          };
        }
        
        intentMap[coreIntent].sentiments.push(sentiment);
        intentMap[coreIntent].count += 1;
        if (!isCore) {
          intentMap[coreIntent].derivedCount += 1;
        }
      });

    // 질문 의도 영어 매핑
    const intentLabelMap: Record<string, string> = {
      'first_impression': 'First Impression',
      'usage_context': 'Usage Context',
      'perceived_efficacy': 'Perceived Efficacy',
      'complaint_elements': 'Complaint Elements',
      'emotional_intensity': 'Emotional Intensity',
      'improvement_request': 'Improvement Request',
      'pre_use_expectation': 'Pre-Use Expectation',
      'actual_impression': 'Actual Impression',
      'marketing_alignment': 'Marketing Alignment',
      'customer_language': 'Customer Language',
      'comparison_products': 'Comparison Products',
      'repurchase_intent': 'Repurchase Intent',
      'switching_context': 'Switching Context',
      'portfolio_position': 'Portfolio Position',
    };

    // 평균 감정 계산 및 정렬
    return Object.entries(intentMap)
      .map(([intent, data]) => {
        const avgSentiment = data.sentiments.reduce((a, b) => a + b, 0) / data.sentiments.length;
        // 질문 의도 레이블 (한글 매핑 또는 원본)
        const displayLabel = intentLabelMap[intent] || 
                           (intent.length > 20 ? intent.substring(0, 20) + '...' : intent);
        
        return {
          intent: intent,
          displayLabel: displayLabel,
          questionText: data.questionText,
          avgSentiment: avgSentiment,
          count: data.count,
          // 감정 레이블 및 이모지
          sentimentLabel: (() => {
            if (avgSentiment >= 0.7) return { text: 'Positive', emoji: '😊', color: '#10b981' };
            if (avgSentiment >= 0.4) return { text: 'Neutral', emoji: '😐', color: '#3b82f6' };
            return { text: 'Negative', emoji: '😞', color: '#ef4444' };
          })(),
        };
      })
      .filter((entry) => entry.count >= 3) // 최소 3개 응답 이상만 표시 (통계적 신뢰도)
      .sort((a, b) => b.avgSentiment - a.avgSentiment); // 감정 점수 높은 순으로 정렬
  })();

  // Voice features 추출 (실제 데이터 구조: voice_analysis 사용)
  const voiceFeatures = turnsAnalysis
    .filter((turn: any) => {
      // voice_analysis 객체가 있는지 확인
      return turn.voice_analysis !== undefined;
    })
    .map((turn: any) => {
      const va = turn.voice_analysis || {};
      
      // sentiment 계산 (위와 동일한 로직)
      let sentiment = 0;
      if (turn.sentiment_analysis) {
        const pos = turn.sentiment_analysis.positive_count || 0;
        const neg = turn.sentiment_analysis.negative_count || 0;
        const total = pos + neg;
        if (total > 0) {
          sentiment = pos / total;
        } else if (va.emotion?.detected === 'positive') {
          sentiment = 0.7;
        } else if (va.emotion?.detected === 'negative') {
          sentiment = 0.3;
        } else {
          sentiment = 0.5;
        }
      } else if (turn.score !== undefined) {
        sentiment = (turn.score + 5) / 10;
      } else if (va.emotion?.detected === 'positive') {
        sentiment = 0.7;
      } else if (va.emotion?.detected === 'negative') {
        sentiment = 0.3;
      } else {
        sentiment = 0.5;
      }

      return {
        turn: turn.turn_number || turn.turnNumber || turn.turn || 0,
        speechRate: va.speech_rate?.wpm || 0,
        hesitation: va.hesitation?.score || 0,
        silenceRatio: va.silence?.ratio || 0,
        sentiment: sentiment,
        // pitch stability: pitch의 std를 역으로 계산 (std가 낮을수록 안정적)
        pitchStability: va.pitch?.std ? Math.max(0, 1 - (va.pitch.std / 1000)) : 0,
        // energy stability: energy의 variance를 역으로 계산
        energyStability: va.energy?.variance ? Math.max(0, 1 - (va.energy.variance * 1000)) : 0,
      };
    });

  // 영어 불용어 목록 (워드클라우드에서 제외)
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
    'my', 'your', 'his', 'her', 'its', 'our', 'their', 'what', 'which', 'who', 'whom', 'whose',
    'where', 'when', 'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more', 'most', 'other', 'some',
    'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'now'
  ]);

  // 긍정/부정 키워드 추출 및 빈도수 계산
  const keywordData = (() => {
    const positiveKeywordsMap: Record<string, number> = {};
    const negativeKeywordsMap: Record<string, number> = {};
    let positiveCount = 0;
    let negativeCount = 0;
    let neutralCount = 0;

    turnsAnalysis.forEach((turn: any) => {
      // sentiment_analysis에서 키워드 추출
      if (turn.sentiment_analysis) {
        const posKeywords = turn.sentiment_analysis.positive_keywords || [];
        const negKeywords = turn.sentiment_analysis.negative_keywords || [];
        const posCount = turn.sentiment_analysis.positive_count || 0;
        const negCount = turn.sentiment_analysis.negative_count || 0;

        // 긍정 키워드 처리 (명사 중심 추출)
        posKeywords.forEach((keyword: string) => {
          if (keyword && keyword.trim()) {
            // 문장을 단어로 분리
            const words = keyword
              .toLowerCase()
              .replace(/[^\w\s]/g, ' ') // 구두점 제거
              .split(/\s+/) // 공백으로 분리
              .filter(word => {
                // 2글자 이하, 불용어, 형용사 어미 제거
                if (word.length <= 2 || stopWords.has(word)) return false;
                // 형용사 어미 제거 (-ing, -ed, -ful, -less, -ive, -ous, -y 등)
                const adjectiveSuffixes = ['ing', 'ed', 'ful', 'less', 'ive', 'ous', 'y', 'al', 'ic', 'able', 'ible'];
                const hasAdjectiveSuffix = adjectiveSuffixes.some(suffix => word.endsWith(suffix) && word.length > suffix.length + 2);
                // 너무 짧은 형용사는 제외 (예: "big", "hot" 등은 유지)
                if (hasAdjectiveSuffix && word.length > 5) return false;
                return true;
              });
            
            words.forEach(word => {
              if (word && word.trim()) {
                positiveKeywordsMap[word] = (positiveKeywordsMap[word] || 0) + 1;
              }
            });
          }
        });

        // 부정 키워드 처리 (명사 중심 추출)
        negKeywords.forEach((keyword: string) => {
          if (keyword && keyword.trim()) {
            // 문장을 단어로 분리
            const words = keyword
              .toLowerCase()
              .replace(/[^\w\s]/g, ' ') // 구두점 제거
              .split(/\s+/) // 공백으로 분리
              .filter(word => {
                // 2글자 이하, 불용어, 형용사 어미 제거
                if (word.length <= 2 || stopWords.has(word)) return false;
                // 형용사 어미 제거 (-ing, -ed, -ful, -less, -ive, -ous, -y 등)
                const adjectiveSuffixes = ['ing', 'ed', 'ful', 'less', 'ive', 'ous', 'y', 'al', 'ic', 'able', 'ible'];
                const hasAdjectiveSuffix = adjectiveSuffixes.some(suffix => word.endsWith(suffix) && word.length > suffix.length + 2);
                // 너무 짧은 형용사는 제외 (예: "bad", "dry" 등은 유지)
                if (hasAdjectiveSuffix && word.length > 5) return false;
                return true;
              });
            
            words.forEach(word => {
              if (word && word.trim()) {
                negativeKeywordsMap[word] = (negativeKeywordsMap[word] || 0) + 1;
              }
            });
          }
        });

        // 감정 카운트 집계
        if (posCount > negCount) positiveCount++;
        else if (negCount > posCount) negativeCount++;
        else neutralCount++;
      }
    });

    // 빈도수 기준으로 정렬하고 상위 키워드만 선택
    const positiveKeywords = Object.entries(positiveKeywordsMap)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 30); // 상위 30개

    const negativeKeywords = Object.entries(negativeKeywordsMap)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 30); // 상위 30개

    // 최대 빈도수 계산 (크기 조정용)
    const maxPositiveCount = positiveKeywords.length > 0 ? positiveKeywords[0].count : 1;
    const maxNegativeCount = negativeKeywords.length > 0 ? negativeKeywords[0].count : 1;

    return {
      positiveKeywords: positiveKeywords.map(k => ({
        ...k,
        size: Math.max(12, Math.min(32, 12 + (k.count / maxPositiveCount) * 20)), // 12-32px
      })),
      negativeKeywords: negativeKeywords.map(k => ({
        ...k,
        size: Math.max(12, Math.min(32, 12 + (k.count / maxNegativeCount) * 20)), // 12-32px
      })),
      sentimentDistribution: {
        positive: positiveCount,
        negative: negativeCount,
        neutral: neutralCount,
        total: positiveCount + negativeCount + neutralCount,
      },
    };
  })();

  // Hesitation 분석
  const hesitationData = voiceFeatures
    .filter((v: any) => v.hesitation > 0)
    .sort((a: any, b: any) => b.hesitation - a.hesitation)
    .slice(0, 10);

  // Emotion × Voice Alignment
  const alignmentData = voiceFeatures
    .filter((v: any) => v.sentiment > 0 && (v.pitchStability > 0 || v.energyStability > 0))
    .map((v: any) => ({
      sentiment: v.sentiment,
      stability: (v.pitchStability + v.energyStability) / 2,
      turn: v.turn,
    }));

  // Response Reliability (dual transcription) - 실제 데이터 구조: dual_transcription_analysis 사용
  const reliabilityData = turnsAnalysis
    .filter((turn: any) => {
      // dual_transcription_analysis 객체가 있는지 확인
      return turn.dual_transcription_analysis !== undefined;
    })
    .map((turn: any) => {
      const dta = turn.dual_transcription_analysis || {};
      return {
        turn: turn.turn_number || turn.turnNumber || turn.turn || 0,
        similarity: dta.similarity || 0,
        bothConsistent: dta.primary_source === 'both_consistent' || false,
        needsReview: dta.primary_source === 'needs_review' || dta.confidence === 'low' || false,
      };
    });

  const avgSpeechRate = voiceFeatures.length > 0
    ? voiceFeatures.reduce((sum: number, v: any) => sum + v.speechRate, 0) / voiceFeatures.length
    : 0;

  const avgHesitation = voiceFeatures.length > 0
    ? voiceFeatures.reduce((sum: number, v: any) => sum + v.hesitation, 0) / voiceFeatures.length
    : 0;

  const avgSilenceRatio = voiceFeatures.length > 0
    ? voiceFeatures.reduce((sum: number, v: any) => sum + v.silenceRatio, 0) / voiceFeatures.length
    : 0;

  const bothConsistentCount = reliabilityData.filter((r: any) => r.bothConsistent).length;
  const needsReviewCount = reliabilityData.filter((r: any) => r.needsReview).length;
  const reliabilityRate = reliabilityData.length > 0
    ? (bothConsistentCount / reliabilityData.length) * 100
    : 0;

  // WordCloud Component
  const WordCloudChart = ({ title, keywords, color, height, onInfoClick }: { title: string; keywords: any[]; color: string; height: number; onInfoClick?: (title: string, description: string) => void }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isClient, setIsClient] = useState(false);

    useEffect(() => {
      setIsClient(true);
    }, []);

    useEffect(() => {
      if (!isClient || !canvasRef.current || keywords.length === 0) return;

      // 동적 import로 wordcloud 로드
      // @ts-ignore
      import('wordcloud').then((WordCloud: any) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const container = canvas.parentElement;
        if (!container) return;

        // Canvas 크기 설정
        canvas.width = container.clientWidth;
        canvas.height = height - 60; // 헤더 공간 제외

        // WordCloud 데이터 준비
        const wordList = keywords.map(k => [k.word, k.count]);

        // WordCloud 생성
        WordCloud.default(canvas, {
          list: wordList,
          gridSize: Math.round(16 * (canvas.width / 1024)),
          weightFactor: (size: number) => {
            const maxCount = keywords[0]?.count || 1;
            return (size / maxCount) * 40 + 10; // 10-50px 범위
          },
          fontFamily: 'Inter, system-ui, sans-serif',
          color: color,
          rotateRatio: 0.3,
          rotationSteps: 2,
          backgroundColor: 'transparent',
          minSize: 10,
        });
      }).catch((err) => {
      });
    }, [isClient, keywords, color, height]);

    const description = title === 'Positive Keywords' 
      ? `**Positive Keywords** shows the most frequently mentioned **nouns** from positive responses. These reveal **what** customers are talking about positively. Sentiment is already indicated by the green color.`
      : `**Negative Keywords** shows the most frequently mentioned **nouns** from negative responses. These reveal **what** customers are concerned about. Sentiment is already indicated by the red color.`;

    if (keywords.length === 0) {
      return (
        <ChartCard 
          title={title} 
          height={height} 
          description={description}
          onInfoClick={onInfoClick ? () => onInfoClick(title, description) : undefined}
        >
          <EmptyState message={`No ${title.toLowerCase()} found`} height={height - 60} />
        </ChartCard>
      );
    }

    return (
      <ChartCard 
        title={title} 
        height={height} 
        description={description}
        onInfoClick={onInfoClick ? () => onInfoClick(title, description) : undefined}
      >
        <div className="w-full h-full flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            className="w-full h-full"
          />
        </div>
      </ChartCard>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-1">Voice-Specific Insights</h2>
        <p className="text-sm text-slate-600">
          Insights impossible in text-based surveys. These signals reveal authentic customer emotions and confidence.
        </p>
      </div>

      {/* Sentiment by Question Type & Sentiment Distribution (side-by-side) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard
          title="Sentiment by Question Type"
          height="auto"
          description="Which questions trigger the most emotional responses? Average sentiment score for each question category."
          onInfoClick={onInfoClick ? () => onInfoClick('Sentiment by Question Type', `**Sentiment by Question Type** shows which questions trigger the most emotional responses.

**Core questions** are clustered together, with follow-up questions grouped under their parent question type. This helps you identify **which topics** generate the strongest customer reactions - positive or negative.

**Higher sentiment scores** (≥70%) indicate positive emotional responses, while **lower scores** (<40%) suggest concerns or dissatisfaction.`) : undefined}
        >
          {sentimentByQuestionIntent.length > 0 ? (
            <div className="w-full">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 p-2">
                {sentimentByQuestionIntent.map((entry: any, index: number) => {
                  const percentage = (entry.avgSentiment * 100).toFixed(0);
                  const bgColor = entry.avgSentiment >= 0.7 ? 'bg-green-50 border-green-200' :
                                 entry.avgSentiment >= 0.4 ? 'bg-blue-50 border-blue-200' :
                                 'bg-red-50 border-red-200';
                  const textColor = entry.avgSentiment >= 0.7 ? 'text-green-700' :
                                   entry.avgSentiment >= 0.4 ? 'text-blue-700' :
                                   'text-red-700';
                  const barColor = entry.avgSentiment >= 0.7 ? 'bg-green-500' :
                                  entry.avgSentiment >= 0.4 ? 'bg-blue-500' :
                                  'bg-red-500';
                  
                  return (
                    <div
                      key={index}
                      className={`p-3 rounded-lg border-2 ${bgColor} transition-all hover:shadow-md cursor-pointer`}
                      title={entry.questionText || entry.intent}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-semibold text-slate-900 truncate mb-1">
                            {entry.displayLabel}
                          </h4>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-lg font-bold ${textColor}`}>
                              {percentage}%
                            </span>
                            <span className="text-xs text-slate-500">
                              {entry.sentimentLabel.emoji}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="w-full bg-white/60 rounded-full h-1.5 mb-1.5">
                        <div
                          className={`h-1.5 rounded-full ${barColor} transition-all`}
                          style={{ width: `${entry.avgSentiment * 100}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {entry.count} responses
                          {entry.derivedCount > 0 && (
                            <span className="ml-1 text-slate-400">
                              ({entry.derivedCount} follow-ups)
                            </span>
                          )}
                        </span>
                        <span className={textColor}>{entry.sentimentLabel.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-center gap-6 text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-green-500"></div>
                  <span className="text-slate-600">Positive (≥70%)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-blue-500"></div>
                  <span className="text-slate-600">Neutral (40-70%)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-red-500"></div>
                  <span className="text-slate-600">Negative (&lt;40%)</span>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState message="No sentiment data available" height={200} />
          )}
        </ChartCard>

        <ChartCard
          title="Sentiment Distribution"
          height={250}
          description="Overall sentiment breakdown across all responses"
          onInfoClick={onInfoClick ? () => onInfoClick('Sentiment Distribution', `**Sentiment Distribution** shows the overall breakdown of positive, neutral, and negative responses across all questions.

This provides a **high-level view** of customer sentiment. **Higher positive percentages** indicate overall satisfaction, while **higher negative percentages** may signal areas needing attention.`) : undefined}
        >
          {keywordData.sentimentDistribution.total > 0 ? (
            <div className="w-full h-full">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={[
                      { 
                        name: 'Positive', 
                        value: keywordData.sentimentDistribution.positive,
                        color: '#10b981',
                      },
                      { 
                        name: 'Neutral', 
                        value: keywordData.sentimentDistribution.neutral,
                        color: '#3b82f6',
                      },
                      { 
                        name: 'Negative', 
                        value: keywordData.sentimentDistribution.negative,
                        color: '#ef4444',
                      },
                    ]}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry: any) => {
                      const total = keywordData.sentimentDistribution.total;
                      const percentage = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0';
                      return `${entry.name} ${percentage}%`;
                    }}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {[
                      { name: 'Positive', value: keywordData.sentimentDistribution.positive, color: '#10b981' },
                      { name: 'Neutral', value: keywordData.sentimentDistribution.neutral, color: '#3b82f6' },
                      { name: 'Negative', value: keywordData.sentimentDistribution.negative, color: '#ef4444' },
                    ].map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any) => {
                      const total = keywordData.sentimentDistribution.total;
                      const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0';
                      return `${value} responses (${percentage}%)`;
                    }}
                    labelFormatter={(label) => label}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    formatter={(value) => (
                      <span className="text-xs text-slate-700">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No sentiment data available" height={250} />
          )}
        </ChartCard>
      </div>

      {/* Positive & Negative Keywords (side-by-side) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WordCloudChart
          title="Positive Keywords"
          keywords={keywordData.positiveKeywords}
          color="#10b981"
          height={250}
          onInfoClick={onInfoClick}
        />
        <WordCloudChart
          title="Negative Keywords"
          keywords={keywordData.negativeKeywords}
          color="#ef4444"
          height={250}
          onInfoClick={onInfoClick}
        />
      </div>

      {/* 2.2 Hesitation & Confidence Signals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Voice Metrics</h3>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Voice Metrics', `**Voice Metrics** analyze speech patterns to reveal **confidence and certainty** in responses.

- **Speech Rate (WPM)**: Words per minute. **Normal range** is 120-160 WPM. Very fast or slow speech may indicate stress or uncertainty
- **Hesitation**: Pauses and "um" patterns. **Higher hesitation** suggests uncertainty or difficulty expressing thoughts
- **Silence Ratio**: Proportion of silence in responses. **High silence** may indicate thinking or discomfort

These metrics help you understand not just **what** customers say, but **how confidently** they say it.`)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                  title="Learn more"
                >
                  <Info className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-600">Average Speech Rate</span>
                  <span className="text-sm font-semibold text-slate-900">
                    {avgSpeechRate.toFixed(0)} WPM
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="h-2 rounded-full bg-blue-500"
                    style={{ width: `${Math.min((avgSpeechRate / 200) * 100, 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-600">Average Hesitation</span>
                  <span className="text-sm font-semibold text-slate-900">
                    {(avgHesitation * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      avgHesitation > 0.15 ? 'bg-red-500' :
                      avgHesitation > 0.08 ? 'bg-yellow-500' :
                      'bg-green-500'
                    }`}
                    style={{ width: `${Math.min(avgHesitation * 500, 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-600">Silence Ratio</span>
                  <span className="text-sm font-semibold text-slate-900">
                    {(avgSilenceRatio * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="h-2 rounded-full bg-gray-500"
                    style={{ width: `${Math.min(avgSilenceRatio * 200, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </Card>

        <ChartCard
          title="Top Questions with Highest Hesitation"
          height={200}
          description="Where do people become unsure or cautious?"
          onInfoClick={onInfoClick ? () => onInfoClick('Top Questions with Highest Hesitation', `**Top Questions with Highest Hesitation** identifies which questions cause customers to hesitate or struggle when answering.

**High hesitation** suggests:
- **Uncertainty** about the answer
- **Difficulty** expressing thoughts
- **Sensitive topics** that require careful wording
- **Complex questions** that need more consideration

This helps you identify **questions that may need rephrasing** or topics that customers find challenging to discuss.`) : undefined}
        >
          {hesitationData.length > 0 ? (
            <div className="w-full h-full">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={hesitationData.map((h: any) => ({
                    turn: `Turn ${h.turn}`,
                    hesitation: h.hesitation * 100,
                  }))}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis dataKey="turn" type="category" width={60} />
                  <Tooltip formatter={(value: any) => `${value.toFixed(1)}%`} />
                  <Bar dataKey="hesitation" fill="#ef4444" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No hesitation data available" height={200} />
          )}
        </ChartCard>
      </div>

      {/* 2.3 Emotion × Voice Alignment */}
      <ChartCard
        title="Emotion × Voice Alignment"
        height={200}
        description="Do people sound as confident as they say they are?"
        onInfoClick={onInfoClick ? () => onInfoClick('Emotion × Voice Alignment', `**Emotion × Voice Alignment** compares expressed emotions with voice stability (pitch and energy consistency).

**High stability with positive sentiment** indicates **genuine confidence** - customers truly feel positive and express it confidently.

**Low stability with positive sentiment** may suggest:
- **Forced positivity** or social desirability bias
- **Uncertainty** despite positive words
- **Mixed feelings** that aren't fully expressed

This helps you identify **authentic vs. surface-level** customer feedback.`) : undefined}
      >
        {alignmentData.length > 0 ? (
          <div className="w-full h-full">
            <ResponsiveContainer width="100%" height={200}>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="sentiment"
                  domain={[0, 1]}
                  label={{ value: 'Sentiment Score', position: 'insideBottom', offset: -5 }}
                />
                <YAxis
                  type="number"
                  dataKey="stability"
                  domain={[0, 1]}
                  label={{ value: 'Voice Stability', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  formatter={(value: any, name?: string) => {
                    if (name === 'sentiment') return value.toFixed(2);
                    if (name === 'stability') return value.toFixed(2);
                    return value;
                  }}
                  labelFormatter={(label, payload) => {
                    if (payload && payload[0]) {
                      return `Turn ${payload[0].payload.turn}`;
                    }
                    return '';
                  }}
                />
                <Scatter data={alignmentData} fill="#3b82f6">
                  {alignmentData.map((entry: any, index: number) => {
                    // Mismatch detection: positive words but unstable voice
                    const isMismatch = entry.sentiment > 0.6 && entry.stability < 0.5;
                    return (
                      <Cell key={`cell-${index}`} fill={isMismatch ? '#ef4444' : '#3b82f6'} />
                    );
                  })}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 mt-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-blue-500 rounded"></div>
                <span>Aligned</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-red-500 rounded"></div>
                <span>Mismatch (positive words, unstable voice)</span>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState message="No alignment data available" height={200} />
        )}
      </ChartCard>

      {/* 2.4 Response Reliability */}
      <Card>
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Response Reliability</h3>
            {onInfoClick && (
              <button
                onClick={() => onInfoClick('Response Reliability', `**Response Reliability** uses dual transcription analysis to ensure **accurate data capture**.

The system compares:
- **Primary transcription** (Gemini Audio API)
- **Secondary transcription** (Whisper API)

**High consistency** between both transcriptions indicates **reliable data**. **Low consistency** may require manual review to ensure accuracy.

This quality check ensures you're making decisions based on **accurate customer feedback**.`)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                title="Learn more"
              >
                <Info className="w-3 h-3" />
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600 mb-4">
            How reliable are these voice responses? (Dual transcription consistency)
          </p>
          {reliabilityData.length > 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-slate-900">
                    {reliabilityRate.toFixed(0)}%
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Both Consistent</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-slate-900">
                    {needsReviewCount}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Needs Review</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <p className="text-2xl font-bold text-slate-900">
                    {reliabilityData.length}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Total Checks</p>
                </div>
              </div>
              <div className="h-32">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={[
                      {
                        category: 'Consistent',
                        count: bothConsistentCount,
                        color: '#10b981',
                      },
                      {
                        category: 'Needs Review',
                        count: needsReviewCount,
                        color: '#ef4444',
                      },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="category" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {[
                        { category: 'Consistent', count: bothConsistentCount, color: '#10b981' },
                        { category: 'Needs Review', count: needsReviewCount, color: '#ef4444' },
                      ].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <EmptyState message="No reliability data available" height={150} />
          )}
        </div>
      </Card>
    </div>
  );
}

