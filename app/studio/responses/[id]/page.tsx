'use client';

import { use } from 'react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import PageHeader from '@/app/shared/components/PageHeader';
import Dialog from '@/app/shared/components/Dialog';
import MaskedText from '@/app/shared/components/MaskedText';
import { useDialog } from '@/app/shared/hooks/useDialog';
import { useResponse } from '@/hooks/useStudioData';
// 서버 사이드에서 이미 마스킹 및 전처리가 완료된 데이터를 받음

export default function ResponseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const { data, isLoading, error } = useResponse(resolvedParams.id);
  const dialog = useDialog();

  const responseData = data?.response;

  if (isLoading) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 mt-4">Loading response...</p>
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

  if (error || (!isLoading && !responseData)) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <Card className="text-center py-12">
            <p className="text-red-600 mb-4">{error?.message || 'Response not found'}</p>
            <Link href="/studio/responses">
              <Button variant="primary">Back to Responses</Button>
            </Link>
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

  // 트랜스크립트 파싱 (response turns 또는 전체 transcript 사용)
  // 서버 사이드에서 이미 마스킹 및 전처리가 완료된 데이터
  interface TranscriptItem {
    role: string;
    text: string;
  }
  
  const transcript: TranscriptItem[] = responseData.turns && responseData.turns.length > 0
    ? responseData.turns.map((turn: any) => {
        const text = turn.user_text || turn.assistant_text || turn.question_text || turn.answer_text || '';
        return {
          role: turn.role || (turn.question_text ? 'assistant' : 'user'),
          text: text,
        };
      })
    : responseData.transcript
    ? [{
        role: 'user',
        text: responseData.transcript,
      }]
    : [];

  return (
    <>
      <div className="p-8 max-w-[1200px] mx-auto animate-fade-in">
          <PageHeader
            title={`Response #${resolvedParams.id.substring(0, 8)}`}
            backHref="/studio/responses"
            backLabel="Back to Responses"
          />

          <div className="space-y-6">
            {/* 기본 정보 */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-slate-500 mb-1">Survey</p>
                    <p className="font-medium text-slate-900">{responseData.surveyName || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-1">Date</p>
                    <p className="font-medium text-slate-900">{responseData.date || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-1">Intent</p>
                    <p className="font-medium text-slate-900">{responseData.intent?.toFixed(1) || 'N/A'}/5</p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-1">Sentiment</p>
                    <p className="font-medium text-slate-900 capitalize">{responseData.sentiment || 'N/A'}</p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Transcript */}
            <Card className="animate-slide-in" style={{ animationDelay: '100ms' }}>
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-slate-900">Transcript</h2>
                  <div className="flex items-center gap-2">
                    <Button 
                      variant="ghost" 
                      className="px-3 py-1.5 text-sm"
                      onClick={() => {
                        const fullText = transcript.map((t) => `${t.role}: ${t.text}`).join('\n\n');
                        navigator.clipboard.writeText(fullText);
                        dialog.success('Copied to clipboard', 'Copied');
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
                <div className="space-y-4">
                  {transcript.length > 0 ? (
                    transcript.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-3 animate-fade-in" style={{ animationDelay: `${idx * 50}ms` }}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-200 ${
                          item.role === 'user'
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 text-gray-700'
                        }`}>
                          {item.role === 'user' ? 'U' : 'I'}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-600 mb-1">
                            {item.role === 'user' ? 'User' : 'Interviewer'}
                          </p>
                          <p className="text-sm text-slate-900">
                            <MaskedText text={item.text} />
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-500 text-sm">
                      No transcript available
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* Analysis */}
            <Card className="animate-slide-in" style={{ animationDelay: '200ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Analysis</h2>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-600">Intent</span>
                    <span className="text-sm font-medium text-slate-900">
                      {responseData.intent?.toFixed(1) || 'N/A'}/5
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-600">Sentiment</span>
                    <span className={`text-sm font-medium capitalize ${
                      responseData.sentiment === 'positive' ? 'text-green-600' :
                      responseData.sentiment === 'negative' ? 'text-red-600' :
                      'text-gray-600'
                    }`}>
                      {responseData.sentiment || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            {/* Personal Information 섹션 제거 - 서버에서 personal_info를 전달하지 않음 (보안 강화) */}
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
