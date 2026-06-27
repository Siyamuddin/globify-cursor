'use client';

import { useState, useMemo } from 'react';
import { Info } from 'lucide-react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import Select from '@/app/shared/components/Select';
import PageHeader from '@/app/shared/components/PageHeader';
import MaskedText from '@/app/shared/components/MaskedText';
import { useResponses } from '@/hooks/useStudioData';
// 서버 사이드에서 이미 마스킹 및 전처리가 완료된 데이터를 받음

interface Response {
  id: string;
  responseId: string;
  sessionId: string;
  surveyId: string;
  surveyName: string;
  turnNumber: number;
  question: string;
  answer: string;
  date: string;
  intent: number;
  sentiment: string;
}

interface Survey {
  id: string;
  name: string;
}

interface SessionGroup {
  sessionId: string;
  responses: Response[];
  surveyName: string;
  firstDate: string;
  lastDate: string;
  avgIntent: number;
  sentimentCounts: { positive: number; neutral: number; negative: number };
}

export default function ResponsesPage() {
  const [selectedSurvey, setSelectedSurvey] = useState<string>('all');
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(new Set());
  const { data, isLoading, error } = useResponses(selectedSurvey);

  const responses: Response[] = data?.responses || [];
  const surveys: Survey[] = data?.surveys || [];
  const hasError = error && !data?.isEmpty;

  // 필터링된 응답 목록 (최적화: useMemo)
  const filteredResponses = useMemo(() => {
    if (selectedSurvey === 'all') {
      return responses;
    }
    return responses.filter(r => r.surveyId === selectedSurvey);
  }, [responses, selectedSurvey]);

  // 세션별로 그룹화 (최적화: useMemo)
  const sessionGroups = useMemo(() => {
    const groups = new Map<string, Response[]>();
    
    filteredResponses.forEach(response => {
      const sessionId = response.sessionId || 'no-session';
      if (!groups.has(sessionId)) {
        groups.set(sessionId, []);
      }
      groups.get(sessionId)!.push(response);
    });

    // 각 세션 그룹을 SessionGroup 형식으로 변환
    const sessionGroupsArray: SessionGroup[] = Array.from(groups.entries()).map(([sessionId, sessionResponses]) => {
      // turn_number 순서로 정렬
      const sortedResponses = [...sessionResponses].sort((a, b) => {
        if (a.turnNumber !== b.turnNumber) {
          return a.turnNumber - b.turnNumber;
        }
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      });
      
      const dates = sortedResponses.map(r => new Date(r.date).getTime());
      const intents = sortedResponses.map(r => r.intent).filter(i => i > 0);
      const avgIntent = intents.length > 0 
        ? intents.reduce((sum, i) => sum + i, 0) / intents.length 
        : 0;

      const sentimentCounts = sortedResponses.reduce((acc, r) => {
        acc[r.sentiment as 'positive' | 'neutral' | 'negative']++;
        return acc;
      }, { positive: 0, neutral: 0, negative: 0 });

      return {
        sessionId,
        responses: sortedResponses,
        surveyName: sortedResponses[0]?.surveyName || 'Unknown Survey',
        firstDate: sortedResponses[0]?.date || '',
        lastDate: sortedResponses[sortedResponses.length - 1]?.date || '',
        avgIntent,
        sentimentCounts,
      };
    });

    // 최신 세션부터 정렬
    return sessionGroupsArray.sort((a, b) => 
      new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime()
    );
  }, [filteredResponses]);

  const toggleSession = (sessionId: string) => {
    setExpandedSessions(prev => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  // 설문지 옵션 (최적화: useMemo)
  const surveyOptions = useMemo(() => [
    { value: 'all', label: 'All Surveys' },
    ...surveys.map(s => ({ value: s.id, label: s.name }))
  ], [surveys]);

  if (isLoading && responses.length === 0) {
    return (
      <div className="p-8 max-w-[1200px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading responses...</p>
        </div>
      </div>
    );
  }

  if (hasError && responses.length === 0) {
    return (
      <div className="p-8 max-w-[1200px] mx-auto">
        <Card className="text-center py-12">
          <p className="text-red-600 mb-4">{error?.message || 'Failed to load responses'}</p>
          <Button onClick={() => window.location.reload()} variant="primary">
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1200px] mx-auto animate-fade-in">
          <PageHeader
            title="Responses"
            description="View and analyze voice survey responses"
          />

          {/* About the Data Display */}
          <Card className="mb-6 animate-slide-in">
            <div className="p-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm text-blue-900">
                    <p className="font-medium mb-1">About the Data Display</p>
                    <p className="text-blue-700">
                      The conversation transcripts shown here are simplified summaries for your reference. 
                      Our analysis uses the original, unprocessed voice data with advanced AI models to provide 
                      comprehensive insights. If you notice any discrepancies between what you see and what you remember, 
                      this is because the displayed text is a simplified version, while the analysis is based on the 
                      complete original data.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 설문지 필터 */}
          <Card className="mb-6 animate-slide-in">
            <div className="p-4">
              <div className="flex items-center gap-4">
                <label className="text-sm font-medium text-slate-700 whitespace-nowrap">Filter by Survey:</label>
                <Select
                  options={surveyOptions}
                  value={selectedSurvey}
                  onChange={(e) => setSelectedSurvey(e.target.value)}
                  className="flex-1"
                />
                <span className="text-sm text-slate-500 whitespace-nowrap">
                  {sessionGroups.length} session{sessionGroups.length !== 1 ? 's' : ''} • {filteredResponses.length} question{filteredResponses.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </Card>

          {/* 세션별 그룹화된 응답 리스트 */}
          <div className="space-y-4">
            {sessionGroups.map((session, idx) => {
              const isExpanded = expandedSessions.has(session.sessionId);
              
              return (
                <Card 
                  key={session.sessionId}
                  className="animate-slide-in"
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {/* 세션 헤더 (클릭 가능) */}
                  <div 
                    className="p-4 cursor-pointer hover:bg-slate-50 transition-colors border-b border-slate-200"
                    onClick={() => toggleSession(session.sessionId)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-slate-900">{session.surveyName}</span>
                        <span className="text-sm text-slate-500">•</span>
                        <span className="text-sm text-slate-600">
                          {session.responses.length} question{session.responses.length !== 1 ? 's' : ''}
                        </span>
                        <span className="text-sm text-slate-500">•</span>
                        <span className="text-sm text-slate-500">{session.firstDate}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-blue-600 text-sm font-medium">
                          {isExpanded ? 'Collapse' : 'Expand'}
                        </span>
                        <svg 
                          className={`w-5 h-5 text-blue-600 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          fill="none" 
                          stroke="currentColor" 
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* 확장된 질문-답변 목록 */}
                  {isExpanded && (
                    <div className="border-t border-slate-200">
                      <div className="p-4 space-y-4">
                        {session.responses.map((response) => (
                          <div
                            key={response.id}
                            className="p-4 bg-slate-50 rounded-lg border border-slate-200"
                          >
                            <div className="flex items-center gap-2 mb-3">
                              <span className="text-xs text-slate-500">{response.date}</span>
                            </div>
                            {response.question && (
                              <div className="mb-3">
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-blue-600 mt-0.5">Q:</span>
                                  <p className="text-sm font-medium text-slate-900 leading-relaxed flex-1">
                                    <MaskedText text={response.question} />
                                  </p>
                                </div>
                              </div>
                            )}
                            {response.answer && (
                              <div>
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-green-600 mt-0.5">A:</span>
                                  <p className="text-sm text-slate-700 leading-relaxed flex-1">
                                    <MaskedText text={response.answer} />
                                  </p>
                                </div>
                              </div>
                            )}
                            {!response.question && !response.answer && (
                              <p className="text-sm text-slate-500 italic">No content</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {filteredResponses.length === 0 && !isLoading && !hasError && (
            <Card className="text-center py-16 animate-fade-in">
              <div className="max-w-md mx-auto">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">No responses yet</h3>
                <p className="text-slate-600 mb-6 text-sm">
                  {selectedSurvey === 'all' 
                    ? 'Create a survey and share it with customers to start collecting voice responses.'
                    : 'Share your survey with customers to start receiving responses.'}
                </p>
                {selectedSurvey === 'all' && (
                  <Link href="/studio/surveys/new">
                    <Button variant="primary" className="px-6 py-2.5">
                      Create a Survey
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          )}
    </div>
  );
}
