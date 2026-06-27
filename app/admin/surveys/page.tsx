'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, FileText, Filter, ChevronDown, ChevronUp, MoreVertical, Trash2, Archive, Play, Eye } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/app/shared/hooks/useDialog';
import Dialog from '@/app/shared/components/Dialog';
import { getAvailableDomains } from '@/lib/domains/registry';

interface SurveyData {
  id: string;
  name: string;
  purposes: string[];
  domain: string;
  language: string;
  estimated_time: number | null;
  status: string;
  created_at: string;
  updated_at: string;
  brand: {
    id: string;
    name: string;
    user: {
      id: string;
      email: string;
      name: string;
    };
  };
  questionCount: number;
  responseCount: number;
}

export default function SurveysManagement() {
  const { profile } = useAuth();
  const searchParams = useSearchParams();
  const dialog = useDialog();
  const [surveys, setSurveys] = useState<SurveyData[]>([]);
  const [filteredSurveys, setFilteredSurveys] = useState<SurveyData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [domainFilter, setDomainFilter] = useState<string>(searchParams.get('domain') || 'all');
  const [sortBy, setSortBy] = useState<'created_at' | 'name' | 'response_count'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedSurvey, setSelectedSurvey] = useState<SurveyData | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [brands, setBrands] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    loadSurveys();
    loadBrands();
  }, []);

  // 필터나 정렬 변경 시 서버에서 다시 로드
  useEffect(() => {
    if (!isLoading) {
      loadSurveys();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, brandFilter, domainFilter, sortBy, sortOrder]);

  useEffect(() => {
    filterSurveys();
  }, [surveys, searchQuery]);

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

  async function loadSurveys() {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (brandFilter !== 'all') params.set('brandId', brandFilter);
      if (domainFilter !== 'all') params.set('domain', domainFilter);
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);

      const response = await fetch(`/api/admin/surveys?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load surveys');
      }
      const data = await response.json();
      setSurveys(data.surveys || []);
    } catch (error) {
      console.error('Failed to load surveys:', error);
      dialog.error('Failed to load surveys. Please try again.', 'Error');
    } finally {
      setIsLoading(false);
    }
  }

  function filterSurveys() {
    let filtered = [...surveys];

    // 검색 필터 (이미 서버에서 처리되지만 클라이언트에서도 추가 필터링 가능)
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (survey) =>
          survey.name?.toLowerCase().includes(query) ||
          survey.brand?.name?.toLowerCase().includes(query)
      );
    }

    // 정렬
    filtered.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortBy) {
        case 'name':
          aValue = a.name || '';
          bValue = b.name || '';
          break;
        case 'response_count':
          aValue = a.responseCount || 0;
          bValue = b.responseCount || 0;
          break;
        case 'created_at':
        default:
          aValue = new Date(a.created_at).getTime();
          bValue = new Date(b.created_at).getTime();
          break;
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    setFilteredSurveys(filtered);
  }

  function handleSort(column: 'created_at' | 'name' | 'response_count') {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('desc');
    }
  }

  function handleViewDetails(survey: SurveyData) {
    setSelectedSurvey(survey);
    setShowDetailModal(true);
  }

  function handleDeleteSurvey(surveyId: string, surveyName: string) {
    dialog.confirm(
      `정말로 이 설문을 삭제하시겠습니까?\n\n설문 이름: ${surveyName}\n\n⚠️ 경고: 이 작업은 되돌릴 수 없으며, 모든 응답 데이터와 분석 결과가 영구적으로 삭제됩니다.`,
      () => {
        fetch(`/api/admin/surveys/${surveyId}`, {
          method: 'DELETE',
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              throw new Error(errorData.error || 'Failed to delete survey');
            }
            dialog.success('설문이 성공적으로 삭제되었습니다.', 'Success');
            // 상태 업데이트로 즉시 반영
            setSurveys((prevSurveys) => prevSurveys.filter((s) => s.id !== surveyId));
          })
          .catch((error: any) => {
            console.error('Failed to delete survey:', error);
            dialog.error(error.message || '설문 삭제에 실패했습니다. 다시 시도해주세요.', 'Error');
          });
      },
      '⚠️ 설문 삭제 확인'
    );
  }

  function handleUpdateStatus(surveyId: string, newStatus: string, currentStatus: string) {
    const statusLabels: Record<string, string> = {
      draft: '초안',
      active: '활성',
      archived: '보관됨',
      closed: '종료됨',
    };

    const newStatusLabel = statusLabels[newStatus] || newStatus;
    const currentStatusLabel = statusLabels[currentStatus] || currentStatus;

    dialog.confirm(
      `설문 상태를 "${currentStatusLabel}"에서 "${newStatusLabel}"로 변경하시겠습니까?\n\n이 작업은 되돌릴 수 없습니다.`,
      () => {
        fetch(`/api/admin/surveys/${surveyId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              throw new Error(errorData.error || 'Failed to update survey status');
            }
            dialog.success('설문 상태가 성공적으로 변경되었습니다.', 'Success');
            // 상태 업데이트로 즉시 반영
            setSurveys((prevSurveys) =>
              prevSurveys.map((s) => (s.id === surveyId ? { ...s, status: newStatus } : s))
            );
          })
          .catch((error: any) => {
            console.error('Failed to update survey status:', error);
            dialog.error(error.message || '설문 상태 변경에 실패했습니다. 다시 시도해주세요.', 'Error');
          });
      },
      '설문 상태 변경 확인'
    );
  }

  function getStatusBadge(status: string) {
    const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
      draft: { label: 'Draft', color: 'text-slate-600', bgColor: 'bg-slate-100' },
      active: { label: 'Active', color: 'text-green-700', bgColor: 'bg-green-100' },
      archived: { label: 'Archived', color: 'text-orange-700', bgColor: 'bg-orange-100' },
      closed: { label: 'Closed', color: 'text-red-700', bgColor: 'bg-red-100' },
    };

    const config = statusConfig[status] || statusConfig.draft;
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
          <p className="text-slate-500 mt-4">Loading surveys...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="Survey Management"
        description="Manage all surveys across all brands"
      />

      {/* 필터 및 검색 */}
      <Card className="mb-6">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {/* 검색 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search surveys..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 상태 필터 */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="closed">Closed</option>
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

            {/* 도메인 필터 */}
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Domains</option>
              {getAvailableDomains().map((domain) => (
                <option key={domain.value} value={domain.value}>
                  {domain.label}
                </option>
              ))}
            </select>

            {/* 새로고침 버튼 */}
            <button
              onClick={loadSurveys}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold"
            >
              Refresh
            </button>
          </div>
        </div>
      </Card>

      {/* 설문 목록 테이블 */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('name')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Survey Name
                    {sortBy === 'name' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Brand
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Questions
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('response_count')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Responses
                    {sortBy === 'response_count' && (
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
              {filteredSurveys.length > 0 ? (
                filteredSurveys.map((survey) => (
                  <tr key={survey.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-400" />
                        <span className="font-medium text-slate-900">{survey.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{survey.brand?.name || 'Unknown'}</p>
                        <p className="text-xs text-slate-500">{survey.brand?.user?.email || ''}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {getStatusBadge(survey.status)}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {survey.questionCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {survey.responseCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {new Date(survey.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleViewDetails(survey)}
                          className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {survey.status === 'draft' && (
                          <button
                            onClick={() => handleUpdateStatus(survey.id, 'active', survey.status)}
                            className="p-2 text-slate-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                            title="Activate"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                        )}
                        {survey.status === 'active' && (
                          <button
                            onClick={() => handleUpdateStatus(survey.id, 'archived', survey.status)}
                            className="p-2 text-slate-600 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                            title="Archive"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteSurvey(survey.id, survey.name)}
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
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No surveys found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 설문 상세 모달 */}
      {showDetailModal && selectedSurvey && (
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
                <h3 className="text-lg font-semibold text-slate-900">Survey Details</h3>
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-sm font-semibold text-slate-700">Survey Name</label>
                  <p className="mt-1 text-slate-900">{selectedSurvey.name}</p>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Brand</label>
                  <p className="mt-1 text-slate-900">{selectedSurvey.brand?.name || 'Unknown'}</p>
                  <p className="text-sm text-slate-500">{selectedSurvey.brand?.user?.email || ''}</p>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Status</label>
                  <div className="mt-1">{getStatusBadge(selectedSurvey.status)}</div>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Purposes</label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {selectedSurvey.purposes.map((purpose, idx) => (
                      <span key={idx} className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                        {purpose}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Questions</label>
                    <p className="mt-1 text-slate-900">{selectedSurvey.questionCount}</p>
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Responses</label>
                    <p className="mt-1 text-slate-900">{selectedSurvey.responseCount}</p>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Created</label>
                  <p className="mt-1 text-slate-900">{new Date(selectedSurvey.created_at).toLocaleString()}</p>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">Last Updated</label>
                  <p className="mt-1 text-slate-900">{new Date(selectedSurvey.updated_at).toLocaleString()}</p>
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

