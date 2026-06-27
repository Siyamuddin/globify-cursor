'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useState, useEffect, useRef } from 'react';

// 네비게이션 바 컴포넌트
export default function Navbar() {
  const { user, profile, signOut, isBrand, isApprovedBrand, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isBrandPage = pathname?.startsWith('/studio');
  const isAdminPage = pathname?.startsWith('/admin');
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const isAuthPage = pathname === '/login' || pathname === '/signup' || pathname === '/forgot-password' || pathname === '/reset-password';
  const [scrollY, setScrollY] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // 스크롤 이벤트 핸들러
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      setScrollY(currentScrollY);
      setIsScrolled(currentScrollY > 50);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // 브랜드명 또는 이메일에서 @ 앞부분만 추출
  const getDisplayName = () => {
    if (isBrand && profile?.brand_name) {
      return profile.brand_name;
    }
    if (!user?.email) return 'user';
    return user.email.split('@')[0];
  };

  const displayName = getDisplayName();

  // 스크롤 위치에 따른 배경색 계산
  // 히어로 섹션(대략 0-600px)에서는 흰색 배경
  // 그라데이션 섹션(600px 이후)에서는 투명도 높은 배경
  // 인증 페이지에서는 투명 배경
  const getNavbarStyle = () => {
    if (isAuthPage) {
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
      };
    }
    
    if (scrollY < 300) {
      // 히어로 섹션: 흰색 배경
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.9)',
        borderColor: 'rgba(229, 231, 235, 0.7)',
      };
    } else if (scrollY < 600) {
      // 전환 구간: 점진적으로 투명도 증가
      const progress = (scrollY - 300) / 300;
      return {
        backgroundColor: `rgba(255, 255, 255, ${0.9 - progress * 0.5})`,
        borderColor: `rgba(255, 255, 255, ${0.3 + progress * 0.2})`,
      };
    } else {
      // 그라데이션 섹션: 투명도 높은 배경
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderColor: 'rgba(255, 255, 255, 0.2)',
      };
    }
  };

  const navbarStyle = getNavbarStyle();

  const isMainPage = pathname === '/';
  const [showLogo, setShowLogo] = useState(!isAuthPage);
  const [showUserContent, setShowUserContent] = useState(false);
  const prevPathnameRef = useRef<string | null>(null);

  // pathname 변경 감지 및 로고 표시
  useEffect(() => {
    if (isAuthPage) {
      // 인증 페이지: 로고가 스르륵 나타나도록
      setShowLogo(false);
      setTimeout(() => {
        setShowLogo(true);
      }, 100);
    } else {
      // 메인 페이지: 로고 표시
      setShowLogo(true);
    }
    
    prevPathnameRef.current = pathname;
  }, [pathname, isAuthPage]);

  // 로그인 상태 감지 및 네비게이션바 업데이트
  useEffect(() => {
    if (user && !isAuthPage) {
      // 로그인 완료 후 네비게이션바에 내용 표시
      setShowUserContent(false);
      // 약간의 지연 후 나타나기
      setTimeout(() => {
        setShowUserContent(true);
      }, 300);
    } else if (!user && !isAuthPage) {
      setShowUserContent(false);
    }
  }, [user, isAuthPage]);

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    setTimeout(async () => {
      await signOut();
      setIsLoggingOut(false);
    }, 300);
  };

  return (
    <nav 
      className="sticky z-50 border-b transition-all duration-300"
      style={{
        ...navbarStyle,
        backdropFilter: isAuthPage ? 'blur(10px)' : 'blur(10px)',
        width: 'calc(100% - 2rem)',
        maxWidth: 'calc(80rem + 2rem)',
        marginLeft: 'auto',
        marginRight: 'auto',
        top: '1rem',
        marginTop: '0',
        borderRadius: '24px',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        transition: isAuthPage ? 'background-color 0s, border-color 0s' : 'all 0.3s',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        {/* 데스크톱 버전 */}
        <div className="hidden sm:flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div 
              className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm overflow-hidden transition-all duration-500"
              style={{ 
                backgroundColor: '#2D19E0',
                opacity: showLogo ? 1 : 0,
                transform: showLogo ? 'translateX(0)' : 'translateX(-10px)',
              }}
            >
              <img src="/icon.png" alt="Beautyin.site" className="w-full h-full object-cover" />
            </div>
            <div className="leading-tight">
              <p 
                className="text-base sm:text-lg font-semibold transition-all duration-500" 
                style={{ 
                  color: isAuthPage ? 'white' : (scrollY > 600 ? 'white' : '#111827'),
                  opacity: showLogo ? 1 : 0,
                  transform: showLogo ? 'translateX(0)' : 'translateX(-10px)',
                }}
              >
                Beautyin.site
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {/* 로딩 중일 때는 아무것도 표시하지 않음 */}
            {loading ? (
              <div className="w-20 h-10" />
            ) : user && showUserContent ? (
              <>
                {/* 어드민 계정인 경우 Admin 버튼 표시 */}
                {isAdmin && user && (
                  <button
                    onClick={() => {
                      if (isAdminPage) {
                        router.push('/');
                      } else {
                        router.push('/admin');
                      }
                    }}
                    className="group relative flex items-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white overflow-hidden transition-all duration-500 ease-out hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                    style={{ 
                      background: 'linear-gradient(135deg, #DC2626 0%, #EA580C 100%)',
                      transform: isLoggingOut ? 'translateX(8px)' : (user ? 'translateX(-8px)' : 'translateX(0)'),
                    }}
                  >
                    <span className="relative z-10">{isAdminPage ? 'Home' : 'Admin'}</span>
                    <div className="absolute inset-0 bg-gradient-to-r from-[#EA580C] to-[#DC2626] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                  </button>
                )}
                {/* 브랜드 계정인 경우 Studio 버튼 표시 (어드민이 아닐 때만) */}
                {isBrand && !isAdmin && user && (
                  <button
                    onClick={() => {
                      if (isBrandPage) {
                        router.push('/');
                      } else {
                        router.push('/studio');
                      }
                    }}
                    className="group relative flex items-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white overflow-hidden transition-all duration-500 ease-out hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                    style={{ 
                      background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                      transform: isLoggingOut ? 'translateX(8px)' : (user ? 'translateX(-8px)' : 'translateX(0)'),
                    }}
                  >
                    <span className="relative z-10">{isBrandPage ? 'Home' : 'Studio'}</span>
                    <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                  </button>
                )}
                
                <div 
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 border transition-all duration-500 ease-out"
                  style={{
                    background: scrollY > 600 
                      ? 'linear-gradient(to right, rgba(255,255,255,0.1), rgba(255,255,255,0.05))'
                      : 'linear-gradient(to right, #f9fafb, #f9fafb80)',
                    borderColor: scrollY > 600 ? 'rgba(255,255,255,0.2)' : '#e5e7eb',
                    transform: isLoggingOut ? 'translateX(8px)' : (user ? 'translateX(-8px)' : 'translateX(0)'),
                  }}
                >
                  {/* 브랜드 계정이면 브랜드 이미지 우선, 아니면 프로필 이미지 */}
                  {(isBrand && profile?.brand_image_url) || (!isBrand && profile?.profile_image_url) ? (
                    <img
                      src={isBrand && profile?.brand_image_url ? profile.brand_image_url : profile?.profile_image_url || ''}
                      alt={displayName}
                      className="h-8 w-8 flex-shrink-0 rounded-full object-cover border-2 shadow-sm transition-all duration-300"
                      style={{ borderColor: scrollY > 600 ? 'rgba(255,255,255,0.3)' : '#e5e7eb' }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        // Fallback to initial display
                        const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                        if (fallback) fallback.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <div 
                    className={`h-8 w-8 flex-shrink-0 rounded-full bg-gradient-to-br from-[#2D19E0] to-[#4D39F0] flex items-center justify-center text-white text-xs font-semibold shadow-sm ${((isBrand && profile?.brand_image_url) || (!isBrand && profile?.profile_image_url)) ? 'hidden' : ''}`}
                  >
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="text-xs font-medium truncate max-w-[100px] transition-colors duration-300" style={{ color: scrollY > 600 ? 'white' : '#111827' }}>
                    {displayName}
                  </div>
                  <div 
                    className="h-4 w-px transition-colors duration-300"
                    style={{ backgroundColor: scrollY > 600 ? 'rgba(255,255,255,0.3)' : '#d1d5db' }}
                  />
                  <button
                    onClick={handleSignOut}
                    className="flex items-center text-xs font-medium transition-all bg-transparent border-0 p-0 m-0 cursor-pointer whitespace-nowrap font-inherit px-1 rounded-md"
                    style={{ 
                      color: scrollY > 600 ? 'rgba(255,255,255,0.9)' : '#4b5563',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = scrollY > 600 ? 'white' : '#111827';
                      e.currentTarget.style.backgroundColor = scrollY > 600 ? 'rgba(255,255,255,0.1)' : '#f9fafb';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = scrollY > 600 ? 'rgba(255,255,255,0.9)' : '#4b5563';
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    로그아웃
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* 로딩이 완료되고(!loading) 사용자가 없을 때(!user)만 Get Started 버튼 표시 */}
                {!loading && !user && isMainPage && !isAuthPage && (
                <Link
                  href="/login"
                  className="group relative flex items-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white overflow-hidden transition-all duration-300 hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                  style={{ 
                    background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                  }}
                >
                  <span className="relative z-10">Get Started</span>
                  <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                </Link>
                )}
              </>
            )}
          </div>
        </div>

        {/* 모바일 버전 */}
        <div className="sm:hidden py-3" style={{ color: isAuthPage ? 'white' : (scrollY > 600 ? 'white' : 'inherit') }}>
          <div className="flex justify-center items-center h-10 mb-2">
            <Link href="/" className="flex items-center gap-1.5">
              <div 
                className="w-7 h-7 rounded-lg flex items-center justify-center shadow-sm overflow-hidden transition-all duration-500"
                style={{ 
                  backgroundColor: '#2D19E0',
                  opacity: showLogo ? 1 : 0,
                  transform: showLogo ? 'translateX(0)' : 'translateX(-10px)',
                }}
              >
                <img src="/icon.png" alt="Beautyin.site" className="w-full h-full object-cover" />
              </div>
              <div className="leading-tight">
                <p 
                  className="text-sm font-semibold transition-all duration-500" 
                  style={{ 
                    color: isAuthPage ? 'white' : (scrollY > 600 ? 'white' : '#111827'),
                    opacity: showLogo ? 1 : 0,
                    transform: showLogo ? 'translateX(0)' : 'translateX(-10px)',
                  }}
                >
                  Beautyin.site
                </p>
              </div>
            </Link>
          </div>

          <div className="flex justify-center items-center h-10">
            <div className="flex items-center gap-2">
              {/* 로딩 중일 때는 아무것도 표시하지 않음 */}
              {loading ? (
                <div className="w-16 h-6" />
              ) : user && showUserContent ? (
                <>
                  {/* 어드민 계정인 경우 Admin 버튼 표시 */}
                  {isAdmin && (
                    <Link
                      href={isAdminPage ? '/' : '/admin'}
                      className="group relative flex items-center rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white overflow-hidden transition-all duration-500 ease-out active:scale-95 shadow-md"
                      style={{ 
                        background: 'linear-gradient(135deg, #DC2626 0%, #EA580C 100%)',
                        transform: isLoggingOut ? 'translateX(6px)' : (user ? 'translateX(-6px)' : 'translateX(0)'),
                      }}
                    >
                      <span className="relative z-10">{isAdminPage ? 'Home' : 'Admin'}</span>
                      <div className="absolute inset-0 bg-gradient-to-r from-[#EA580C] to-[#DC2626] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                    </Link>
                  )}
                  {/* 브랜드 계정인 경우 Studio 버튼 표시 (어드민이 아닐 때만) */}
                  {isBrand && !isAdmin && (
                    <Link
                      href={isBrandPage ? '/' : '/studio'}
                      className="group relative flex items-center rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white overflow-hidden transition-all duration-500 ease-out active:scale-95 shadow-md"
                      style={{ 
                        background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                        transform: isLoggingOut ? 'translateX(6px)' : (user ? 'translateX(-6px)' : 'translateX(0)'),
                      }}
                    >
                      <span className="relative z-10">{isBrandPage ? 'Home' : 'Studio'}</span>
                      <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                    </Link>
                  )}
                  
                        <div 
                          className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-gray-50 to-gray-50/50 px-2 py-1 border border-gray-100 transition-all duration-500 ease-out"
                          style={{
                            transform: isLoggingOut ? 'translateX(6px)' : (user ? 'translateX(-6px)' : 'translateX(0)'),
                          }}
                        >
                          {/* 브랜드 계정이면 브랜드 이미지 우선, 아니면 프로필 이미지 */}
                          {(isBrand && profile?.brand_image_url) || (!isBrand && profile?.profile_image_url) ? (
                            <img
                              src={isBrand && profile?.brand_image_url ? profile.brand_image_url : profile?.profile_image_url || ''}
                              alt={displayName}
                              className="h-6 w-6 flex-shrink-0 rounded-full object-cover border border-gray-200 shadow-sm"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                // Fallback to initial display
                                const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                                if (fallback) fallback.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div 
                            className={`h-6 w-6 flex-shrink-0 rounded-full bg-gradient-to-br from-[#2D19E0] to-[#4D39F0] flex items-center justify-center text-white text-[10px] font-semibold shadow-sm ${((isBrand && profile?.brand_image_url) || (!isBrand && profile?.profile_image_url)) ? 'hidden' : ''}`}
                          >
                            {displayName.charAt(0).toUpperCase()}
                          </div>
                          <div className="text-[10px] font-medium text-gray-900 truncate max-w-[60px]">
                            {displayName}
                          </div>
                          <div className="h-3 w-px bg-gray-300" />
                    <button
                            onClick={handleSignOut}
                            className="flex items-center text-[10px] font-medium text-gray-600 hover:text-gray-900 transition-colors bg-transparent border-0 p-0 m-0 cursor-pointer whitespace-nowrap font-inherit px-1 rounded-md hover:bg-gray-50"
                    >
                      로그아웃
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* 로딩이 완료되고(!loading) 사용자가 없을 때(!user)만 Get Started 버튼 표시 */}
                  {!loading && !user && isMainPage && !isAuthPage && (
                  <Link
                    href="/login"
                    className="group relative flex items-center rounded-lg px-4 py-1.5 text-xs font-semibold text-white overflow-hidden transition-all duration-300 active:scale-95 shadow-md"
                    style={{ 
                      background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                    }}
                  >
                    <span className="relative z-10">Get Started</span>
                    <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                  </Link>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
