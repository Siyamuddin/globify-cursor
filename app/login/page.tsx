'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import Toast from '@/components/Toast';
import { useToast } from '@/hooks/useToast';
import ErrorPopup from '@/components/ErrorPopup';

// 비밀번호 보기/숨기기 아이콘 컴포넌트
const EyeIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);

const EyeOffIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
  </svg>
);

export default function LoginPage() {
  const router = useRouter();
  const { signIn, profile, loading: authLoading } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorPopup, setErrorPopup] = useState({ isOpen: false, message: '' });
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // 필수 필드 검증 및 포커스 이동
      if (!email) {
        setErrorPopup({ isOpen: true, message: 'Please enter your email' });
        emailRef.current?.focus();
        return;
      }

      if (!password) {
        setErrorPopup({ isOpen: true, message: 'Please enter your password' });
        passwordRef.current?.focus();
        return;
      }

      const result = await signIn(email, password);

      if (result.error) {
        toast.showError(result.error.message || 'Login failed');
        setErrorPopup({ isOpen: true, message: result.error.message || 'Login failed' });
      } else {
        toast.showSuccess('Logged in successfully');
        // 로딩 상태를 먼저 해제 (페이지 이동 전)
        setIsLoading(false);
        // 로그인 성공 후 메인 페이지로 이동
        requestAnimationFrame(() => {
          setTimeout(() => {
            router.push('/');
            router.refresh();
          }, 100);
        });
        return; // early return으로 finally 블록의 setIsLoading(false) 중복 실행 방지
      }
    } catch (err: any) {
      // 예상치 못한 에러 처리
      const errorMessage = err?.message || 'An error occurred during login';
      toast.showError(errorMessage);
      setErrorPopup({ isOpen: true, message: errorMessage });
    } finally {
      // 항상 로딩 상태 해제
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] flex items-center justify-center px-4 overflow-y-auto">
      <div className="w-full max-w-md my-auto">
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8 md:p-10 animate-fadeIn border border-white/20 relative overflow-hidden">
          {/* 브랜드 아이덴티티 배경 장식 */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-[#2D19E0]/10 to-[#4D39F0]/5 rounded-full blur-3xl -mr-32 -mt-32"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-[#6B5BFF]/10 to-[#4D39F0]/5 rounded-full blur-3xl -ml-24 -mb-24"></div>
          
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700">
                Email
              </label>
              <div className="relative group">
                <input
                  ref={emailRef}
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                  placeholder="your@email.com"
                  disabled={isLoading}
                />
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700">
                Password
              </label>
              <div className="relative group">
                <input
                  ref={passwordRef}
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 pr-12 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                  placeholder="••••••••"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors duration-200 p-1"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOffIcon className="w-5 h-5" />
                  ) : (
                    <EyeIcon className="w-5 h-5" />
                  )}
                </button>
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <Link
                href="/forgot-password"
                className="text-sm text-[#2D19E0] hover:text-[#4D39F0] font-medium transition-colors duration-200 hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white py-3.5 rounded-xl font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? 'Logging in...' : 'Log In'}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200 text-center">
            <p className="text-sm text-gray-600">
              Don't have an account?{' '}
              <Link href="/signup" className="text-[#2D19E0] hover:text-[#4D39F0] font-semibold transition-colors duration-200 hover:underline">
                Sign Up
              </Link>
            </p>
          </div>
        </div>
      </div>
      <Toast
        message={toast.toast.message}
        type={toast.toast.type}
        isOpen={toast.toast.isOpen}
        onClose={toast.hideToast}
      />
      <ErrorPopup
        message={errorPopup.message}
        isOpen={errorPopup.isOpen}
        onClose={() => setErrorPopup({ isOpen: false, message: '' })}
      />
    </div>
  );
}
