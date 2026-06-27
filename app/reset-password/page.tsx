'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase/client';
import Toast from '@/components/Toast';
import { useToast } from '@/hooks/useToast';

export const dynamic = 'force-dynamic';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { updatePassword } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isValidToken, setIsValidToken] = useState<boolean | null>(null);

  useEffect(() => {
    // Supabase 인증 상태 변경 감지 (자동 세션 복원)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      
      if (event === 'PASSWORD_RECOVERY' && session) {
        setIsValidToken(true);
        // 해시 제거 (보안상 이유로)
        window.history.replaceState(null, '', window.location.pathname);
      } else if (event === 'SIGNED_IN' && session) {
        // 이미 로그인된 경우도 유효한 세션으로 간주
        setIsValidToken(true);
      }
    });

    // URL 해시 또는 쿼리 파라미터에서 토큰 추출 및 세션 복원
    const handlePasswordReset = async () => {
      if (typeof window === 'undefined') return;

      // 먼저 현재 세션 확인
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (currentSession) {
        setIsValidToken(true);
        return;
      }

      try {
        // 1. 먼저 해시에서 확인 (Supabase 기본 방식)
        let accessToken: string | null = null;
        let refreshToken: string | null = null;
        let type: string | null = null;

        // 해시 파라미터 확인
        if (window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          accessToken = hashParams.get('access_token');
          refreshToken = hashParams.get('refresh_token');
          type = hashParams.get('type');
        }

        // 2. 해시에 없으면 쿼리 파라미터에서 확인 (일부 경우)
        if (!accessToken && window.location.search) {
          const queryParams = new URLSearchParams(window.location.search);
          accessToken = queryParams.get('access_token');
          refreshToken = queryParams.get('refresh_token');
          type = queryParams.get('type');
        }

        console.log('[ResetPassword] URL 정보:', {
          hash: window.location.hash.substring(0, 50) + '...',
          search: window.location.search,
          hasAccessToken: !!accessToken,
          hasRefreshToken: !!refreshToken,
          type,
        });

        // 토큰이 없으면 onAuthStateChange가 처리하도록 대기
        if (!accessToken && !refreshToken) {
          // 3초 대기 후에도 세션이 없으면 에러
          setTimeout(async () => {
            const { data: { session: checkSession } } = await supabase.auth.getSession();
            if (!checkSession) {
              setIsValidToken(false);
              toast.showError('Invalid link. Please request a new password reset link.');
            }
          }, 3000);
          return;
        }

        // recovery 타입인지 확인
        if (type && type !== 'recovery') {
          setIsValidToken(false);
          toast.showError('Invalid link. Only password reset links can be used.');
          return;
        }

        // Supabase 세션 복원
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken!,
          refresh_token: refreshToken || '',
        });

        if (error) {
          setIsValidToken(false);
          
          // 더 구체적인 에러 메시지
          if (error.message.includes('expired') || error.message.includes('invalid')) {
            toast.showError('Link has expired or is invalid. Please request a new password reset link.');
          } else {
            toast.showError(`Failed to restore session: ${error.message}`);
          }
          return;
        }

        if (data.session) {
          setIsValidToken(true);
          // 해시 제거 (보안상 이유로)
          window.history.replaceState(null, '', window.location.pathname);
        } else {
          setIsValidToken(false);
          toast.showError('Unable to restore session.');
        }
      } catch (error: any) {
        setIsValidToken(false);
        toast.showError(`An error occurred while processing the link: ${error.message || 'Unknown error'}`);
      }
    };

    handlePasswordReset();

    return () => {
      subscription.unsubscribe();
    };
  }, [toast, isValidToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 토큰 유효성 확인
    if (isValidToken === false) {
      toast.showError('유효하지 않은 링크입니다. 새로운 비밀번호 재설정 링크를 요청해주세요.');
      return;
    }

    if (isValidToken === null) {
      toast.showError('Checking link. Please wait a moment.');
      return;
    }

    setIsLoading(true);

    if (!password || !confirmPassword) {
      toast.showError('Please fill in all fields');
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      toast.showError('Passwords do not match');
      setIsLoading(false);
      return;
    }

    if (password.length < 6) {
      toast.showError('Password must be at least 6 characters');
      setIsLoading(false);
      return;
    }

    // 현재 세션 확인
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      toast.showError('Session has expired. Please request a new password reset link.');
      setIsLoading(false);
      return;
    }

    const result = await updatePassword(password);

    if (result.error) {
      toast.showError(result.error.message || 'Failed to change password');
    } else {
      setIsSuccess(true);
      toast.showSuccess('Password changed successfully');
      setTimeout(() => {
        router.push('/login');
      }, 2000);
    }

    setIsLoading(false);
  };

  if (isSuccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8 text-center">
            <div className="mb-6">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Password Changed</h1>
              <p className="text-gray-600">Your password has been changed successfully.</p>
            </div>
            <Link
              href="/login"
              className="inline-block bg-[#2D19E0] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#4D39F0] transition"
            >
              Log In
            </Link>
          </div>
        </div>
        <Toast
          message={toast.toast.message}
          type={toast.toast.type}
          isOpen={toast.toast.isOpen}
          onClose={toast.hideToast}
        />
      </div>
    );
  }

  // 토큰 확인 중
  if (isValidToken === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8 text-center">
            <div className="mb-6">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-[#2D19E0] border-r-transparent mb-4"></div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Checking link...</h1>
              <p className="text-gray-600">We're verifying your password reset link.</p>
            </div>
          </div>
        </div>
        <Toast
          message={toast.toast.message}
          type={toast.toast.type}
          isOpen={toast.toast.isOpen}
          onClose={toast.hideToast}
        />
      </div>
    );
  }

  // 토큰이 유효하지 않은 경우
  if (isValidToken === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8 text-center">
            <div className="mb-6">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Invalid Link</h1>
              <p className="text-gray-600 mb-4">
                This link is invalid or has expired.
                <br />
                Please request a new password reset link.
              </p>
            </div>
            <Link
              href="/forgot-password"
              className="inline-block bg-[#2D19E0] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#4D39F0] transition"
            >
              Forgot Password
            </Link>
          </div>
        </div>
        <Toast
          message={toast.toast.message}
          type={toast.toast.type}
          isOpen={toast.toast.isOpen}
          onClose={toast.hideToast}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Reset Password</h1>
            <p className="text-gray-600">Enter your new password</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                New Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2D19E0] focus:border-transparent outline-none transition"
                placeholder="At least 6 characters"
                disabled={isLoading}
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2D19E0] focus:border-transparent outline-none transition"
                placeholder="Re-enter your password"
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#2D19E0] text-white py-3 rounded-lg font-semibold hover:bg-[#4D39F0] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Changing...' : 'Change Password'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link
              href="/login"
              className="text-sm text-[#2D19E0] hover:text-[#4D39F0] transition"
            >
              Back to Log In
            </Link>
          </div>
        </div>
      </div>
      <Toast
        message={toast.toast.message}
        type={toast.toast.type}
        isOpen={toast.toast.isOpen}
        onClose={toast.hideToast}
      />
    </div>
  );
}
