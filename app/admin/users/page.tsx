'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, Shield, User, CheckCircle, XCircle, Clock, ChevronDown, ChevronUp } from 'lucide-react';
import Card from '@/app/shared/components/Card';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/app/shared/hooks/useDialog';
import Dialog from '@/app/shared/components/Dialog';

interface UserData {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'brand' | 'admin' | 'super_admin';
  brand_approval_status: 'pending' | 'approved' | 'rejected' | null;
  brand_name: string | null;
  created_at: string;
}

export default function UsersManagement() {
  const { profile } = useAuth();
  const searchParams = useSearchParams();
  const dialog = useDialog();
  const [users, setUsers] = useState<UserData[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'all');
  const [sortBy, setSortBy] = useState<'name' | 'email' | 'created_at' | 'role'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    filterUsers();
  }, [users, searchQuery, roleFilter, statusFilter, sortBy, sortOrder]);

  async function loadUsers() {
    try {
      setIsLoading(true);
      const response = await fetch('/api/admin/users');
      if (!response.ok) {
        throw new Error('Failed to load users');
      }
      const data = await response.json();
      setUsers(data.users);
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setIsLoading(false);
    }
  }

  function filterUsers() {
    let filtered = [...users];

    // 검색 필터
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (user) =>
          user.email?.toLowerCase().includes(query) ||
          user.name?.toLowerCase().includes(query) ||
          user.brand_name?.toLowerCase().includes(query)
      );
    }

    // 역할 필터
    if (roleFilter !== 'all') {
      filtered = filtered.filter((user) => user.role === roleFilter);
    }

    // 승인 상태 필터
    if (statusFilter !== 'all') {
      filtered = filtered.filter((user) => user.brand_approval_status === statusFilter);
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
        case 'email':
          aValue = a.email || '';
          bValue = b.email || '';
          break;
        case 'role':
          aValue = a.role;
          bValue = b.role;
          break;
        case 'created_at':
          aValue = new Date(a.created_at).getTime();
          bValue = new Date(b.created_at).getTime();
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    setFilteredUsers(filtered);
  }

  function handleSort(column: typeof sortBy) {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }

  function updateUserRole(userId: string, currentRole: string, newRole: string, userName: string) {
    if (profile?.role !== 'super_admin') {
      dialog.error('역할 변경은 Super Admin만 가능합니다.', '권한 없음');
      return;
    }

    if (userId === profile?.id) {
      dialog.error('자신의 역할은 변경할 수 없습니다.', '오류');
      return;
    }

    dialog.confirm(
      `정말로 이 사용자의 역할을 변경하시겠습니까?\n\n사용자: ${userName}\n현재 역할: ${currentRole}\n변경할 역할: ${newRole}\n\n⚠️ 경고: 이 작업은 되돌릴 수 없습니다.`,
      () => {
        setIsUpdating(userId);
        fetch(`/api/admin/users/${userId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: newRole }),
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(errorData.error || 'Failed to update user role');
            }
            dialog.success('사용자 역할이 성공적으로 변경되었습니다.', 'Success');
            // 상태 업데이트로 즉시 반영
            setUsers((prevUsers) =>
              prevUsers.map((u) => (u.id === userId ? { ...u, role: newRole as any } : u))
            );
          })
          .catch((error: any) => {
            console.error('Failed to update user role:', error);
            dialog.error(error.message || '사용자 역할 변경에 실패했습니다.', 'Error');
          })
          .finally(() => {
            setIsUpdating(null);
          });
      },
      '역할 변경 확인'
    );
  }

  function updateBrandStatus(userId: string, currentStatus: string | null, newStatus: string, brandName: string) {
    const statusLabels: Record<string, string> = {
      approved: '승인',
      pending: '대기',
      rejected: '거부',
    };

    const newStatusLabel = statusLabels[newStatus] || newStatus;
    const currentStatusLabel = currentStatus ? statusLabels[currentStatus] || currentStatus : '없음';

    dialog.confirm(
      `정말로 이 브랜드의 승인 상태를 변경하시겠습니까?\n\n브랜드: ${brandName}\n현재 상태: ${currentStatusLabel}\n변경할 상태: ${newStatusLabel}\n\n⚠️ 경고: 이 작업은 되돌릴 수 없습니다.`,
      () => {
        setIsUpdating(userId);
        fetch(`/api/admin/users/${userId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brand_approval_status: newStatus }),
        })
          .then(async (response) => {
            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(errorData.error || 'Failed to update brand status');
            }
            dialog.success(`브랜드 승인 상태가 "${newStatusLabel}"로 변경되었습니다.`, 'Success');
            // 상태 업데이트로 즉시 반영
            setUsers((prevUsers) =>
              prevUsers.map((u) => (u.id === userId ? { ...u, brand_approval_status: newStatus as any } : u))
            );
          })
          .catch((error: any) => {
            console.error('Failed to update brand status:', error);
            dialog.error(error.message || '브랜드 승인 상태 변경에 실패했습니다.', 'Error');
          })
          .finally(() => {
            setIsUpdating(null);
          });
      },
      '브랜드 승인 상태 변경 확인'
    );
  }

  function getRoleBadge(role: string) {
    const badges: Record<string, { bg: string; text: string; label: string }> = {
      super_admin: { bg: 'bg-red-100', text: 'text-red-700', label: 'Super Admin' },
      admin: { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Admin' },
      brand: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Brand' },
      user: { bg: 'bg-gray-100', text: 'text-gray-700', label: 'User' },
    };
    const badge = badges[role] || badges.user;
    return (
      <span className={`px-2 py-1 text-xs font-semibold rounded ${badge.bg} ${badge.text}`}>
        {badge.label}
      </span>
    );
  }

  function getStatusBadge(status: string | null) {
    if (!status) return null;
    
    const badges: Record<string, { icon: any; bg: string; text: string; label: string }> = {
      approved: { icon: CheckCircle, bg: 'bg-green-100', text: 'text-green-700', label: 'Approved' },
      pending: { icon: Clock, bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Pending' },
      rejected: { icon: XCircle, bg: 'bg-red-100', text: 'text-red-700', label: 'Rejected' },
    };
    
    const badge = badges[status];
    if (!badge) return null;
    
    const Icon = badge.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded ${badge.bg} ${badge.text}`}>
        <Icon className="w-3 h-3" />
        {badge.label}
      </span>
    );
  }

  function SortIcon({ column }: { column: typeof sortBy }) {
    if (sortBy !== column) {
      return <ChevronDown className="w-4 h-4 text-slate-400 opacity-30" />;
    }
    return sortOrder === 'asc' ? (
      <ChevronUp className="w-4 h-4 text-slate-600" />
    ) : (
      <ChevronDown className="w-4 h-4 text-slate-600" />
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 max-w-[1400px] mx-auto">
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading users...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-[1400px] mx-auto animate-fade-in">
      <PageHeader
        title="User Management"
        description={`${users.length} total users`}
      />

      {/* Filters */}
      <Card className="mb-6 animate-slide-in">
        <div className="p-6">
          <div className="flex flex-col md:flex-row gap-4">
            {/* 검색 */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, email, or brand..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 역할 필터 */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="admin">Admin</option>
              <option value="brand">Brand</option>
              <option value="user">User</option>
            </select>

            {/* 승인 상태 필터 */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">All Status</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="mt-4 flex items-center gap-4 text-sm text-slate-600">
            <span>Showing {filteredUsers.length} of {users.length} users</span>
          </div>
        </div>
      </Card>

      {/* User Table */}
      <Card className="animate-slide-in overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100" onClick={() => handleSort('name')}>
                  <div className="flex items-center gap-2">
                    Name
                    <SortIcon column="name" />
                  </div>
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100" onClick={() => handleSort('email')}>
                  <div className="flex items-center gap-2">
                    Email
                    <SortIcon column="email" />
                  </div>
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100" onClick={() => handleSort('role')}>
                  <div className="flex items-center gap-2">
                    Role
                    <SortIcon column="role" />
                  </div>
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Brand
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100" onClick={() => handleSort('created_at')}>
                  <div className="flex items-center gap-2">
                    Joined
                    <SortIcon column="created_at" />
                  </div>
                </th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                        {user.name?.substring(0, 2).toUpperCase() || '??'}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{user.name}</div>
                        {user.brand_name && (
                          <div className="text-xs text-slate-500">{user.brand_name}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-slate-900">{user.email}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getRoleBadge(user.role)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {user.brand_name ? (
                      <span className="text-sm text-slate-900">{user.brand_name}</span>
                    ) : (
                      <span className="text-sm text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {user.role === 'brand' ? getStatusBadge(user.brand_approval_status) : (
                      <span className="text-sm text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-slate-500">
                      {new Date(user.created_at).toLocaleDateString()}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end gap-2">
                      {/* 역할 변경 (super_admin만) */}
                      {profile?.role === 'super_admin' && user.id !== profile.id && (
                        <select
                          value={user.role}
                          onChange={(e) => {
                            if (e.target.value !== user.role) {
                              updateUserRole(user.id, user.role, e.target.value, user.name);
                            }
                          }}
                          disabled={isUpdating === user.id}
                          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <option value="user">User</option>
                          <option value="brand">Brand</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      )}

                      {/* 브랜드 승인 (admin 이상) */}
                      {user.role === 'brand' && (
                        <div className="flex gap-2">
                          {user.brand_approval_status === 'pending' && (
                            <>
                              <button
                                onClick={() => updateBrandStatus(user.id, user.brand_approval_status, 'approved', user.brand_name || user.name)}
                                disabled={isUpdating === user.id}
                                className="px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isUpdating === user.id ? '처리 중...' : 'Approve'}
                              </button>
                              <button
                                onClick={() => updateBrandStatus(user.id, user.brand_approval_status, 'rejected', user.brand_name || user.name)}
                                disabled={isUpdating === user.id}
                                className="px-3 py-1.5 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isUpdating === user.id ? '처리 중...' : 'Reject'}
                              </button>
                            </>
                          )}
                          {user.brand_approval_status === 'approved' && (
                            <button
                              onClick={() => updateBrandStatus(user.id, user.brand_approval_status, 'rejected', user.brand_name || user.name)}
                              disabled={isUpdating === user.id}
                              className="px-3 py-1.5 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isUpdating === user.id ? '처리 중...' : 'Reject'}
                            </button>
                          )}
                          {user.brand_approval_status === 'rejected' && (
                            <button
                              onClick={() => updateBrandStatus(user.id, user.brand_approval_status, 'approved', user.brand_name || user.name)}
                              disabled={isUpdating === user.id}
                              className="px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isUpdating === user.id ? '처리 중...' : 'Approve'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredUsers.length === 0 && (
            <div className="p-12 text-center">
              <User className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500">No users found</p>
            </div>
          )}
        </div>
      </Card>

      <Dialog
        isOpen={dialog.isOpen}
        onClose={dialog.closeDialog}
        {...dialog.options}
      />
    </div>
  );
}
