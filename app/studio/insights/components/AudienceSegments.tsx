'use client';

import { useEffect, useMemo, useState } from 'react';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import { computeAudienceRecommendations, SessionAnalyticsLike } from '@/lib/segmentation/audience';
import { getDomainProfile, DEFAULT_DOMAIN } from '@/lib/domains/registry';
import { useSurvey } from '@/hooks/useStudioData';

export default function AudienceSegments({
  surveyId,
  sessionRows,
  totalCompletedSessions,
}: {
  surveyId: string;
  sessionRows: SessionAnalyticsLike[];
  totalCompletedSessions: number;
}) {
  // Get domain from survey to determine which audience fields to display
  const { data: surveyData } = useSurvey(surveyId);
  const domain = surveyData?.domain || DEFAULT_DOMAIN;
  const domainProfile = getDomainProfile(domain);
  const audienceFields = domainProfile.audienceFields;
  const baseRec = useMemo(
    () => computeAudienceRecommendations(sessionRows, totalCompletedSessions, domain),
    [sessionRows, totalCompletedSessions, domain]
  );

  const [fallbackRec, setFallbackRec] = useState<ReturnType<typeof computeAudienceRecommendations> | null>(null);
  const [isLoadingFallback, setIsLoadingFallback] = useState(false);

  const hasAnySnapshotSignal =
    baseRec.snapshot.ageSummary !== 'mixed/unknown' ||
    baseRec.snapshot.skinTypeSummary !== 'mixed/unknown' ||
    baseRec.snapshot.regionSummary !== 'mixed/unknown' ||
    baseRec.snapshot.concernSummary !== 'mixed/unknown' ||
    baseRec.segments.length > 0;

  useEffect(() => {
    if (!surveyId) return;
    if (totalCompletedSessions <= 0) return;
    if (hasAnySnapshotSignal) return; // already have signals from session_analytics.turns_analysis

    let cancelled = false;
    (async () => {
      try {
        setIsLoadingFallback(true);
        const res = await fetch(`/api/studio/audience/recommendations?surveyId=${surveyId}`, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) return;
        if (cancelled) return;
        if (data?.recommendations) {
          setFallbackRec(data.recommendations);
        }
      } finally {
        if (!cancelled) setIsLoadingFallback(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [surveyId, totalCompletedSessions, hasAnySnapshotSignal]);

  const rec: ReturnType<typeof computeAudienceRecommendations> =
    (hasAnySnapshotSignal || !fallbackRec) ? baseRec : fallbackRec;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 mb-1">Audience & Targeting (Analysis)</h2>
          <p className="text-sm text-slate-600">
            Directional audience signals for decision-making, derived from voice survey personal info.
          </p>
          {!hasAnySnapshotSignal && isLoadingFallback && (
            <p className="text-[11px] text-slate-500 mt-1">Loading audience signals…</p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge status="active" className="text-xs">
            Tier {rec.tier}
          </Badge>
          <Badge status="active" className="text-xs">
            Confidence: {rec.snapshot.confidence.toUpperCase()}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-slate-900">Audience Snapshot</p>
              <Badge status="active" className="text-[11px]">
                Analysis
              </Badge>
            </div>
            <div className="space-y-2">
              {audienceFields.map((field) => {
                const value = (rec.snapshot as any)[field.summaryKey] || 'mixed/unknown';
                return (
                  <div key={field.key} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-3">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide flex-shrink-0">{field.label}</p>
                    <p className="text-xs font-semibold text-slate-900 leading-snug text-right">{value}</p>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 space-y-1">
              {rec.snapshot.notes.map((n: string, idx: number) => (
                <p key={idx} className="text-[11px] text-slate-500 leading-snug">
                  {n}
                </p>
              ))}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Top Recommended Segments</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-selected segments that are large enough (internally) and show distinct signals vs overall.
                </p>
              </div>
              <Badge status="active" className="text-[11px]">
                Auto
              </Badge>
            </div>

            {rec.segments.length === 0 ? (
              <div className="text-sm text-slate-600 py-8 text-center">
                Not enough completed sessions to safely recommend segments yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {rec.segments.map((s, idx: number) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <p className="text-sm font-semibold text-slate-900 leading-snug">{s.label}</p>
                      <span className="text-[10px] text-slate-500 flex-shrink-0">
                        {s.confidence.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">{s.why}</p>
                    {s.whatDiffers.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {s.whatDiffers.slice(0, 2).map((w: string, i: number) => (
                          <p key={i} className="text-[11px] text-slate-700 leading-snug">
                            - {w}
                          </p>
                        ))}
                      </div>
                    )}
                    {s.actionHints.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-100">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Action</p>
                        <p className="text-[11px] text-slate-700 leading-snug">
                          {s.actionHints[0]}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {rec.icp && (
        <Card className="bg-gradient-to-br from-indigo-50 via-white to-blue-50 border-blue-200">
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Primary ICP (Analysis)</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  A privacy-safe best-guess target that generalizes across purposes.
                </p>
              </div>
              <Badge status="active" className="text-[11px]">
                {rec.icp.confidence.toUpperCase()}
              </Badge>
            </div>
            <div className="mt-3 rounded-xl bg-white/70 border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-900">{rec.icp.label}</p>
              <div className="mt-2 space-y-1">
                {rec.icp.rationale.slice(0, 3).map((r: string, idx: number) => (
                  <p key={idx} className="text-[11px] text-slate-700 leading-snug">
                    - {r}
                  </p>
                ))}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Next step</p>
                <p className="text-[11px] text-slate-700 leading-snug">{rec.icp.actionHints[0]}</p>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}


