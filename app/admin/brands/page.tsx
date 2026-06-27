'use client';

import { useEffect, useState } from 'react';
import { Search, Building2, ChevronDown, ChevronUp, Eye, Trash2, UserCheck, UserX } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/app/shared/hooks/useDialog';
import Dialog from '@/app/shared/components/Dialog';
import Link from 'next/link';

interface BrandData {
  id: string;
  name: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    brand_approval_status: string | null;
  } | null;
  surveyCount: number;
  responseCount: number;
  created_at: string;
  updated_at: string;
}

export default function BrandsManagement() {
  const { profile } = useAuth();
  const dialog = useDialog();
  const [brands, setBrands] = useState<BrandData[]>([]);
  const [filteredBrands, setFilteredBrands] = useState<BrandData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'created_at' | 'survey_count' | 'response_count'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [selectedBrand, setSelectedBrand] = useState<BrandData | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  useEffect(() => {
    loadBrands();
  }, []);

  // 정렬 변경 시 서버에서 다시 로드
  useEffect(() => {
    if (!isLoading) {
      loadBrands();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, sortOrder]);

  useEffect(() => {
    filterBrands();
  }, [brands, searchQuery]);

  async function loadBrands() {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);

      const response = await fetch(`/api/admin/brands?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load brands');
      }
      const data = await response.json();
      setBrands(data.brands || []);
    } catch (error) {
      console.error('Failed to load brands:', error);
      dialog.error('Failed to load brands. Please try again.', 'Error');
    } finally {
      setIsLoading(false);
    }
  }

  function filterBrands() {
    let filtered = [...brands];

    // 검색 필터 (이미 서버에서 처리되지만 클라이언트에서도 추가 필터링 가능)
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (brand) =>
          brand.name?.toLowerCase().includes(query) ||
          brand.user?.email?.toLowerCase().includes(query) ||
          brand.user?.name?.toLowerCase().includes(query)
      );
    }

    // 정렬
    filtered.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortBy) {
        case 'survey_count':
          aValue = a.surveyCount || 0;
          bValue = b.surveyCount || 0;
          break;
        case 'response_count':
          aValue = a.responseCount || 0;
          bValue = b.responseCount || 0;
          break;
        case 'created_at':
          aValue = new Date(a.created_at).getTime();
          bValue = new Date(b.created_at).getTime();
          break;
        case 'name':
        default:
          aValue = a.name || '';
          bValue = b.name || '';
          break;
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    setFilteredBrands(filtered);
  }

  function handleSort(column: 'name' | 'created_at' | 'survey_count' | 'response_count') {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }

  async function handleViewDetails(brand: BrandData) {
    try {
      const detailResponse = await fetch(`/api/admin/brands/${brand.id}`);
      if (!detailResponse.ok) {
        throw new Error('Failed to load brand details');
      }
      const data = await detailResponse.json();
      setSelectedBrand(data.brand);
      setShowDetailModal(true);
    } catch (error) {
      console.error('Failed to load brand details:', error);
      dialog.error('Failed to load brand details. Please try again.', 'Error');
    }
  }

  function handleDeleteBrand(brandId: string, brandName: string) {
    dialog.confirm(
      `정말로 이 브랜드를 삭제하시겠습니까?\n\n브랜드 이름: ${brandName}\n\n⚠️ 심각한 경고: 이 작업은 되돌릴 수 없으며, 다음 데이터가 영구적으로 삭제됩니다:\n• 모든 설문\n• 모든 응답 데이터\n• 모든 분석 결과\n• 브랜드 관련 모든 정보\n\n이 작업은 매우 위험하며 복구할 수 없습니다. 정말로 진행하시겠습니까?`,
      () => {
        fetch(`/api/admin/brands/${brandId}`, {
          method: 'DELETE',
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(errorData.error || 'Failed to delete brand');
            }
            dialog.success('브랜드가 성공적으로 삭제되었습니다.', 'Success');
            // 상태 업데이트로 즉시 반영
            setBrands((prevBrands) => prevBrands.filter((b) => b.id !== brandId));
          })
          .catch((error: any) => {
            console.error('Failed to delete brand:', error);
            dialog.error(error.message || '브랜드 삭제에 실패했습니다. 다시 시도해주세요.', 'Error');
          });
      },
      '⚠️ 브랜드 삭제 확인'
    );
  }

  function getApprovalBadge(status: string | null) {
    if (!status) return null;
    
    const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
      approved: { label: 'Approved', color: 'text-green-700', bgColor: 'bg-green-100' },
      pending: { label: 'Pending', color: 'text-orange-700', bgColor: 'bg-orange-100' },
      rejected: { label: 'Rejected', color: 'text-red-700', bgColor: 'bg-red-100' },
    };

    const config = statusConfig[status] || statusConfig.pending;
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
          <p className="text-slate-500 mt-4">Loading brands...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="Brand Management"
        description="Manage all brands and their activity"
      />

      {/* 필터 및 검색 */}
      <Card className="mb-6">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 검색 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search brands..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 새로고침 버튼 */}
            <button
              onClick={loadBrands}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold"
            >
              Refresh
            </button>
          </div>
        </div>
      </Card>

      {/* 브랜드 목록 테이블 */}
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
                    Brand Name
                    {sortBy === 'name' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  User
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('survey_count')}
                    className="flex items-center gap-1 hover:text-slate-900"
                  >
                    Surveys
                    {sortBy === 'survey_count' && (
                      sortOrder === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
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
              {filteredBrands.length > 0 ? (
                filteredBrands.map((brand) => (
                  <tr key={brand.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span className="font-medium text-slate-900">{brand.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {brand.user ? (
                        <div>
                          <p className="text-sm font-medium text-slate-900">{brand.user.name}</p>
                          <p className="text-xs text-slate-500">{brand.user.email}</p>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400">No user</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {brand.user ? getApprovalBadge(brand.user.brand_approval_status) : null}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {brand.surveyCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {brand.responseCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {new Date(brand.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleViewDetails(brand)}
                          className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {profile?.role === 'super_admin' && (
                          <button
                            onClick={() => handleDeleteBrand(brand.id, brand.name)}
                            className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No brands found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 브랜드 상세 모달 */}
      {showDetailModal && selectedBrand && (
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
                <h3 className="text-lg font-semibold text-slate-900">Brand Details</h3>
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-sm font-semibold text-slate-700">Brand Name</label>
                  <p className="mt-1 text-slate-900">{selectedBrand.name}</p>
                </div>
                {selectedBrand.user && (
                  <>
                    <div>
                      <label className="text-sm font-semibold text-slate-700">User</label>
                      <p className="mt-1 text-slate-900">{selectedBrand.user.name}</p>
                      <p className="text-sm text-slate-500">{selectedBrand.user.email}</p>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-slate-700">Approval Status</label>
                      <div className="mt-1">{getApprovalBadge(selectedBrand.user.brand_approval_status)}</div>
                    </div>
                  </>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Surveys</label>
                    <p className="mt-1 text-slate-900">{selectedBrand.surveyCount}</p>
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Responses</label>
                    <p className="mt-1 text-slate-900">{selectedBrand.responseCount}</p>
                  </div>
                </div>
                {(selectedBrand as any).surveys && (selectedBrand as any).surveys.length > 0 && (
                  <div>
                    <label className="text-sm font-semibold text-slate-700">Survey List</label>
                    <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
                      {(selectedBrand as any).surveys.map((survey: any) => (
                        <div key={survey.id} className="p-2 bg-slate-50 rounded-lg">
                          <p className="text-sm font-medium text-slate-900">{survey.name}</p>
                          <p className="text-xs text-slate-500">{survey.status}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-sm font-semibold text-slate-700">Created</label>
                  <p className="mt-1 text-slate-900">{new Date(selectedBrand.created_at).toLocaleString()}</p>
                </div>
                {selectedBrand.user && (
                  <div>
                    <Link
                      href={`/admin/users?email=${selectedBrand.user.email}`}
                      className="text-sm text-red-600 hover:text-red-700 font-medium"
                    >
                      View User Profile →
                    </Link>
                  </div>
                )}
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

