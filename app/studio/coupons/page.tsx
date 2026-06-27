'use client';

import { useState, useEffect } from 'react';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import Select from '@/app/shared/components/Select';
import PageHeader from '@/app/shared/components/PageHeader';
import { Download, Ticket } from 'lucide-react';

interface Coupon {
  id: string;
  coupon_code: string;
  session_id: string;
  campaign_id: string;
  campaign_name: string | null;
  survey_id: string | null;
  survey_name: string | null;
  status: 'active' | 'used' | 'expired' | 'revoked';
  title: string | null;
  issued_at: string;
  used_at: string | null;
  expires_at: string | null;
}

interface Campaign {
  id: string;
  name: string;
}

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 50;

  // Fetch coupon list
  useEffect(() => {
    async function fetchCoupons() {
      try {
        setIsLoading(true);
        setError(null);

        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
        });

        if (selectedCampaign !== 'all') {
          params.append('campaignId', selectedCampaign);
        }
        if (selectedStatus !== 'all') {
          params.append('status', selectedStatus);
        }

        const response = await fetch(`/api/studio/coupons?${params.toString()}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch coupons');
        }

        setCoupons(data.coupons || []);
        setTotal(data.total || 0);
      } catch (err) {
        console.error('Error fetching coupons:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch coupons');
      } finally {
        setIsLoading(false);
      }
    }

    fetchCoupons();
  }, [selectedCampaign, selectedStatus, page]);

  // Fetch campaign list (extracted from coupon data)
  useEffect(() => {
    async function fetchCampaigns() {
      try {
        const response = await fetch('/api/studio/coupons?limit=1000');
        const data = await response.json();

        if (response.ok && data.coupons) {
          // Extract unique campaigns from coupon data
          const uniqueCampaigns = new Map<string, Campaign>();
          data.coupons.forEach((coupon: Coupon) => {
            if (coupon.campaign_id && coupon.campaign_name && !uniqueCampaigns.has(coupon.campaign_id)) {
              uniqueCampaigns.set(coupon.campaign_id, {
                id: coupon.campaign_id,
                name: coupon.campaign_name,
              });
            }
          });
          setCampaigns(Array.from(uniqueCampaigns.values()));
        }
      } catch (err) {
        console.error('Error fetching campaigns:', err);
      }
    }

    fetchCampaigns();
  }, []);

  // CSV 다운로드
  const handleExportCSV = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCampaign !== 'all') {
        params.append('campaignId', selectedCampaign);
      }
      if (selectedStatus !== 'all') {
        params.append('status', selectedStatus);
      }

      const response = await fetch(`/api/studio/coupons/export?${params.toString()}`);
      
      if (!response.ok) {
        throw new Error('Failed to export coupons');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `coupons_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Error exporting coupons:', err);
      alert('Failed to export coupons. Please try again.');
    }
  };

  // 상태 배지 색상
  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'used':
        return 'bg-blue-100 text-blue-800';
      case 'expired':
        return 'bg-gray-100 text-gray-800';
      case 'revoked':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-slate-100 text-slate-800';
    }
  };

  // 날짜 포맷팅
  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="p-8">
          <PageHeader
            title="Coupons"
            description="Manage and export coupon codes issued to survey completers"
          />

          {/* 필터 및 액션 */}
          <Card className="mb-6">
            <div className="p-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div className="flex flex-col sm:flex-row gap-4 flex-1">
                  <div className="flex items-center gap-4">
                    <label className="text-sm font-medium text-slate-700 whitespace-nowrap">Filter by Campaign:</label>
                    <Select
                      options={[
                        { value: 'all', label: 'All Campaigns' },
                        ...campaigns.map((campaign) => ({
                          value: campaign.id,
                          label: campaign.name,
                        })),
                      ]}
                      value={selectedCampaign}
                      onChange={(e) => {
                        setSelectedCampaign(e.target.value);
                        setPage(1);
                      }}
                      className="flex-1 min-w-[200px]"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="text-sm font-medium text-slate-700 whitespace-nowrap">Filter by Status:</label>
                    <Select
                      options={[
                        { value: 'all', label: 'All Status' },
                        { value: 'active', label: 'Active' },
                        { value: 'used', label: 'Used' },
                        { value: 'expired', label: 'Expired' },
                        { value: 'revoked', label: 'Revoked' },
                      ]}
                      value={selectedStatus}
                      onChange={(e) => {
                        setSelectedStatus(e.target.value);
                        setPage(1);
                      }}
                      className="flex-1 min-w-[200px]"
                    />
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <Button
                    onClick={handleExportCSV}
                    className="flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {/* Coupon List */}
          <Card>
            {isLoading ? (
              <div className="text-center py-12">
                <p className="text-slate-500">Loading coupons...</p>
              </div>
            ) : error ? (
              <div className="text-center py-12">
                <p className="text-red-600">{error}</p>
              </div>
            ) : coupons.length === 0 ? (
              <div className="text-center py-12">
                <Ticket className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                <p className="text-slate-500">No coupons found</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">
                          Coupon Code
                        </th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">
                          Title
                        </th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">
                          Expires At
                        </th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {coupons.map((coupon) => (
                        <tr
                          key={coupon.id}
                          className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <code className="text-sm font-mono text-slate-900 bg-slate-100 px-2 py-1 rounded">
                              {coupon.coupon_code}
                            </code>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-sm text-slate-700">
                              {coupon.title || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-sm text-slate-600">
                              {formatDate(coupon.expires_at)}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusBadgeColor(
                                coupon.status
                              )}`}
                            >
                              {coupon.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 페이지네이션 */}
                {total > limit && (
                  <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-200">
                    <p className="text-sm text-slate-600">
                      Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} coupons
                    </p>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        variant="outline"
                      >
                        Previous
                      </Button>
                      <Button
                        onClick={() => setPage((p) => p + 1)}
                        disabled={page * limit >= total}
                        variant="outline"
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
    </div>
  );
}

