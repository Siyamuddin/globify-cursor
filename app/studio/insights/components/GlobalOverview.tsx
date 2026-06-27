'use client';

import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import { Info } from 'lucide-react';
import { SkeletonCard } from './SkeletonCard';
import EmptyState from './EmptyState';

interface GlobalOverviewProps {
  totalSessions: number;
  totalTurns: number;
  averageTurns: number;
  analysisTimestamp: string | null;
  statisticalConfidence: any;
  overallSentiment: any;
  sentimentTrend: any;
  loading?: boolean;
  onInfoClick?: (title: string, description: string) => void;
}

/**
 * Global Overview 컴포넌트
 * 전체 설문 상태를 한눈에 보여주는 요약 섹션
 */
export default function GlobalOverview({
  totalSessions,
  totalTurns,
  averageTurns,
  analysisTimestamp,
  statisticalConfidence,
  overallSentiment,
  sentimentTrend,
  loading = false,
  onInfoClick,
}: GlobalOverviewProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SkeletonCard height={120} />
        <SkeletonCard height={120} />
        <SkeletonCard height={120} />
        <SkeletonCard height={120} />
      </div>
    );
  }

  const confidenceLevel = statisticalConfidence?.confidence_level || 'low';
  const confidenceScore = statisticalConfidence?.confidence_score || 0;
  const reliable = statisticalConfidence?.reliable || false;
  const sampleSize = statisticalConfidence?.sample_size || 0;

  const sentimentScore = overallSentiment?.average_score || 0;
  const sentimentRatio = overallSentiment?.sentiment_ratio || 0;
  const positiveCount = overallSentiment?.positive_count || 0;
  const negativeCount = overallSentiment?.negative_count || 0;

  const trendDirection = sentimentTrend?.trend || 'stable';
  const earlyAverage = sentimentTrend?.early_average || 0;
  const lateAverage = sentimentTrend?.late_average || 0;
  const trendChange = sentimentTrend?.change || 0;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-1">Global Overview</h2>
        <p className="text-sm text-slate-600">What is the overall state of this survey?</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Sessions */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">Total Sessions</span>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Total Sessions', `**Total Sessions** represents the number of completed survey responses.

This metric shows **how many customers** have completed your survey. **Higher numbers provide more reliable insights** and statistical significance.`)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                  title="Learn more"
                >
                  <Info className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-2xl font-bold text-slate-900">{totalSessions}</p>
            <p className="text-xs text-slate-500 mt-1">{totalTurns} total turns</p>
          </div>
        </Card>

        {/* Average Turns */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">Average Turns</span>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Average Turns', `**Average Turns** shows the average number of question-answer pairs per session.

This metric indicates **engagement depth**. **Higher values** suggest customers are providing more detailed responses, which typically leads to **richer insights**.`)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                  title="Learn more"
                >
                  <Info className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-2xl font-bold text-slate-900">{averageTurns.toFixed(1)}</p>
            <p className="text-xs text-slate-500 mt-1">per session</p>
          </div>
        </Card>

        {/* Statistical Confidence */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">Statistical Confidence</span>
              <div className="flex items-center gap-1">
                <Badge
                  status={
                    confidenceLevel === 'high' ? 'success' :
                    confidenceLevel === 'medium' ? 'warning' :
                    'error'
                  }
                  className="text-xs"
                >
                  {confidenceLevel.toUpperCase()}
                </Badge>
                {onInfoClick && (
                  <button
                    onClick={() => onInfoClick('Statistical Confidence', `**Statistical Confidence** measures the reliability of your analysis based on sample size.

**Higher confidence** (≥80%) means your insights are **statistically significant** and reliable. **Lower confidence** suggests you may need **more responses** to draw meaningful conclusions.

The confidence level is calculated based on the number of responses and follows standard statistical principles.`)}
                    className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                    title="Learn more"
                  >
                    <Info className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900">{confidenceScore.toFixed(0)}%</p>
            <div className="flex items-center gap-2 mt-1">
              <Badge
                status={reliable ? 'success' : 'error'}
                className="text-xs"
              >
                {reliable ? 'Reliable' : 'Unreliable'}
              </Badge>
              <span className="text-xs text-slate-500">n={sampleSize}</span>
            </div>
          </div>
        </Card>

        {/* Analysis Timestamp */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">Last Analysis</span>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Last Analysis', `**Last Analysis** shows when the most recent analysis was performed.

This timestamp helps you track **data freshness** and ensures you're viewing the most up-to-date insights.`)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                  title="Learn more"
                >
                  <Info className="w-3 h-3" />
                </button>
              )}
            </div>
            {analysisTimestamp ? (
              <>
                <p className="text-sm font-semibold text-slate-900">
                  {new Date(analysisTimestamp).toLocaleDateString()}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {new Date(analysisTimestamp).toLocaleTimeString()}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">Not available</p>
            )}
          </div>
        </Card>
      </div>

      {/* Overall Sentiment & Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Overall Sentiment */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Overall Sentiment</h3>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Overall Sentiment', `**Overall Sentiment** aggregates the emotional tone across all responses.

**Positive scores** (≥0.7) indicate favorable feedback. **Negative scores** (<0.4) suggest concerns or dissatisfaction. This metric provides a **high-level view** of customer satisfaction before diving into detailed analysis.`)}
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
                  <span className="text-xs text-slate-600">Average Score</span>
                  <span className="text-lg font-bold text-slate-900">
                    {sentimentScore.toFixed(2)}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      sentimentScore >= 0.7 ? 'bg-green-500' :
                      sentimentScore >= 0.4 ? 'bg-yellow-500' :
                      'bg-red-500'
                    }`}
                    style={{ width: `${sentimentScore * 100}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-green-600">Positive: {positiveCount}</span>
                  <span className="text-red-600">Negative: {negativeCount}</span>
                </div>
                <span className="text-slate-600">Ratio: {sentimentRatio.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Sentiment Trend */}
        <Card>
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Sentiment Trend</h3>
              {onInfoClick && (
                <button
                  onClick={() => onInfoClick('Sentiment Trend', `**Sentiment Trend** shows how customer sentiment changes over time.

**Improving trends** suggest positive product evolution or successful improvements. **Declining trends** may indicate emerging issues that need attention. This helps you track **long-term customer satisfaction** patterns.`)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                  title="Learn more"
                >
                  <Info className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Early Average</span>
                <span className="text-sm font-semibold text-slate-900">
                  {earlyAverage.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Late Average</span>
                <span className="text-sm font-semibold text-slate-900">
                  {lateAverage.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                <span className="text-xs text-slate-600">Change</span>
                <div className="flex items-center gap-2">
                  <Badge
                    status={
                      trendDirection === 'improving' ? 'success' :
                      trendDirection === 'declining' ? 'error' :
                      'default'
                    }
                    className="text-xs"
                  >
                    {trendDirection}
                  </Badge>
                  <span className={`text-sm font-semibold ${
                    trendChange > 0 ? 'text-green-600' :
                    trendChange < 0 ? 'text-red-600' :
                    'text-slate-600'
                  }`}>
                    {trendChange > 0 ? '+' : ''}{trendChange.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

