'use client';

import { useMemo, useCallback } from 'react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import Button from '@/app/shared/components/Button';
import PageHeader from '@/app/shared/components/PageHeader';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import { useSurveys, useDeleteSurvey } from '@/hooks/useStudioData';

interface Survey {
  id: string;
  name: string;
  purposes: string[];
  language: string;
  estimated_time: number | null;
  status: string;
  created_at: string;
  questionCount: number;
  responseCount: number;
  slug?: string;
}

export default function SurveysPage() {
  const { data, isLoading, error } = useSurveys();
  const deleteSurvey = useDeleteSurvey();
  const dialog = useDialog();

  const surveys: Survey[] = data?.surveys || [];
  const hasError = error && !data?.isEmpty;

  // 날짜 포맷팅 (최적화: useCallback)
  const formatDate = useCallback((dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  }, []);

  // 시간 포맷팅 (최적화: useCallback)
  const formatTime = useCallback((seconds: number | null) => {
    if (!seconds) return 'N/A';
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  }, []);

  // 목적 표시명 변환 (최적화: useMemo)
  const purposeLabels = useMemo(() => ({
    'product_decision': 'Product Decision',
    'message_decision': 'Message Decision',
    'portfolio_decision': 'Portfolio Decision',
  }), []);


  if (isLoading) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 mt-4">Loading surveys...</p>
          </div>
        </div>
        <Dialog
          isOpen={dialog.isOpen}
          onClose={dialog.closeDialog}
          {...dialog.options}
        />
      </>
    );
  }

  if (hasError) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <Card className="text-center py-12">
            <p className="text-red-600 mb-4">{error?.message || 'Failed to load surveys'}</p>
            <Button onClick={() => window.location.reload()} variant="primary">
              Retry
            </Button>
          </Card>
        </div>
        <Dialog
          isOpen={dialog.isOpen}
          onClose={dialog.closeDialog}
          {...dialog.options}
        />
      </>
    );
  }

  return (
    <>
      <div className="p-8 max-w-[1200px] mx-auto animate-fade-in">
          <PageHeader
            title="Surveys"
            description="Manage your surveys"
            actions={
              <Link href="/studio/surveys/new">
                <Button variant="primary">+ New Survey</Button>
              </Link>
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {surveys.map((survey, idx) => (
              <Card 
                key={survey.id} 
                className="hover:shadow-lg transition-all duration-200 animate-slide-in"
                style={{ animationDelay: `${idx * 50}ms` }}
              >
                <div className="p-6">
                  <div className="flex flex-col h-full">
                    {/* 헤더 */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-xl font-semibold text-slate-900 mb-2 truncate">
                          {survey.name}
                        </h3>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge 
                            status={survey.status === 'active' ? 'active' : 'draft'}
                          >
                            {survey.status}
                          </Badge>
                          {survey.purposes.map((purpose, pidx) => (
                            <Badge 
                              key={pidx}
                              status="active"
                              className="bg-purple-100 text-purple-700 border-purple-200"
                            >
                              {purposeLabels[purpose as keyof typeof purposeLabels] || purpose}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 메타 정보 */}
                    <div className="space-y-2 mb-4 flex-1">
                      <div className="flex items-center gap-3 text-sm text-slate-600">
                        <span className="font-medium">Language:</span>
                        <span>{survey.language.toUpperCase()}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-slate-600">
                        <span className="font-medium">Questions:</span>
                        <span>{survey.questionCount}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-slate-600">
                        <span className="font-medium">Duration:</span>
                        <span>{formatTime(survey.estimated_time)}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-slate-600">
                        <span className="font-medium">Responses:</span>
                        <span>{survey.responseCount}</span>
                      </div>
                      <div className="text-xs text-slate-500 pt-2 border-t border-gray-100">
                        Created: {formatDate(survey.created_at)}
                      </div>
                    </div>

                    {/* 링크 */}
                    {survey.slug && (
                      <div className="mb-4">
                        <label className="block text-xs font-medium text-slate-500 mb-1">Survey Link</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={`${typeof window !== 'undefined' ? window.location.origin : ''}/${survey.slug}`}
                            readOnly
                            className="text-xs px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-slate-600 flex-1"
                            onClick={(e) => (e.target as HTMLInputElement).select()}
                          />
                          <button
                            onClick={() => {
                              const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/${survey.slug}`;
                              navigator.clipboard.writeText(url);
                              dialog.success('Link copied to clipboard!', 'Copied');
                            }}
                            className="text-xs px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 액션 버튼 */}
                    <div className="flex items-center gap-2 pt-4 border-t border-gray-100">
                      <Link href={`/studio/surveys/${survey.id}`} className="flex-1">
                        <Button 
                          variant="primary" 
                          className="w-full px-4 py-2 text-sm"
                        >
                          View Details
                        </Button>
                      </Link>
                      <Button 
                        variant="ghost" 
                        className="px-4 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={async () => {
                          dialog.confirm(
                            'Are you sure you want to delete this survey?',
                            async () => {
                              try {
                                await deleteSurvey.mutateAsync(survey.id);
                                dialog.success('Survey deleted successfully!', 'Success');
                              } catch (err: any) {
                                dialog.error(err.message || 'Failed to delete survey', 'Error');
                              }
                            },
                            'Delete Survey'
                          );
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {surveys.length === 0 && !hasError && (
            <Card className="text-center py-16 animate-fade-in">
              <div className="max-w-md mx-auto">
                <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">No surveys yet</h3>
                <p className="text-slate-600 mb-6 text-sm">
                  Create a survey for your product to start collecting voice feedback from customers.
                </p>
                <Link href="/studio/surveys/new">
                  <Button variant="primary" className="px-6 py-2.5">
                    Create Your First Survey
                  </Button>
                </Link>
              </div>
            </Card>
          )}
      </div>
      <Dialog
        isOpen={dialog.isOpen}
        onClose={dialog.closeDialog}
        {...dialog.options}
      />
    </>
  );
}
