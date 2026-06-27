'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Users, LogOut, Shield, FileText, MessageSquare, Building2, Activity, Monitor, BarChart3 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

// UX 흐름에 맞춰 재배치: 개요 → 관리 → 로그
const menuItems = [
  // 1. 개요 섹션
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard, section: 'overview' },
  { path: '/admin/analytics', label: 'Analytics', icon: BarChart3, section: 'overview' },
  { path: '/admin/monitoring', label: 'Monitoring', icon: Monitor, section: 'overview' },
  
  // 2. 관리 섹션
  { path: '/admin/users', label: 'Users', icon: Users, section: 'management' },
  { path: '/admin/brands', label: 'Brands', icon: Building2, section: 'management' },
  { path: '/admin/surveys', label: 'Surveys', icon: FileText, section: 'management' },
  { path: '/admin/responses', label: 'Responses', icon: MessageSquare, section: 'management' },
  
  // 3. 로그 섹션
  { path: '/admin/logs', label: 'Activity Logs', icon: Activity, section: 'logs' },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const router = useRouter();

  const getDisplayName = () => {
    if (profile?.name) return profile.name;
    if (user?.email) return user.email.split('@')[0];
    return 'Admin';
  };

  const getRoleBadge = () => {
    if (profile?.role === 'super_admin') return 'Super Admin';
    if (profile?.role === 'admin') return 'Admin';
    return 'User';
  };

  const getInitials = () => {
    const name = getDisplayName();
    if (name.length >= 2) {
      return name.substring(0, 2).toUpperCase();
    }
    return name.substring(0, 1).toUpperCase();
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  return (
    <div className="w-32 bg-white border-r border-gray-200 h-screen fixed left-0 top-0 flex flex-col transition-all duration-300">
      {/* 상단: Brand + Account */}
      <div className="px-3 py-4 border-b border-gray-200">
        <div className="flex flex-col gap-3">
          {/* 브랜드 헤더 */}
          <div className="flex flex-col items-center gap-2 text-center">
            <Link href="/" className="group flex-shrink-0">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shadow-sm overflow-hidden transition-all duration-300 group-hover:scale-105 group-hover:shadow-md cursor-pointer"
                style={{ backgroundColor: '#DC2626' }}
              >
                <Shield className="w-5 h-5 text-white" />
              </div>
            </Link>

            <div className="w-full">
              <p className="text-xs font-bold text-slate-900 leading-tight break-words">
                Beautyin.site
              </p>
              <p className="text-[10px] font-semibold text-transparent bg-clip-text bg-gradient-to-r from-red-600 to-orange-600 leading-tight">
                Admin Panel
              </p>
            </div>
          </div>

          {/* Account block */}
          <div className="w-full pt-3 border-t border-gray-200/70">
            {user && profile ? (
              <div className="w-full rounded-xl border border-red-200 bg-gradient-to-b from-red-50 to-white p-2 shadow-sm">
                <div className="flex flex-col items-center text-center gap-2">
                  {/* avatar */}
                  {profile.profile_image_url ? (
                    <img
                      src={profile.profile_image_url}
                      alt={getDisplayName()}
                      className="w-9 h-9 rounded-full object-cover border border-red-200"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-red-500 to-orange-600 flex items-center justify-center text-white text-xs font-semibold shadow-sm">
                      {getInitials()}
                    </div>
                  )}

                  {/* name */}
                  <div className="w-full">
                    <p className="text-xs font-semibold text-slate-900 leading-tight break-words">
                      {getDisplayName()}
                    </p>
                    <p className="text-[10px] font-medium text-red-600 leading-tight">
                      {getRoleBadge()}
                    </p>
                  </div>

                  {/* logout */}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-colors"
                    title="Logout"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-medium">Logout</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/40 p-2 shadow-sm">
                <div className="flex flex-col items-center text-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center text-gray-400 text-xs font-semibold">
                    ?
                  </div>
                  <div className="w-full">
                    <p className="text-xs font-medium text-slate-500 leading-tight break-words">Loading...</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 메뉴 */}
      <nav className="flex-1 p-2 space-y-2 overflow-y-auto">
        {/* 개요 섹션 */}
        <div className="space-y-1">
          {menuItems.filter(item => item.section === 'overview').map((item) => {
            const isActive = item.path === '/admin' 
              ? pathname === item.path
              : pathname === item.path || pathname?.startsWith(item.path + '/');
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`group relative flex flex-col items-center gap-1 px-2 py-3 rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-red-50 text-red-600'
                    : 'text-slate-600 hover:bg-gray-50 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-600 rounded-r-full"></div>
                )}
                <Icon className={`w-5 h-5 transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-105'}`} />
                <span className={`text-xs font-medium text-center leading-tight ${isActive ? 'font-semibold' : ''}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* 구분선 */}
        <div className="border-t border-gray-200 my-2"></div>

        {/* 관리 섹션 */}
        <div className="space-y-1">
          {menuItems.filter(item => item.section === 'management').map((item) => {
            const isActive = item.path === '/admin' 
              ? pathname === item.path
              : pathname === item.path || pathname?.startsWith(item.path + '/');
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`group relative flex flex-col items-center gap-1 px-2 py-3 rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-red-50 text-red-600'
                    : 'text-slate-600 hover:bg-gray-50 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-600 rounded-r-full"></div>
                )}
                <Icon className={`w-5 h-5 transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-105'}`} />
                <span className={`text-xs font-medium text-center leading-tight ${isActive ? 'font-semibold' : ''}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* 구분선 */}
        <div className="border-t border-gray-200 my-2"></div>

        {/* 로그 섹션 */}
        <div className="space-y-1">
          {menuItems.filter(item => item.section === 'logs').map((item) => {
            const isActive = item.path === '/admin' 
              ? pathname === item.path
              : pathname === item.path || pathname?.startsWith(item.path + '/');
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`group relative flex flex-col items-center gap-1 px-2 py-3 rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-red-50 text-red-600'
                    : 'text-slate-600 hover:bg-gray-50 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-600 rounded-r-full"></div>
                )}
                <Icon className={`w-5 h-5 transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-105'}`} />
                <span className={`text-xs font-medium text-center leading-tight ${isActive ? 'font-semibold' : ''}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

      </nav>
    </div>
  );
}

