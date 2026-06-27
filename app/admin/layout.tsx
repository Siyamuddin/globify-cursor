'use client';

import { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AdminSidebar from './components/AdminSidebar';
import { useAuth } from '@/hooks/useAuth';

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { profile, loading, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // 로딩 중이면 기다림
    if (loading) return;

    // 사용자가 없으면 홈으로
    if (!user) {
      router.push('/');
      return;
    }

    // 프로필이 없으면 조금 더 기다림 (프로필 로딩 중일 수 있음)
    if (!profile) {
      // 3초 더 기다려봄
      const timer = setTimeout(() => {
        if (!profile) {
          router.push('/studio');
        }
      }, 3000);
      return () => clearTimeout(timer);
    }

    // 권한 체크: admin 또는 super_admin만 접근 가능
    if (profile.role !== 'admin' && profile.role !== 'super_admin') {
      router.push('/studio');
    }
  }, [profile, loading, user, router]);

  // 로딩 중이면 로딩 표시
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Loading...</p>
        </div>
      </div>
    );
  }

  // 사용자가 없으면 홈으로 (이미 useEffect에서 리디렉션하지만 안전장치)
  if (!user) {
    return null;
  }

  // 프로필이 없거나 권한이 없으면 로딩 표시
  if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 mt-4">Checking permissions...</p>
          {profile && (
            <p className="text-xs text-slate-400 mt-2">
              Current role: {profile.role}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <AdminSidebar />
      <main className="flex-1 ml-32 transition-all duration-300">
        {children}
      </main>
    </div>
  );
}

