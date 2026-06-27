'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Package, FileText, MessageSquare, BarChart3, LogOut, Settings, Ticket, FileBarChart } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface SidebarProps {
  brandName?: string;
}

const menuItems = [
  { path: '/studio', label: 'Overview', icon: LayoutDashboard },
  { path: '/studio/products', label: 'Products', icon: Package },
  { path: '/studio/surveys', label: 'Surveys', icon: FileText },
  { path: '/studio/responses', label: 'Responses', icon: MessageSquare },
  { path: '/studio/insights', label: 'Insights', icon: BarChart3 },
  { path: '/studio/reports', label: 'Reports', icon: FileBarChart },
  { path: '/studio/coupons', label: 'Coupons', icon: Ticket },
  { path: '/studio/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ brandName }: SidebarProps) {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const router = useRouter();

  // 프로필에서 브랜드 이름 가져오기 (props가 없으면)
  const displayBrandName = brandName || profile?.brand_name || 'Studio';

  // 사용자 표시 이름 가져오기
  const getDisplayName = () => {
    if (profile?.name) return profile.name;
    if (profile?.brand_name) return profile.brand_name;
    if (user?.email) return user.email.split('@')[0];
    return 'User';
  };

  // 사용자 이메일 가져오기
  // 이메일 표시는 UX상 제거 (요청사항)

  // 프로필 이미지 또는 이니셜
  const getProfileImage = () => {
    if (profile?.profile_image_url) {
      return profile.profile_image_url;
    }
    if (profile?.brand_image_url) {
      return profile.brand_image_url;
    }
    return null;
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
      {/* 상단: Brand + Account (두 블록) */}
      <div className="px-3 py-4 border-b border-gray-200">
        <div className="flex flex-col gap-3">
          {/* 브랜드 헤더: 좁은 너비 대응(세로 스택) */}
          <div className="flex flex-col items-center gap-2 text-center">
            <Link href="/" className="group flex-shrink-0">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shadow-sm overflow-hidden transition-all duration-300 group-hover:scale-105 group-hover:shadow-md cursor-pointer"
                style={{ backgroundColor: '#2D19E0' }}
              >
                <img
                  src="/icon.png"
                  alt="Beautyin.site"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            </Link>

            <div className="w-full">
              <p className="text-xs font-bold text-slate-900 leading-tight break-words">
                Beautyin.site
              </p>
              <p className="text-[10px] font-semibold text-transparent bg-clip-text bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] leading-tight">
                Brand Studio
              </p>
            </div>
          </div>

          {/* Account block (same visual language as brand header) */}
          <div className="w-full pt-3 border-t border-gray-200/70">
            {user && profile ? (
              <div className="w-full rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/40 p-2 shadow-sm">
                <div className="flex flex-col items-center text-center gap-2">
                  {/* avatar */}
                  {getProfileImage() ? (
                    <img
                      src={getProfileImage()!}
                      alt={getDisplayName()}
                      className="w-9 h-9 rounded-full object-cover border border-gray-200"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-xs font-semibold shadow-sm">
                      {getInitials()}
                    </div>
                  )}

                  {/* name + email (wrap instead of truncation) */}
                  <div className="w-full">
                    <p className="text-xs font-semibold text-slate-900 leading-tight break-words">
                      {getDisplayName()}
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
                    <p className="text-[10px] text-slate-400 leading-tight break-words">Account</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 메뉴 */}
      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          // Overview는 정확히 일치할 때만 active, 나머지는 path로 시작하면 active
          const isActive = item.path === '/studio' 
            ? pathname === item.path
            : pathname === item.path || pathname?.startsWith(item.path + '/');
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`group relative flex flex-col items-center gap-1 px-2 py-3 rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-600 hover:bg-gray-50 hover:text-slate-900'
              }`}
            >
              {/* Active indicator */}
              {isActive && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-600 rounded-r-full"></div>
              )}
              <Icon className={`w-5 h-5 transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-105'}`} />
              <span className={`text-xs font-medium text-center leading-tight ${isActive ? 'font-semibold' : ''}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
