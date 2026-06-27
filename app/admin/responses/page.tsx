'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, MessageSquare, Filter, ChevronDown, ChevronUp, Eye, Trash2, FileText } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/app/shared/hooks/useDialog';
import Dialog from '@/app/shared/components/Dialog';
import MaskedText from '@/app/shared/components/MaskedText';

interface ResponseData {
  id: string;
  surveyId: string;
  surveyName: string;
  brand: {
    id: string;
    name: string;
    user: {
      id: string;
      email: string;
      name: string;
    } | null;
  };
  sessionId: string;
  transcript: string;
  sentiment: string | null;
  intentScore: number | null;
  createdAt: string;
}

export default function ResponsesManagement() {
  const { profile } = useAuth();
  const searchParams = useSearchParams();
  const dialog = useDialog();
  const [responses, setResponses] = useState<ResponseData[]>([]);
  const [filteredResponses, setFilteredResponses] = useState<ResponseData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [surveyFilter, setSurveyFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'created_at' | 'sentiment' | 'intent_score'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedResponse, setSelectedResponse] = useState<ResponseData | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [surveys, setSurveys] = useState<Array<{ id: string; name: string }>>([]);
  const [brands, setBrands] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    loadResponses();
    loadSurveys();
    loadBrands();
  }, []);

  // 필터나 정렬 변경 시 서버에서 다시 로드
  useEffect(() => {
    if (!isLoading) {
      loadResponses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surveyFilter, brandFilter, sortBy, sortOrder]);

  useEffect(() => {
    filterResponses();
  }, [responses, searchQuery]);

  async function loadSurveys() {
    try {
      const response = await fetch('/api/admin/surveys?limit=1000');
      if (response.ok) {
        const data = await response.json();
        setSurveys(data.surveys || []);
      }
    } catch (error) {
      console.error('Failed to load surveys:', error);
    }
  }

  async function loadBrands() {
    try {
      const response = await fetch('/api/admin/brands');
      if (response.ok) {
        const data = await response.json();
        setBrands(data.brands || []);
      }
    } catch (error) {
      console.error('Failed to load brands:', error);
    }
  }

  async function loadResponses() {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      if (surveyFilter !== 'all') params.set('surveyId', surveyFilter);
      if (brandFilter !== 'all') params.set('brandId', brandFilter);
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);

      const response = await fetch(`/api/admin/responses?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load responses');
      }
      const data = await response.json();
      setResponses(data.responses || []);
    } catch (error) {
      console.error('Failed to load responses:', error);
      dialog.error('Failed to load responses. Please try again.', 'Error');
    } finally {
      setIsLoading(false);
    }
  }

  function filterResponses() {
    let filtered = [...responses];

    // 검색 필터 (이미 서버에서 처리되지만 클라이언트에서도 추가 필터링 가능)
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (response) =>
          response.transcript?.toLowerCase().includes(query) ||
          response.surveyName?.toLowerCase().includes(query) ||
          response.brand?.name?.toLowerCase().includes(query)
      );
    }

    // 정렬
    filtered.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortBy) {
        case 'sentiment':
          aValue = a.sentiment || '';
          bValue = b.sentiment || '';
          break;
        case 'intent_score':
          aValue = a.intentScore || 0;
          bValue = b.intentScore || 0;
          break;
        case 'created_at':
        default:
          aValue = new Date(a.createdAt).getTime();
          bValue = new Date(b.createdAt).getTime();
          break;
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    setFilteredResponses(filtered);
  }

  function handleSort(column: 'created_at' | 'sentiment' | 'intent_score') {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('desc');
    }
  }

  async function handleViewDetails(response: ResponseData) {
    try {
      const detailResponse = await fetch(`/api/admin/responses/${response.id}`);
      if (!detailResponse.ok) {
        throw new Error('Failed to load response details');
      }
      const data = await detailResponse.json();
      setSelectedResponse(data.response);
      setShowDetailModal(true);
    } catch (error) {
      console.error('Failed to load response details:', error);
      dialog.error('Failed to load response details. Please try again.', 'Error');
    }
  }

  function handleDeleteResponse(responseId: string, surveyName: string) {
    dialog.confirm(
      `정말로 이 응답을 삭제하시겠습니까?\n\n설문: ${surveyName}\n\n⚠️ 경고: 이 작업은 되돌릴 수 없으며, 응답 데이터와 분석 결과가 영구적으로 삭제됩니다.`,
      () => {
        fetch(`/api/admin/responses/${responseId}`, {
          method: 'DELETE',
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              throw new Error(errorData.error || 'Failed to delete response');
            }
            dialog.success('응답이 성공적으로 삭제되었습니다.', 'Success');
            // 상태 업데이트로 즉시 반영
            setResponses((prevResponses) => prevResponses.filter((r) => r.id !== responseId));
          })
          .catch((error: any) => {
            console.error('Failed to delete response:', error);
            dialog.error(error.message || '응답 삭제에 실패했습니다. 다시 시도해주세요.', 'Error');
          });
      },
      '⚠️ 응답 삭제 확인'
    );
  }

  function getSentimentBadge(sentiment: string | null) {
    if (!sentiment) return null;
    
    const sentimentConfig: Record<string, { label: string; color: string; bgColor: string }> = {
      positive: { label: 'Positive', color: 'text-green-700', bgColor: 'bg-green-100' },
      neutral: { label: 'Neutral', color: 'text-slate-700', bgColor: 'bg-slate-100' },
      negative: { label: 'Negative', color: 'text-red-700', bgColor: 'bg-red-100' },
    };

    const config = sentimentConfig[sentiment] || sentimentConfig.neutral;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.color} ${config.bgColor}`}>
        {config.label}
      </span>
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading responses...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="Response Management"
        description="Manage all responses across all brands"
      />

      {/* 필터 및 검색 */}
      <Card className="mb-6">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* 검색 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search responses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 설문 필터 */}
            <select
              value={surveyFilter}
              onChange={(e) => setSurveyFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Surveys</option>
              {surveys.map((survey) => (
                <option key={survey.id} value={survey.id}>
                  {survey.name}
                </option>
              ))}
            </select>

            {/* 브랜드 필터 */}
            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Brands</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>

            {/* 새로고침 버튼 */}
            <button
              onClick={loadResponses}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold"
            >
              Refresh
            </button>
          </div>
        </div>
      </Card>

      {/* 응답 목록 테이블 */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Survey / Brand
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Transcript Preview
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('sentiment')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Sentiment
                    {sortBy === 'sentiment' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('intent_score')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Intent Score
                    {sortBy === 'intent_score' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('created_at')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Created
                    {sortBy === 'created_at' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredResponses.length > 0 ? (
                filteredResponses.map((response) => (
                  <tr key={response.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{response.surveyName}</p>
                        <p className="text-xs text-slate-500">{response.brand?.name || 'Unknown Brand'}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-md">
                        <p className="text-sm text-slate-900 line-clamp-2">
                          <MaskedText text={response.transcript} />
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {getSentimentBadge(response.sentiment)}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {response.intentScore !== null ? response.intentScore.toFixed(1) : 'N/A'}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {new Date(response.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleViewDetails(response)}
                          className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteResponse(response.id, response.surveyName)}
                          className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No responses found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 응답 상세 모달 */}
      {showDetailModal && selectedResponse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowDetailModal(false)}
          />
          <div
            className="relative w-full max-w-2xl bg-white rounded-lg shadow-xl animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Response Details</h3>
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-sm font-semibold text-slate-700">Survey</label>
                  <p className="mt-1 text-slate-900">{selectedResponse.surveyName}</p>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Brand</label>
                  <p className="mt-1 text-slate-900">{selectedResponse.brand?.name || 'Unknown Brand'}</p>
                  {selectedResponse.brand?.user && (
                    <p className="text-sm text-slate-500">{selectedResponse.brand.user.email}</p>
                  )}
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Sentiment</label>
                  <div className="mt-1">{getSentimentBadge(selectedResponse.sentiment)}</div>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Intent Score</label>
                  <p className="mt-1 text-slate-900">
                    {selectedResponse.intentScore !== null ? selectedResponse.intentScore.toFixed(1) : 'N/A'}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Full Transcript</label>
                  <div className="mt-1 p-3 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-900 whitespace-pre-wrap">
                      <MaskedText text={(selectedResponse as any).transcript || ''} />
                    </p>
                  </div>
                </div>
                {(selectedResponse as any).turns && (selectedResponse as any).turns.length > 0 && (
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Question-Answer Pairs</label>
                    <div className="mt-2 space-y-3">
                      {(selectedResponse as any).turns.map((turn: any, idx: number) => (
                        <div key={turn.id || idx} className="p-3 bg-slate-50 rounded-lg">
                          <p className="text-xs font-semibold text-slate-600 mb-1">Q{turn.turn_number || idx + 1}</p>
                          <p className="text-sm text-slate-900 mb-2">
                            <MaskedText text={turn.question_text || ''} />
                          </p>
                          <p className="text-xs font-semibold text-slate-600 mb-1">Answer</p>
                          <p className="text-sm text-slate-900">
                            <MaskedText text={turn.answer_text || ''} />
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-sm font-semibold text-slate-700">Created</label>
                  <p className="mt-1 text-slate-900">{new Date(selectedResponse.createdAt).toLocaleString()}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Dialog
        isOpen={dialog.isOpen}
        onClose={dialog.closeDialog}
        {...dialog.options}
      />
    </div>
  );
}

