'use client';

import { useEffect, useMemo, useState } from 'react';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import Select from '@/app/shared/components/Select';
import { useSurveys } from '@/hooks/useStudioData';

type RowResult = {
  session_uuid: string;
  ok: boolean;
  status?: number;
  message?: string;
};

type MissingRow = {
  session_id: string;
  session_uuid: string | null;
};

export default function ModalTestPage() {
  const { data: surveysData, isLoading: surveysLoading } = useSurveys();

  const [selectedSurveyId, setSelectedSurveyId] = useState<string>('');
  const [includeIncomplete, setIncludeIncomplete] = useState(false);
  const [surveyQuery, setSurveyQuery] = useState('');

  const [raw, setRaw] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [results, setResults] = useState<RowResult[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);

  const [isFinding, setIsFinding] = useState(false);
  const [missing, setMissing] = useState<MissingRow[]>([]);
  const [findMeta, setFindMeta] = useState<{ expected: number; analytics: number } | null>(null);

  useEffect(() => {
    const surveys = surveysData?.surveys || [];
    if (!selectedSurveyId && surveys.length > 0) {
      setSelectedSurveyId(surveys[0].id);
    }
  }, [surveysData, selectedSurveyId]);

  const allSurveys = useMemo(() => {
    return (surveysData?.surveys || []) as any[];
  }, [surveysData]);

  const surveyOptions = useMemo(() => {
    const q = surveyQuery.trim().toLowerCase();
    const surveys = allSurveys;
    const filtered = !q ? surveys : surveys.filter((s: any) => String(s?.name || '').toLowerCase().includes(q));
    return filtered.map((s: any) => ({ value: s.id, label: s.name }));
  }, [allSurveys, surveyQuery]);

  const availablePurposes = useMemo(() => {
    const survey = allSurveys.find((s: any) => s.id === selectedSurveyId);
    return (survey?.purposes || []) as string[];
  }, [allSurveys, selectedSurveyId]);

  // purpose는 UI에 노출하지 않고, 내부 규칙으로 자동 선택
  const selectedPurpose = useMemo(() => {
    if (!availablePurposes || availablePurposes.length === 0) return '';
    if (availablePurposes.includes('product_decision')) return 'product_decision';
    return availablePurposes[0];
  }, [availablePurposes]);

  useEffect(() => {
    if (!selectedSurveyId) return;
    setMissing([]);
    setFindMeta(null);
    setResults([]);
    setLastError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSurveyId]);

  const uuids = useMemo(() => {
    const parts = raw
      .split(/[\s,]+/g)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(parts));
  }, [raw]);

  const canSend = uuids.length > 0 && !isSending;

  const findMissing = async () => {
    if (!selectedSurveyId || !selectedPurpose) return;
    setIsFinding(true);
    setLastError(null);
    setMissing([]);
    setFindMeta(null);
    try {
      const res = await fetch(
        `/api/admin/missing-analytics?surveyId=${encodeURIComponent(selectedSurveyId)}&purpose=${encodeURIComponent(
          selectedPurpose
        )}&includeIncomplete=${includeIncomplete ? 'true' : 'false'}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) {
        setLastError(data?.error || '누락된 분석을 조회하지 못했습니다.');
        return;
      }
      setMissing(Array.isArray(data?.missing) ? data.missing : []);
      setFindMeta({ expected: data?.expected ?? 0, analytics: data?.analytics ?? 0 });

      const triggerable = (data?.missing || []).map((m: any) => m.session_uuid).filter(Boolean);
      if (triggerable.length > 0) {
        setRaw(triggerable.join('\n'));
      }
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsFinding(false);
    }
  };

  const send = async () => {
    if (!canSend) return;
    setIsSending(true);
    setLastError(null);
    setResults([]);

    try {
      const concurrency = 3;
      const out: RowResult[] = [];

      for (let i = 0; i < uuids.length; i += concurrency) {
        const batch = uuids.slice(i, i + concurrency);
        // eslint-disable-next-line no-await-in-loop
        const batchResults = await Promise.all(
          batch.map(async (session_uuid) => {
            try {
              const res = await fetch('/api/modal/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_id: session_uuid }),
              });
              const data = await res.json().catch(() => ({}));
              return {
                session_uuid,
                ok: res.ok,
                status: res.status,
                message: data?.message || data?.error || undefined,
              } satisfies RowResult;
            } catch (e) {
              return {
                session_uuid,
                ok: false,
                message: e instanceof Error ? e.message : String(e),
              } satisfies RowResult;
            }
          })
        );
        out.push(...batchResults);
        setResults([...out]);
      }
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">모달 분석 재요청 (관리자/로컬)</h1>
          <p className="text-sm text-slate-600 mt-1">
            설문을 선택하면 목적(purpose)은 자동으로 선택됩니다. “누락된 분석 찾기”로 빠진 세션을 찾고, 아래에서 모달 분석을 재요청할 수 있어요. (
            <code className="px-1 py-0.5 bg-slate-100 rounded">/api/modal/analyze</code>로 fire-and-forget)
          </p>
          <p className="text-[12px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mt-3">
            주의: 로컬 디버그 페이지입니다. Git에 커밋/푸시하지 마세요.
          </p>
        </div>
      </div>

      <Card>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2">
              <p className="text-sm font-semibold text-slate-900 mb-2">설문 검색/선택</p>
              <input
                value={surveyQuery}
                onChange={(e) => setSurveyQuery(e.target.value)}
                placeholder="설문 이름으로 검색"
                className="w-full mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Select
                value={selectedSurveyId}
                onChange={(e) => setSelectedSurveyId(e.target.value)}
                disabled={surveysLoading}
                options={surveyOptions}
              />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 mb-2">자동 목적</p>
              <div className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-sm text-slate-700">
                {selectedPurpose || '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
              <input
                type="checkbox"
                checked={includeIncomplete}
                onChange={(e) => setIncludeIncomplete(e.target.checked)}
                className="rounded border-slate-300"
              />
              완료되지 않은 세션도 포함(고급)
            </label>
            <Button onClick={findMissing} disabled={!selectedSurveyId || !selectedPurpose || isFinding} className="flex items-center gap-2">
              {isFinding ? '찾는 중…' : '누락된 분석 찾기'}
            </Button>
          </div>

          {findMeta && (
            <p className="text-xs text-slate-600">
              대상 세션: <span className="font-semibold">{findMeta.expected}</span> • 분석 row:{' '}
              <span className="font-semibold">{findMeta.analytics}</span> • 누락:{' '}
              <span className="font-semibold text-rose-700">{missing.length}</span>
            </p>
          )}

          {missing.length > 0 && (
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="grid grid-cols-12 bg-slate-50 text-[12px] font-semibold text-slate-600">
                <div className="col-span-6 px-3 py-2 border-r border-slate-200">session_id</div>
                <div className="col-span-6 px-3 py-2">session_uuid (sessions.id)</div>
              </div>
              {missing.slice(0, 50).map((m) => (
                <div key={m.session_id} className="grid grid-cols-12 text-[12px] text-slate-700">
                  <div className="col-span-6 px-3 py-2 border-t border-slate-200 border-r border-slate-200 font-mono break-all">
                    {m.session_id}
                  </div>
                  <div className="col-span-6 px-3 py-2 border-t border-slate-200 font-mono break-all">
                    {m.session_uuid || <span className="text-slate-400">(unknown)</span>}
                  </div>
                </div>
              ))}
              {missing.length > 50 && (
                <div className="px-3 py-2 border-t border-slate-200 text-[12px] text-slate-500">
                  50개만 표시 중…
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="p-6 space-y-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 mb-2">요청할 Session UUID (sessions.id)</p>
            <textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder="UUID를 줄바꿈/공백/콤마로 구분해서 입력"
              className="w-full min-h-[140px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex items-center justify-between mt-2">
              <p className="text-xs text-slate-500">
                인식된 UUID: <span className="font-semibold text-slate-700">{uuids.length}</span>
              </p>
              <Button
                onClick={send}
                disabled={!canSend}
                className="flex items-center gap-2"
                title={!uuids.length ? 'UUID를 1개 이상 입력하세요' : undefined}
              >
                {isSending ? '요청 중…' : '모달에 재분석 요청'}
              </Button>
            </div>
          </div>

          {lastError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {lastError}
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-900">요청 결과</p>
              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="grid grid-cols-12 bg-slate-50 text-[12px] font-semibold text-slate-600">
                  <div className="col-span-7 px-3 py-2 border-r border-slate-200">session_uuid</div>
                  <div className="col-span-2 px-3 py-2 border-r border-slate-200">상태</div>
                  <div className="col-span-3 px-3 py-2">메시지</div>
                </div>
                {results.map((r) => (
                  <div key={r.session_uuid} className="grid grid-cols-12 text-[12px] text-slate-700">
                    <div className="col-span-7 px-3 py-2 border-t border-slate-200 border-r border-slate-200 font-mono break-all">
                      {r.session_uuid}
                    </div>
                    <div className="col-span-2 px-3 py-2 border-t border-slate-200 border-r border-slate-200">
                      <span className={r.ok ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {r.status ?? (r.ok ? 'ok' : 'error')}
                      </span>
                    </div>
                    <div className="col-span-3 px-3 py-2 border-t border-slate-200 text-slate-600 break-words">
                      {r.message || ''}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                요청이 성공해도 분석은 비동기라 바로 반영되지 않을 수 있어요. 잠시 후{' '}
                <code className="px-1 py-0.5 bg-slate-100 rounded">session_analytics</code>에 들어오는지 확인하세요.
              </p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}


