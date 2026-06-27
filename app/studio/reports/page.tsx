'use client';

import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import PageHeader from '@/app/shared/components/PageHeader';
import Select from '@/app/shared/components/Select';
import { FileText, Download, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useSurveys, useSurvey } from '@/hooks/useStudioData';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { useState, useEffect, useRef } from 'react';
import { getDomainProfile, DEFAULT_DOMAIN } from '@/lib/domains/registry';

interface SurveyOption {
  id: string;
  name: string;
  purposes: string[];
  responseCount: number;
}

interface Report {
  id: string;
  surveyId: string;
  purpose: string;
  reportContent: any;
  responseCount: number;
  createdAt: string;
  updatedAt: string;
}

const PURPOSE_LABELS: Record<string, string> = {
  product_decision: 'Product Decision',
  message_decision: 'Message Decision',
  portfolio_decision: 'Portfolio Decision',
};

export default function ReportsPage() {
  // If report content logic/copy changes, allow regenerate even when response count hasn't changed
  const REPORT_CONTENT_VERSION = '2026-06-27-report-audience-fallback-v5';
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>('');
  const [selectedPurpose, setSelectedPurpose] = useState<string>('');
  const [surveys, setSurveys] = useState<SurveyOption[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [currentReport, setCurrentReport] = useState<Report | null>(null);
  const [currentResponseCount, setCurrentResponseCount] = useState<Record<string, number>>({});
  const [isCheckingResponseCount, setIsCheckingResponseCount] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState<Record<string, boolean>>({});
  const [uiLock, setUiLock] = useState<{ surveyId: string; purpose: string; startedAt: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const UI_LOCK_KEY = 'report_generation_lock_v1';

  // Restore UI lock across navigation/reload (prevents double-generate)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(UI_LOCK_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.surveyId && parsed?.purpose && parsed?.startedAt) {
        setUiLock(parsed);
        // best-effort restore selection so the user sees what is locked
        if (!selectedSurveyId) setSelectedSurveyId(parsed.surveyId);
        if (!selectedPurpose) setSelectedPurpose(parsed.purpose);
        setIsGenerating(prev => ({ ...prev, [parsed.purpose]: true }));
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 설문지 목록 조회
  const { data: surveysData, isLoading: surveysLoading } = useSurveys();

  useEffect(() => {
    if (surveysData?.surveys) {
      const formattedSurveys: SurveyOption[] = surveysData.surveys.map((survey: any) => ({
        id: survey.id,
        name: survey.name,
        purposes: survey.purposes || [],
        responseCount: survey.responseCount || 0,
      }));

      setSurveys(formattedSurveys);
      
      // 첫 번째 설문지를 기본 선택
      if (formattedSurveys.length > 0 && !selectedSurveyId) {
        const firstSurvey = formattedSurveys[0];
        setSelectedSurveyId(firstSurvey.id);
        // 설문지의 첫 번째 목적을 기본 선택
        if (firstSurvey.purposes.length > 0) {
          setSelectedPurpose(firstSurvey.purposes[0]);
        }
      }
    }
  }, [surveysData, selectedSurveyId]);

  // 리포트 조회
  useEffect(() => {
    if (selectedSurveyId) {
      fetchReports();
    }
  }, [selectedSurveyId]);

  // 선택된 목적에 맞는 리포트 표시 및 현재 리스폰스 카운트 조회
  useEffect(() => {
    if (!selectedPurpose) {
      setCurrentReport(null);
      return;
    }

      const report = reports.find(r => r.purpose === selectedPurpose);
      setCurrentReport(report || null);
      
    // 리포트가 아직 없어도(=첫 생성) 현재 카운트 체크는 항상 수행
    if (selectedSurveyId) {
        fetchCurrentResponseCount(selectedSurveyId, selectedPurpose);
    }
  }, [selectedPurpose, reports, selectedSurveyId]);

  const fetchCurrentResponseCount = async (surveyId: string, purpose: string) => {
    try {
      setIsCheckingResponseCount(prev => ({ ...prev, [purpose]: true }));
      const response = await fetch(`/api/studio/reports/response-count?surveyId=${surveyId}&purpose=${purpose}`);
      const data = await response.json();
      
      if (!response.ok) {
        // Avoid permanent "Checking..." state if the check endpoint fails
        setCurrentResponseCount(prev => ({ ...prev, [purpose]: 0 }));
        return;
      }

      if (data.count !== undefined) {
        setCurrentResponseCount(prev => ({ ...prev, [purpose]: data.count ?? 0 }));
      } else {
        // Defensive default: allow report generation even if count isn't present
        setCurrentResponseCount(prev => ({ ...prev, [purpose]: 0 }));
      }
    } catch (err) {
      console.error('Error fetching response count:', err);
      // Avoid permanent "Checking..." state on network/runtime errors
      setCurrentResponseCount(prev => ({ ...prev, [purpose]: 0 }));
    } finally {
      setIsCheckingResponseCount(prev => ({ ...prev, [purpose]: false }));
    }
  };

  const fetchReports = async () => {
    if (!selectedSurveyId) return;

    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch(`/api/studio/reports/${selectedSurveyId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch reports');
      }

      setReports(data.reports || []);
    } catch (err) {
      console.error('Error fetching reports:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch reports');
      setReports([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateReport = async (purpose: string) => {
    if (!selectedSurveyId || !purpose) {
      setError('Please select a survey');
      return;
    }

    // If locked, prevent re-entry
    if (uiLock && uiLock.surveyId === selectedSurveyId && uiLock.purpose === purpose) {
      return;
    }
    if (isGenerating[purpose]) {
      return;
    }

    try {
      const lock = { surveyId: selectedSurveyId, purpose, startedAt: Date.now() };
      setUiLock(lock);
      sessionStorage.setItem(UI_LOCK_KEY, JSON.stringify(lock));
      setIsGenerating(prev => ({ ...prev, [purpose]: true }));
      setError(null);
      setSuccess(null);

      const response = await fetch('/api/studio/reports/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          surveyId: selectedSurveyId,
          purpose: purpose,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate report');
      }

      setSuccess(data.isCached ? 'Report retrieved from cache (no data changes detected)' : 'Report generated successfully');
      
      // 리포트 목록 새로고침
      await fetchReports();
    } catch (err) {
      console.error('Error generating report:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate report');
    } finally {
      setIsGenerating(prev => ({ ...prev, [purpose]: false }));
      setUiLock(null);
      try {
        sessionStorage.removeItem(UI_LOCK_KEY);
      } catch {
        // ignore
      }
    }
  };

  const selectedSurvey = surveys.find(s => s.id === selectedSurveyId);
  const availablePurposes = selectedSurvey?.purposes || [];
  const isUiBlocked = !!uiLock;
  const isReportVersionCurrent =
    !currentReport || (currentReport.reportContent?._meta?.version === REPORT_CONTENT_VERSION);
  const isReportDataCurrent =
    !!currentReport &&
    currentResponseCount[selectedPurpose] !== undefined &&
    currentReport.responseCount === currentResponseCount[selectedPurpose];
  const shouldDisableForNoChanges = isReportVersionCurrent && isReportDataCurrent;

  return (
    <>
      {isUiBlocked && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 p-6 w-[360px] text-center">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-3" />
            <p className="text-sm font-semibold text-slate-900">Generating report…</p>
            <p className="text-xs text-slate-500 mt-1">
              Please keep this page open to avoid duplicate generation.
            </p>
            {uiLock?.surveyId && uiLock?.purpose && (
              <p className="text-[11px] text-slate-400 mt-2">
                Locked: {PURPOSE_LABELS[uiLock.purpose] || uiLock.purpose}
              </p>
            )}
          </div>
        </div>
      )}

        <div className="p-4 max-w-[1400px] mx-auto animate-fade-in">
          <PageHeader
            title="Reports"
            description="Generate comprehensive decision-making reports based on survey analytics"
          />

          {/* 설문지 선택 */}
          <Card className="mb-4 animate-slide-in">
            <div className="p-4">
              <div className="flex items-center gap-4">
                <label className="text-sm font-medium text-slate-700 whitespace-nowrap">
                  Select Survey:
                </label>
                <Select
                  options={surveys.map(s => ({
                    value: s.id,
                    label: `${s.name} (${s.responseCount} responses)`,
                  }))}
                  value={selectedSurveyId}
                  onChange={(e) => {
                    setSelectedSurveyId(e.target.value);
                    const survey = surveys.find(s => s.id === e.target.value);
                    if (survey && survey.purposes.length > 0) {
                      setSelectedPurpose(survey.purposes[0]);
                    } else {
                      setSelectedPurpose('');
                    }
                    setCurrentReport(null);
                  }}
                  className="flex-1"
                />
              </div>
            </div>
          </Card>

          {/* 에러/성공 메시지 */}
          {error && (
            <Card className="mb-4 border-red-200 bg-red-50">
              <div className="p-4 flex items-center gap-2 text-red-700">
                <AlertCircle className="w-5 h-5" />
                <span>{error}</span>
              </div>
            </Card>
          )}

          {success && (
            <Card className="mb-4 border-green-200 bg-green-50">
              <div className="p-4 flex items-center gap-2 text-green-700">
                <CheckCircle2 className="w-5 h-5" />
                <span>{success}</span>
              </div>
            </Card>
          )}

          {/* 목적별 탭 및 리포트 내용 */}
          {selectedSurvey && availablePurposes.length > 0 ? (
            <Card>
              <div className="border-b border-slate-200">
                <div className="flex gap-1 px-4 pt-2">
                  {availablePurposes.map((purpose) => (
                    <button
                      key={purpose}
                      onClick={() => setSelectedPurpose(purpose)}
                      className={`px-4 py-2 text-sm font-medium transition-colors ${
                        selectedPurpose === purpose
                          ? 'text-blue-600 border-b-2 border-blue-600'
                          : 'text-slate-500 hover:text-slate-700 border-b-2 border-transparent'
                      }`}
                    >
                      {PURPOSE_LABELS[purpose] || purpose}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-6">
                {isLoading ? (
                  <div className="p-12 text-center">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-4" />
                    <p className="text-slate-500">Loading reports...</p>
                  </div>
                ) : selectedPurpose ? (
                  <>
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">
                          {PURPOSE_LABELS[selectedPurpose] || selectedPurpose} Report
                        </h2>
                        {currentReport && (
                          <p className="text-sm text-slate-500">
                            Generated on {new Date(currentReport.createdAt).toLocaleString('en-US')} • 
                            Analyzed {currentReport.responseCount} sessions
                            {typeof selectedSurvey?.responseCount === 'number' && (
                              <> • {selectedSurvey.responseCount} responses</>
                            )}
                          </p>
                        )}
                      </div>
                      <Button
                        onClick={() => handleGenerateReport(selectedPurpose)}
                        disabled={Boolean(
                          isUiBlocked ||
                          !selectedPurpose ||
                          isCheckingResponseCount[selectedPurpose] ||
                          currentResponseCount[selectedPurpose] === undefined ||
                          isGenerating[selectedPurpose] ||
                          shouldDisableForNoChanges
                        )}
                        className="flex items-center gap-2"
                        title={
                          currentResponseCount[selectedPurpose] === undefined || isCheckingResponseCount[selectedPurpose]
                            ? 'Checking for new responses...'
                            :
                          shouldDisableForNoChanges
                            ? 'No new responses since last report generation'
                            : undefined
                        }
                      >
                        {isGenerating[selectedPurpose] ? (
                          <span className="flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Generating...
                          </span>
                        ) : isCheckingResponseCount[selectedPurpose] || currentResponseCount[selectedPurpose] === undefined ? (
                          <span className="flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Checking...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <FileText className="w-4 h-4" />
                            {currentReport ? 'Regenerate Report' : 'Generate Report'}
                          </span>
                        )}
                      </Button>
                    </div>

                    {currentReport ? (
                      <ReportContent report={currentReport.reportContent} surveyId={selectedSurveyId} />
                    ) : (
                      <div className="p-12 text-center border border-slate-200 rounded-lg">
                        <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                        <p className="text-slate-500 mb-4">No report available for this purpose.</p>
                        <p className="text-sm text-slate-400">Click "Generate Report" to create one.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-12 text-center">
                    <p className="text-slate-500">Please select a purpose tab above.</p>
                  </div>
                )}
              </div>
            </Card>
          ) : selectedSurveyId ? (
            <Card>
              <div className="p-12 text-center">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                <p className="text-slate-500">This survey has no purposes configured.</p>
              </div>
            </Card>
          ) : (
            <Card>
              <div className="p-12 text-center">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                <p className="text-slate-500">Please select a survey to view or generate reports.</p>
              </div>
            </Card>
          )}
        </div>
    </>
  );
}

/**
 * 리포트 내용 컴포넌트
 */
function ReportContent({ report, surveyId }: { report: any; surveyId: string }) {
  const { data: surveyData } = useSurvey(surveyId);
  const domain = surveyData?.domain || DEFAULT_DOMAIN;
  const domainProfile = getDomainProfile(domain);
  const audienceFields = domainProfile.audienceFields;

  if (!report) {
    return <p className="text-slate-500">No report content available.</p>;
  }

  const formatPercent = (value: any) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number' && Number.isFinite(value)) return `${value}%`;
    const s = String(value).trim();
    if (!s) return '';
    return s.includes('%') ? s : `${s}%`;
  };

  return (
    <div className="space-y-8">
      {/* Audience & Targeting (Analysis) */}
      {report.audience && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-1 h-6 bg-blue-600 rounded-full"></div>
                <h3 className="text-xl font-bold text-slate-900 tracking-tight">Audience & Targeting (Analysis)</h3>
              </div>
              <p className="text-sm text-slate-600 mt-2">
                Directional audience signals for decision-making, derived from voice survey personal info.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 flex-shrink-0">
              {report.audience.tier && (
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  Tier {report.audience.tier}
                </span>
              )}
              {report.audience.snapshot?.confidence && (
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  Confidence: {String(report.audience.snapshot.confidence).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {report.audience.snapshot && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1 bg-slate-50 rounded-xl border border-slate-100 p-4">
                <p className="text-sm font-semibold text-slate-900 mb-3">Audience Snapshot</p>
                  <div className="space-y-2">
                    {audienceFields.map((field) => {
                      const value = (report.audience.snapshot as any)[field.summaryKey] || 'mixed/unknown';
                      return (
                        <div key={field.key} className="rounded-lg border border-slate-200 bg-white/70 px-3 py-2 flex items-center justify-between gap-3">
                          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide flex-shrink-0">{field.label}</p>
                          <p className="text-xs font-semibold text-slate-900 leading-snug text-right">{value}</p>
                        </div>
                      );
                    })}
                  </div>
                {Array.isArray(report.audience.snapshot.notes) && report.audience.snapshot.notes.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {report.audience.snapshot.notes.map((n: any, idx: number) => (
                      <p key={idx} className="text-[11px] text-slate-500 leading-snug">{String(n)}</p>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-2">
                <p className="text-sm font-semibold text-slate-900 mb-3">Top Recommended Segments</p>
                {Array.isArray(report.audience.segments) && report.audience.segments.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {report.audience.segments.slice(0, 3).map((s: any, idx: number) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <p className="text-sm font-semibold text-slate-900 leading-snug">{s.label}</p>
                          {s.confidence && (
                            <span className="text-[10px] text-slate-500 flex-shrink-0">
                              {String(s.confidence).toUpperCase()}
                            </span>
                          )}
                        </div>
                        {s.why && <p className="text-[11px] text-slate-600 leading-snug">{s.why}</p>}
                        {Array.isArray(s.whatDiffers) && s.whatDiffers.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {s.whatDiffers.slice(0, 2).map((w: any, i: number) => (
                              <p key={i} className="text-[11px] text-slate-700 leading-snug">- {String(w)}</p>
                            ))}
                          </div>
                        )}
                        {Array.isArray(s.actionHints) && s.actionHints.length > 0 && (
                          <div className="mt-3 pt-2 border-t border-slate-100">
                            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Action</p>
                            <p className="text-[11px] text-slate-700 leading-snug">{String(s.actionHints[0])}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-600">Not enough completed sessions to safely recommend segments yet.</p>
                )}

                {report.audience.icp && (
                  <div className="mt-5 bg-gradient-to-br from-indigo-50 via-white to-blue-50 rounded-xl border border-blue-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Primary ICP (Analysis)</p>
                        <p className="text-xs text-slate-600 mt-0.5">A privacy-safe best-guess target that generalizes across purposes.</p>
                      </div>
                      {report.audience.icp.confidence && (
                        <span className="text-[11px] font-semibold text-slate-600 bg-white/70 border border-slate-200 rounded-md px-2 py-1">
                          {String(report.audience.icp.confidence).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 rounded-xl bg-white/70 border border-slate-200 p-3">
                      <p className="text-sm font-semibold text-slate-900">{report.audience.icp.label}</p>
                      {Array.isArray(report.audience.icp.rationale) && report.audience.icp.rationale.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {report.audience.icp.rationale.slice(0, 3).map((r: any, i: number) => (
                            <p key={i} className="text-[11px] text-slate-700 leading-snug">- {String(r)}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Executive Summary */}
      {report.summary && (
        <div className="bg-gradient-to-br from-blue-50 via-blue-50/50 to-indigo-50 border-l-4 border-blue-600 rounded-lg p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-1 h-full bg-blue-600 rounded-full"></div>
            <div className="flex-1">
              <h3 className="text-xl font-bold text-slate-900 mb-3 tracking-tight">Executive Summary</h3>
              <p className="text-slate-700 leading-relaxed text-[15px]">{report.summary}</p>
            </div>
          </div>
        </div>
      )}

      {/* Messaging Research (Message Decision) */}
      {report.messagingResearch && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 bg-fuchsia-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Messaging Research (Voice)</h3>
          </div>
          <p className="text-sm text-slate-600 mb-5">
            Customer language + remembered marketing messages, translated into actionable copy.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900 mb-2">Customer Language (Exact Phrases)</p>
              {Array.isArray(report.messagingResearch.customerLanguagePhrases) && report.messagingResearch.customerLanguagePhrases.length > 0 ? (
                <div className="space-y-2">
                  {report.messagingResearch.customerLanguagePhrases.slice(0, 8).map((p: any, i: number) => (
                    <div key={i} className="text-sm text-slate-800 bg-white border border-slate-200 rounded-lg px-3 py-2">
                      “{String(p)}”
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-600">Not enough customer-language phrases yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900 mb-2">Top Remembered Marketing Messages</p>
              {Array.isArray(report.messagingResearch.topRememberedMessages) && report.messagingResearch.topRememberedMessages.length > 0 ? (
                <div className="space-y-2">
                  {report.messagingResearch.topRememberedMessages.slice(0, 8).map((m: any, i: number) => (
                    <div key={i} className="text-sm text-slate-800 bg-white border border-slate-200 rounded-lg px-3 py-2">
                      {String(m)}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-600">Not enough remembered-message data yet.</p>
              )}
            </div>
          </div>

          {Array.isArray(report.messagingResearch.recommendedAngles) && report.messagingResearch.recommendedAngles.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-slate-900 mb-3">Recommended Angles</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {report.messagingResearch.recommendedAngles.slice(0, 3).map((a: any, i: number) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{String(a.angle || 'Angle')}</p>
                    {a.why && <p className="text-xs text-slate-600 mt-1">{String(a.why)}</p>}
                    {Array.isArray(a.proofPoints) && a.proofPoints.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Proof points</p>
                        <div className="space-y-1">
                          {a.proofPoints.slice(0, 3).map((pp: any, j: number) => (
                            <p key={j} className="text-[11px] text-slate-700 leading-snug">- {String(pp)}</p>
                          ))}
                        </div>
                      </div>
                    )}
                    {Array.isArray(a.risks) && a.risks.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Avoid</p>
                        <div className="space-y-1">
                          {a.risks.slice(0, 2).map((r: any, j: number) => (
                            <p key={j} className="text-[11px] text-slate-700 leading-snug">- {String(r)}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(report.messagingResearch.copyVariants) && report.messagingResearch.copyVariants.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-slate-900 mb-3">Recommended Copy Variants</p>
              <div className="space-y-3">
                {report.messagingResearch.copyVariants.slice(0, 4).map((cv: any, i: number) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{String(cv.headline || 'Headline')}</p>
                        {cv.subheadline && <p className="text-sm text-slate-700 mt-1">{String(cv.subheadline)}</p>}
                      </div>
                      {cv.tone && (
                        <span className="text-[10px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                          Tone: {String(cv.tone)}
                        </span>
                      )}
                    </div>
                    {Array.isArray(cv.bullets) && cv.bullets.length > 0 && (
                      <div className="mt-3 space-y-1">
                        {cv.bullets.slice(0, 3).map((b: any, j: number) => (
                          <p key={j} className="text-sm text-slate-700 leading-snug">- {String(b)}</p>
                        ))}
                      </div>
                    )}
                    {(cv.audienceFit || cv.whyItWorks) && (
                      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
                        {cv.audienceFit && (
                          <div>
                            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Audience fit</p>
                            <p className="text-[11px] text-slate-700 leading-snug">{String(cv.audienceFit)}</p>
                          </div>
                        )}
                        {cv.whyItWorks && (
                          <div>
                            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Why it works</p>
                            <p className="text-[11px] text-slate-700 leading-snug">{String(cv.whyItWorks)}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.messagingResearch.doDont && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-sm font-semibold text-emerald-900 mb-2">Do</p>
                {Array.isArray(report.messagingResearch.doDont.do) && report.messagingResearch.doDont.do.length > 0 ? (
                  <div className="space-y-1">
                    {report.messagingResearch.doDont.do.slice(0, 6).map((d: any, i: number) => (
                      <p key={i} className="text-sm text-emerald-900 leading-snug">- {String(d)}</p>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-emerald-900/80">Not enough data yet.</p>
                )}
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                <p className="text-sm font-semibold text-rose-900 mb-2">Don’t</p>
                {Array.isArray(report.messagingResearch.doDont.dont) && report.messagingResearch.doDont.dont.length > 0 ? (
                  <div className="space-y-1">
                    {report.messagingResearch.doDont.dont.slice(0, 6).map((d: any, i: number) => (
                      <p key={i} className="text-sm text-rose-900 leading-snug">- {String(d)}</p>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-rose-900/80">Not enough data yet.</p>
                )}
              </div>
            </div>
          )}

          {report.messagingResearch.dataCollectionPlan && (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-amber-900">Next Data Collection Plan</p>
                  <p className="text-xs text-amber-900/80 mt-0.5">
                    If messaging signals are still forming, collect the following voice answers to sharpen copy recommendations.
                  </p>
                </div>
              </div>

              {Array.isArray(report.messagingResearch.dataCollectionPlan.missingSignals) &&
                report.messagingResearch.dataCollectionPlan.missingSignals.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[10px] font-semibold text-amber-900/80 uppercase tracking-wide mb-1">Missing signals</p>
                    <div className="space-y-1">
                      {report.messagingResearch.dataCollectionPlan.missingSignals.slice(0, 6).map((s: any, i: number) => (
                        <p key={i} className="text-[11px] text-amber-900 leading-snug">- {String(s)}</p>
                      ))}
                    </div>
                  </div>
                )}

              {Array.isArray(report.messagingResearch.dataCollectionPlan.nextQuestions) &&
                report.messagingResearch.dataCollectionPlan.nextQuestions.length > 0 && (
                  <div className="mt-4">
                    <p className="text-[10px] font-semibold text-amber-900/80 uppercase tracking-wide mb-2">Recommended next questions</p>
                    <div className="space-y-2">
                      {report.messagingResearch.dataCollectionPlan.nextQuestions.slice(0, 6).map((q: any, i: number) => (
                        <div key={i} className="rounded-lg border border-amber-200 bg-white/70 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 leading-snug">{String(q.question || '')}</p>
                            {q.intent && (
                              <span className="text-[10px] font-semibold text-amber-900 bg-amber-100 border border-amber-200 rounded-md px-2 py-0.5 flex-shrink-0">
                                {String(q.intent)}
                              </span>
                            )}
                          </div>
                          {q.why && <p className="text-[11px] text-slate-700 mt-1 leading-snug">{String(q.why)}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {report.messagingResearch.dataCollectionPlan.samplingGoal && (
                <div className="mt-4">
                  <p className="text-[10px] font-semibold text-amber-900/80 uppercase tracking-wide mb-1">Sampling goal</p>
                  <p className="text-[11px] text-amber-900 leading-snug">{String(report.messagingResearch.dataCollectionPlan.samplingGoal)}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Decision Advice */}
      {report.decisionAdvice && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 bg-indigo-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Decision Recommendation</h3>
          </div>
          <div className="space-y-4">
            <p className="text-slate-800 font-medium leading-relaxed text-[15px]">{report.decisionAdvice.recommendation}</p>
            {report.decisionAdvice.confidence && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-50 rounded-lg border border-indigo-100">
                <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Confidence</span>
                <span className="text-sm font-semibold text-indigo-900">{typeof report.decisionAdvice.confidence === 'string' ? report.decisionAdvice.confidence : report.decisionAdvice.confidence.level || report.decisionAdvice.confidence}</span>
                {typeof report.decisionAdvice.confidence === 'object' && report.decisionAdvice.confidence.explanation && (
                  <span className="text-xs text-indigo-600">({report.decisionAdvice.confidence.explanation})</span>
                )}
              </div>
            )}
            {report.decisionAdvice.keyFindings && report.decisionAdvice.keyFindings.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-200">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Key Findings</p>
                <div className="grid gap-3">
                  {report.decisionAdvice.keyFindings.map((finding: any, index: number) => (
                    <div key={index} className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-600 mt-2"></div>
                      <div className="flex-1">
                        {typeof finding === 'string' ? (
                          <p className="text-sm text-slate-700 leading-relaxed">{finding}</p>
                        ) : (
                          <div>
                            <p className="text-sm font-medium text-slate-900">{finding.finding}</p>
                            {finding.impact && <p className="text-xs text-slate-600 mt-1">{finding.impact}</p>}
                            {finding.data && <p className="text-xs text-indigo-600 mt-1 font-medium">{finding.data}</p>}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Evidence */}
      {report.evidence && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Supporting Evidence</h3>
          </div>
          <div className="space-y-4">
            {report.evidence.dataPoints && report.evidence.dataPoints.length > 0 && (
              <div className="mb-6">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Key Data Points</p>
                <div className="grid gap-3">
                  {report.evidence.dataPoints.map((point: any, index: number) => (
                    <div key={index} className="flex items-start gap-3 p-3 bg-emerald-50/50 rounded-lg border border-emerald-100">
                      <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-600 mt-2"></div>
                      <div className="flex-1">
                        {typeof point === 'string' ? (
                          <p className="text-sm text-slate-700">{point}</p>
                        ) : (
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{point.metric}: <span className="text-emerald-700">{point.value}</span></p>
                            {point.interpretation && <p className="text-xs text-slate-600 mt-1">{point.interpretation}</p>}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.evidence.sentiment && (
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-lg p-4 border border-purple-100 mb-6">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Sentiment Analysis</p>
                {typeof report.evidence.sentiment === 'string' ? (
                  <p className="text-sm text-slate-700 leading-relaxed">{report.evidence.sentiment}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-white rounded-lg border border-purple-100">
                      <p className="text-xs text-slate-500 mb-1">Overall</p>
                      <p className="text-sm font-semibold text-slate-900">{report.evidence.sentiment.overall}</p>
                    </div>
                    {report.evidence.sentiment.positivePercent && (
                      <div className="p-3 bg-white rounded-lg border border-green-100">
                        <p className="text-xs text-slate-500 mb-1">Positive</p>
                        <p className="text-sm font-semibold text-green-700">{formatPercent(report.evidence.sentiment.positivePercent)}</p>
                      </div>
                    )}
                    {report.evidence.sentiment.negativePercent && (
                      <div className="p-3 bg-white rounded-lg border border-red-100">
                        <p className="text-xs text-slate-500 mb-1">Negative</p>
                        <p className="text-sm font-semibold text-red-700">{formatPercent(report.evidence.sentiment.negativePercent)}</p>
                      </div>
                    )}
                    {report.evidence.sentiment.trend && (
                      <div className="p-3 bg-white rounded-lg border border-blue-100">
                        <p className="text-xs text-slate-500 mb-1">Trend</p>
                        <p className="text-sm font-semibold text-blue-700">{report.evidence.sentiment.trend}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {report.evidence.statisticalConfidence && (
              <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-4 border border-blue-100 mb-6">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Statistical Confidence</p>
                {typeof report.evidence.statisticalConfidence === 'string' ? (
                  <p className="text-sm text-slate-700 leading-relaxed">{report.evidence.statisticalConfidence}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-white rounded-lg border border-blue-100">
                      <p className="text-xs text-slate-500 mb-1">Level</p>
                      <p className="text-sm font-semibold text-blue-700 uppercase">{report.evidence.statisticalConfidence.level}</p>
                    </div>
                    {report.evidence.statisticalConfidence.score && (
                      <div className="p-3 bg-white rounded-lg border border-blue-100">
                        <p className="text-xs text-slate-500 mb-1">Score</p>
                        <p className="text-sm font-semibold text-blue-900">{(report.evidence.statisticalConfidence.score * 100).toFixed(1)}%</p>
                      </div>
                    )}
                    {report.evidence.statisticalConfidence.sampleSize && (
                      <div className="p-3 bg-white rounded-lg border border-blue-100">
                        <p className="text-xs text-slate-500 mb-1">Sample Size</p>
                        <p className="text-sm font-semibold text-slate-900">{report.evidence.statisticalConfidence.sampleSize} responses</p>
                      </div>
                    )}
                    {report.evidence.statisticalConfidence.reliability && (
                      <div className="p-3 bg-white rounded-lg border border-blue-100">
                        <p className="text-xs text-slate-500 mb-1">Reliability</p>
                        <p className="text-sm font-semibold text-slate-900">{report.evidence.statisticalConfidence.reliability}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {report.evidence.charts && report.evidence.charts.descriptions && report.evidence.charts.descriptions.length > 0 && (
              <div className="bg-gradient-to-br from-purple-50 via-indigo-50 to-purple-50 rounded-lg p-5 border border-purple-200 mb-6">
                <p className="text-sm font-semibold text-slate-900 mb-4 uppercase tracking-wide">Chart Insights</p>
                <div className="space-y-5">
                  {report.evidence.charts.descriptions.map((chart: any, index: number) => (
                    <div key={index} className="bg-white rounded-xl p-5 border border-purple-100 shadow-sm">
                      <div className="flex items-start gap-3 mb-3">
                        <div className="flex-shrink-0 w-1 h-6 bg-purple-600 rounded-full"></div>
                        <div className="flex-1">
                          <p className="font-semibold text-base text-slate-900 mb-2">{chart.chartName}</p>
                          <p className="text-sm text-slate-600 leading-relaxed mb-3">{chart.description}</p>
                          {chart.keyTakeaway && (
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-50 rounded-lg border border-purple-100 mb-3">
                              <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Key Takeaway</span>
                              <span className="text-xs text-purple-900 font-medium">{chart.keyTakeaway}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      {/* 실제 차트 렌더링 */}
                      {report.chartData && renderChart(chart, report.chartData)}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.evidence.customerQuotes && report.evidence.customerQuotes.length > 0 && (
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-5 border border-green-100 mb-6">
                <p className="text-sm font-semibold text-slate-900 mb-4 uppercase tracking-wide">Customer Voice Quotes</p>
                <div className="space-y-3">
                  {report.evidence.customerQuotes.map((quote: any, index: number) => (
                    <div key={index} className="bg-white rounded-lg p-4 border-l-4 border-green-500 shadow-sm">
                      <p className="text-sm text-slate-800 italic leading-relaxed mb-3">"{quote.quote}"</p>
                      <div className="flex gap-2">
                        {quote.category && (
                          <span className="text-xs px-2.5 py-1 bg-green-100 text-green-700 rounded-md font-medium">{quote.category}</span>
                        )}
                        {quote.sentiment && (
                          <span className="text-xs px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md font-medium">{quote.sentiment}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Action Items */}
      {report.actionItems && report.actionItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-6 bg-amber-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Action Items</h3>
          </div>
          <div className="space-y-3">
            <div className="grid gap-4">
              {report.actionItems.map((item: any, index: number) => (
                <div
                  key={index}
                  className={`p-4 rounded-xl border-l-4 shadow-sm ${
                    item.priority === 'high'
                      ? 'bg-gradient-to-r from-red-50 to-red-50/50 border-red-500'
                      : item.priority === 'medium'
                      ? 'bg-gradient-to-r from-amber-50 to-amber-50/50 border-amber-500'
                      : 'bg-gradient-to-r from-slate-50 to-slate-50/50 border-slate-400'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <p className="font-semibold text-slate-900 text-[15px] leading-relaxed flex-1">{item.action}</p>
                    <span
                      className={`text-xs px-3 py-1 rounded-lg font-semibold uppercase tracking-wide ml-3 ${
                        item.priority === 'high'
                          ? 'bg-red-100 text-red-700 border border-red-200'
                          : item.priority === 'medium'
                          ? 'bg-amber-100 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  {item.rationale && (
                    <p className="text-sm text-slate-700 mt-2 leading-relaxed">{item.rationale}</p>
                  )}
                  <div className="flex flex-wrap gap-4 mt-3">
                    {item.expectedImpact && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Impact</span>
                        <span className="text-sm font-medium text-blue-700">{item.expectedImpact}</span>
                      </div>
                    )}
                    {item.timeline && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Timeline</span>
                        <span className="text-sm font-medium text-slate-700">{item.timeline}</span>
                      </div>
                    )}
                    {item.dataSupport && (
                      <div className="flex items-start gap-2 w-full mt-2 p-2 bg-slate-50 rounded border border-slate-200">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex-shrink-0">Data Support:</span>
                        <span className="text-xs text-slate-700 leading-relaxed">{item.dataSupport}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Insights */}
      {report.insights && report.insights.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-6 bg-blue-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Detailed Insights</h3>
          </div>
          <div className="space-y-4">
            {report.insights.map((insight: any, index: number) => (
              <div key={index} className="bg-gradient-to-r from-blue-50/50 to-indigo-50/50 rounded-lg p-5 border-l-4 border-blue-500 shadow-sm">
                <h4 className="font-semibold text-slate-900 mb-2 text-[15px]">{insight.title}</h4>
                <p className="text-sm text-slate-700 mb-3 leading-relaxed">{insight.description}</p>
                {insight.data && (
                  <div className="mb-3 p-2 bg-white rounded border border-slate-200">
                    <p className="text-xs text-slate-600 italic">{insight.data}</p>
                  </div>
                )}
                {insight.implication && (
                  <div className="mt-3 pt-3 border-t border-blue-200">
                    <p className="text-sm text-blue-800 font-semibold">{insight.implication}</p>
                  </div>
                )}
                {insight.specificExamples && (
                  <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-xs font-semibold text-slate-700 mb-2 uppercase tracking-wide">Specific Examples</p>
                    <p className="text-xs text-slate-600 leading-relaxed italic">{insight.specificExamples}</p>
                  </div>
                )}
                {insight.chartReference && (
                  <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-purple-50 rounded-lg border border-purple-100">
                    <span className="text-xs">📊</span>
                    <span className="text-xs text-purple-700 font-medium">See: {insight.chartReference}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Voice Data Highlights */}
      {report.voiceDataHighlights && (
        <div className="bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 border border-blue-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-6 bg-blue-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Voice Survey Data Highlights</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {report.voiceDataHighlights.totalResponses && (
              <div className="bg-white rounded-lg p-4 border border-blue-100 shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Total Voice Responses</p>
                <p className="text-3xl font-bold text-blue-600">{report.voiceDataHighlights.totalResponses}</p>
              </div>
            )}
            {report.voiceDataHighlights.averageResponseLength && (
              <div className="bg-white rounded-lg p-4 border border-purple-100 shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Average Response Length</p>
                <p className="text-3xl font-bold text-purple-600">{report.voiceDataHighlights.averageResponseLength}</p>
              </div>
            )}
          </div>
          {report.voiceDataHighlights.keyThemes && report.voiceDataHighlights.keyThemes.length > 0 && (
            <div className="mb-5">
              <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Key Themes Identified</p>
              <div className="flex flex-wrap gap-2">
                {report.voiceDataHighlights.keyThemes.map((theme: string, index: number) => (
                  <span key={index} className="px-3 py-1.5 bg-white text-blue-700 rounded-lg text-sm font-medium border border-blue-200 shadow-sm">
                    {theme}
                  </span>
                ))}
              </div>
            </div>
          )}
          {report.voiceDataHighlights.unexpectedFindings && report.voiceDataHighlights.unexpectedFindings.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Unexpected Findings</p>
              <div className="space-y-2">
                {report.voiceDataHighlights.unexpectedFindings.map((finding: string, index: number) => (
                  <div key={index} className="flex items-start gap-2 p-3 bg-white rounded-lg border border-orange-100">
                    <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-orange-500 mt-2"></div>
                    <p className="text-sm text-slate-700 leading-relaxed">{finding}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Deep Analysis */}
      {report.deepAnalysis && (
        <div className="bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 border border-indigo-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-6 bg-indigo-600 rounded-full"></div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Deep Analysis & Patterns</h3>
          </div>
          <div className="space-y-4">
            {report.deepAnalysis.patterns && report.deepAnalysis.patterns.length > 0 && (
              <div className="mb-5">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Identified Patterns</p>
                <div className="space-y-2">
                  {report.deepAnalysis.patterns.map((pattern: string, index: number) => (
                    <div key={index} className="flex items-start gap-2 p-3 bg-white rounded-lg border border-indigo-100">
                      <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-600 mt-2"></div>
                      <p className="text-sm text-slate-700 leading-relaxed">{pattern}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.deepAnalysis.correlations && report.deepAnalysis.correlations.length > 0 && (
              <div className="mb-5">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Key Correlations</p>
                <div className="space-y-3">
                  {report.deepAnalysis.correlations.map((corr: any, index: number) => (
                    <div key={index} className="bg-white rounded-lg p-4 border border-indigo-200 shadow-sm">
                      <p className="font-semibold text-sm text-slate-900 mb-2">{corr.relationship}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <div className="px-2.5 py-1 bg-indigo-50 rounded border border-indigo-100">
                          <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Strength</span>
                          <span className="text-xs text-indigo-900 ml-2 font-medium">{corr.strength}</span>
                        </div>
                      </div>
                      <p className="text-xs text-indigo-800 mt-2 font-medium leading-relaxed">{corr.businessImpact}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.deepAnalysis.anomalies && report.deepAnalysis.anomalies.length > 0 && (
              <div className="mb-5">
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Anomalies & Unexpected Findings</p>
                <div className="space-y-2">
                  {report.deepAnalysis.anomalies.map((anomaly: string, index: number) => (
                    <div key={index} className="flex items-start gap-2 p-3 bg-orange-50 rounded-lg border border-orange-200">
                      <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-orange-600 mt-2"></div>
                      <p className="text-sm text-orange-900 leading-relaxed font-medium">{anomaly}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.deepAnalysis.statisticalInsights && report.deepAnalysis.statisticalInsights.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-slate-900 mb-3 uppercase tracking-wide">Statistical Insights</p>
                <div className="grid gap-3">
                  {report.deepAnalysis.statisticalInsights.map((insight: any, index: number) => (
                    <div key={index} className="bg-white rounded-lg p-4 border border-purple-200 shadow-sm">
                      <p className="font-semibold text-sm text-slate-900 mb-2">{insight.metric}: <span className="text-purple-700">{insight.value}</span></p>
                      <div className="flex gap-3 mt-2">
                        {insight.significance && (
                          <div className="px-2.5 py-1 bg-purple-50 rounded border border-purple-100">
                            <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Significance</span>
                            <span className="text-xs text-purple-900 ml-2 font-medium">{insight.significance}</span>
                          </div>
                        )}
                        {insight.confidenceInterval && (
                          <div className="px-2.5 py-1 bg-purple-50 rounded border border-purple-100">
                            <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">CI</span>
                            <span className="text-xs text-purple-900 ml-2 font-medium">{insight.confidenceInterval}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 차트 렌더링 함수 (리포트 내용에 맞게 차트 표시)
 */
function renderChart(chartInfo: any, chartData: any) {
  if (!chartInfo || !chartData) return null;

  // chartKey 또는 chartName으로 차트 데이터 찾기
  const chartKey = chartInfo.chartKey || chartInfo.chartName?.toLowerCase().replace(/\s+/g, '');
  const chartType = chartInfo.chartType || 'bar';
  
  let data: any[] = [];
  
  // chartKey로 직접 매칭 시도
  if (chartKey) {
    const keyMap: Record<string, string> = {
      'complainttypes': 'complaintTypes',
      'complaint': 'complaintTypes',
      'repurchasedistribution': 'repurchaseDistribution',
      'repurchase': 'repurchaseDistribution',
      'distribution': 'repurchaseDistribution',
      'sentimentdistribution': 'sentimentDistribution',
      'sentiment': 'sentimentDistribution',
      'sentimenttrend': 'sentimentTrend',
      'trend': 'sentimentTrend',
      'usagecontext': 'usageContext',
      'usage': 'usageContext',
      'efficacyperception': 'efficacyPerception',
      'efficacy': 'efficacyPerception',
      'emotionalintensity': 'emotionalIntensity',
      'topkeywords': 'topKeywords',
      'keywords': 'topKeywords',
      'expectationgaps': 'expectationGaps',
      'competitiveposition': 'competitivePosition',
      'position': 'competitivePosition',
    };

    const mappedKey = keyMap[chartKey] || chartKey;
    data = chartData[mappedKey] || [];
  }

  // chartKey로 찾지 못했으면 chartName으로 시도
  if (!data || data.length === 0) {
    const chartName = chartInfo.chartName?.toLowerCase() || '';
    if (chartName.includes('complaint')) {
      data = chartData.complaintTypes || [];
    } else if (chartName.includes('repurchase') || chartName.includes('distribution')) {
      data = chartData.repurchaseDistribution || [];
    } else if (chartName.includes('sentiment') && chartName.includes('distribution')) {
      data = chartData.sentimentDistribution || [];
    } else if (chartName.includes('sentiment') && chartName.includes('trend')) {
      data = chartData.sentimentTrend || [];
    } else if (chartName.includes('usage') || chartName.includes('context')) {
      data = chartData.usageContext || [];
    } else if (chartName.includes('efficacy') || chartName.includes('effect')) {
      data = chartData.efficacyPerception || [];
    } else if (chartName.includes('emotional') || chartName.includes('intensity')) {
      data = chartData.emotionalIntensity || [];
    } else if (chartName.includes('keyword') || chartName.includes('word')) {
      data = chartData.topKeywords || [];
    } else if (chartName.includes('expectation') || chartName.includes('gap')) {
      data = chartData.expectationGaps || [];
    } else if (chartName.includes('position') || chartName.includes('competitive')) {
      data = chartData.competitivePosition || [];
    }
  }

  if (!data || data.length === 0) {
    return null;
  }

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

  // 차트 타입 결정
  const finalChartType = chartInfo.chartType || chartType;

  if (finalChartType === 'bar' || !finalChartType) {
    return (
      <div className="h-64 mt-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              dataKey={data[0]?.range ? 'range' : data[0]?.type ? 'type' : data[0]?.when ? 'when' : data[0]?.position ? 'position' : data[0]?.keyword ? 'keyword' : data[0]?.level ? 'level' : data[0]?.category ? 'category' : 'name'} 
              angle={-45}
              textAnchor="end"
              height={80}
            />
            <YAxis />
            <Tooltip />
            <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]}>
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  } else if (finalChartType === 'pie') {
    return (
      <div className="h-64 mt-3">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, percent }) => `${name}: ${(((percent ?? 0) as number) * 100).toFixed(0)}%`}
              outerRadius={80}
              fill="#8884d8"
              dataKey="count"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  } else if (finalChartType === 'line') {
    return (
      <div className="h-64 mt-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="phase" />
            <YAxis domain={[0, 1]} />
            <Tooltip formatter={(value: any) => value.toFixed(2)} />
            <Bar dataKey="score" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  } else if (finalChartType === 'wordcloud') {
    return <WordCloudChart data={data} />;
  }

  return null;
}

/**
 * 워드클라우드 차트 컴포넌트
 */
function WordCloudChart({ data }: { data: any[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isClient || !canvasRef.current || !data || data.length === 0) return;

    // 동적 import로 wordcloud 로드
    import('wordcloud').then((WordCloud: any) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      const container = canvas.parentElement;
      if (!container) return;

      // Canvas 크기 설정
      canvas.width = container.clientWidth;
      canvas.height = 300;

      // WordCloud 데이터 준비 (word, count 형식)
      const wordList = data.map((item: any) => [item.word || item.keyword || item.name, item.count || 0]);

      // WordCloud 생성
      WordCloud.default(canvas, {
        list: wordList,
        gridSize: Math.round(16 * (canvas.width / 1024)),
        weightFactor: (size: number) => {
          const maxCount = data[0]?.count || 1;
          return (size / maxCount) * 50 + 15; // 15-65px 범위
        },
        fontFamily: 'Inter, system-ui, sans-serif',
        color: (word: string, weight: number, fontSize: number, distance: number, theta: number) => {
          // 빈도에 따라 색상 그라데이션
          const maxCount = data[0]?.count || 1;
          const ratio = weight / maxCount;
          if (ratio > 0.7) return '#3b82f6'; // 높은 빈도: 파란색
          if (ratio > 0.4) return '#10b981'; // 중간 빈도: 초록색
          return '#94a3b8'; // 낮은 빈도: 회색
        },
        rotateRatio: 0.3,
        rotationSteps: 2,
        backgroundColor: 'transparent',
        minSize: 12,
      });
    }).catch((err) => {
      console.warn('WordCloud library not available:', err);
    });
  }, [isClient, data]);

  if (!data || data.length === 0) {
    return (
      <div className="h-64 mt-3 flex items-center justify-center bg-slate-50 rounded-lg">
        <p className="text-sm text-slate-500">No word data available</p>
      </div>
    );
  }

  return (
    <div className="h-64 mt-3 relative">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
}

