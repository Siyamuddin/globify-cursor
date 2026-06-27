'use client';

import { usePathname } from 'next/navigation';
import Navbar from './Navbar';

/**
 * 메인 루트(/)와 인증 페이지에서만 네비게이션 바를 표시
 */
export default function ConditionalNavbar() {
  const pathname = usePathname();
  
  // 인증 페이지 경로 목록
  const authPages = ['/login', '/signup', '/forgot-password', '/reset-password'];
  
  // 메인 루트(/) 또는 인증 페이지에서만 네비게이션 바 표시
  const showNavbar = pathname === '/' || authPages.includes(pathname || '');
  
  if (!showNavbar) {
    return null;
  }
  
  return <Navbar />;
}

