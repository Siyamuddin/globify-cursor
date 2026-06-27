'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import Toast from '@/components/Toast';
import { useToast } from '@/hooks/useToast';
import { TERMS_OF_SERVICE_EN, PRIVACY_POLICY_EN } from '@/lib/terms';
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

export default function SignUpPage() {
  const router = useRouter();
  const { signUp } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'user' | 'brand'>('brand');
  const [brandName, setBrandName] = useState('');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [agreeToPrivacy, setAgreeToPrivacy] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [errorPopup, setErrorPopup] = useState({ isOpen: false, message: '' });
  const [showBottomFade, setShowBottomFade] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  
  // 스크롤 위치 감지하여 하단 페이드 효과 표시
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = form;
      const isScrollable = scrollHeight > clientHeight;
      const isNearBottom = scrollTop + clientHeight >= scrollHeight - 20; // 하단 20px 근처
      
      // 스크롤 가능하고 하단에 도달하지 않았을 때만 페이드 표시
      setShowBottomFade(isScrollable && !isNearBottom);
    };

    form.addEventListener('scroll', handleScroll);
    // 초기 체크
    handleScroll();

    return () => form.removeEventListener('scroll', handleScroll);
  }, [role, brandName, brandWebsite]); // role이나 브랜드 필드 변경 시 재체크
  
  // 필드 참조
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const brandNameRef = useRef<HTMLInputElement>(null);
  const brandWebsiteRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // 기본 필드 검증 및 포커스 이동
    if (!name) {
      setErrorPopup({ isOpen: true, message: 'Please enter your name' });
      nameRef.current?.focus();
      setIsLoading(false);
      return;
    }

    if (!email) {
      setErrorPopup({ isOpen: true, message: 'Please enter your email' });
      emailRef.current?.focus();
      setIsLoading(false);
      return;
    }

    if (!password) {
      setErrorPopup({ isOpen: true, message: 'Please enter your password' });
      passwordRef.current?.focus();
      setIsLoading(false);
      return;
    }

    if (password.length < 6) {
      setErrorPopup({ isOpen: true, message: 'Password must be at least 6 characters' });
      passwordRef.current?.focus();
      setIsLoading(false);
      return;
    }

    if (!confirmPassword) {
      setErrorPopup({ isOpen: true, message: 'Please confirm your password' });
      confirmPasswordRef.current?.focus();
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setErrorPopup({ isOpen: true, message: 'Passwords do not match' });
      confirmPasswordRef.current?.focus();
      setIsLoading(false);
      return;
    }

    // 브랜드인 경우 브랜드명과 웹사이트 필수
    if (role === 'brand') {
      if (!brandName) {
        setErrorPopup({ isOpen: true, message: 'Please enter brand name' });
        brandNameRef.current?.focus();
        setIsLoading(false);
        return;
      }
      if (!brandWebsite) {
        setErrorPopup({ isOpen: true, message: 'Please enter brand website' });
        brandWebsiteRef.current?.focus();
        setIsLoading(false);
        return;
      }
    }

    // 약관 동의 확인
    if (!agreeToTerms) {
      setErrorPopup({ isOpen: true, message: 'Please agree to the Terms of Service' });
      setIsLoading(false);
      return;
    }

    if (!agreeToPrivacy) {
      setErrorPopup({ isOpen: true, message: 'Please agree to the Privacy Policy' });
      setIsLoading(false);
      return;
    }

    try {
      const { error } = await signUp(
        email, 
        password, 
        name, 
        role, 
        role === 'brand' ? { name: brandName, website: brandWebsite } : undefined
      );

      if (!error) {
        if (role === 'brand') {
          toast.showSuccess('Brand registration request submitted. You can log in after admin approval.');
        } else {
          toast.showSuccess('Sign up completed. Please check your email.');
        }
        // 회원가입 후 로그인 페이지로 이동 (자동 로그인 방지)
        setTimeout(() => {
          router.push('/login');
        }, 1000);
      } else {
        const errorMessage = error.message || 'Sign up failed';
        
        // 중복 이메일인 경우 이메일 필드에 포커스
        if (errorMessage.includes('이미 등록된 이메일') || errorMessage.includes('already registered')) {
          setErrorPopup({ isOpen: true, message: errorMessage });
          emailRef.current?.focus();
        } else {
          // 기타 에러는 토스트와 팝업 모두 표시
          toast.showError(errorMessage);
          setErrorPopup({ isOpen: true, message: errorMessage });
        }
      }
    } catch (err: any) {
      // 예상치 못한 에러 처리
      const errorMessage = err?.message || 'An error occurred during sign up';
      toast.showError(errorMessage);
      setErrorPopup({ isOpen: true, message: errorMessage });
    } finally {
      // 항상 로딩 상태 해제
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] flex items-center justify-center px-4 py-6 overflow-y-auto">
      <div className="w-full max-w-md my-auto">
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-6 md:p-8 animate-fadeIn border border-white/20 relative overflow-hidden max-h-[70vh] flex flex-col mx-auto" style={{ scrollbarGutter: 'stable' }}>
          {/* 브랜드 아이덴티티 배경 장식 */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-[#2D19E0]/10 to-[#4D39F0]/5 rounded-full blur-3xl -mr-32 -mt-32"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-[#6B5BFF]/10 to-[#4D39F0]/5 rounded-full blur-3xl -ml-24 -mb-24"></div>

          <form 
            ref={formRef}
            onSubmit={handleSubmit} 
            noValidate 
            className="space-y-4 relative flex-1 overflow-y-auto scrollbar-hide"
            style={{ 
              paddingLeft: '0',
              paddingRight: '0',
              scrollbarWidth: 'none', // Firefox
              msOverflowStyle: 'none', // IE/Edge
            }}
          >
            <div className="space-y-2">
              <label htmlFor="name" className="block text-sm font-semibold text-gray-700">
                Name
              </label>
              <div className="relative group">
              <input
                ref={nameRef}
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                placeholder="Central Park"
                disabled={isLoading}
              />
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
              </div>
            </div>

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
              <label htmlFor="role" className="block text-sm font-semibold text-gray-700">
                Account Type
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    toast.showError('User registration is currently under development. Please use Brand registration for now.');
                  }}
                  disabled={isLoading}
                  className="px-4 py-3.5 rounded-xl border-2 border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-60"
                  title="User registration is currently unavailable"
                >
                  User
                </button>
                <button
                  type="button"
                  onClick={() => setRole('brand')}
                disabled={isLoading}
                  className={`px-4 py-3.5 rounded-xl border-2 transition-all duration-300 font-medium ${
                    role === 'brand'
                      ? 'border-[#2D19E0] bg-[#2D19E0]/10 text-[#2D19E0]'
                      : 'border-gray-200 bg-white/50 text-gray-700 hover:border-gray-300'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  Brand
                </button>
              </div>
              {role === 'brand' && (
                <>
                  <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="text-xs text-blue-700">
                        Brand accounts require admin approval. Please wait for approval after submitting your registration.
                      </p>
                    </div>
                  </div>
                  
                  <div className="space-y-2 mt-4">
                    <label htmlFor="brandName" className="block text-sm font-semibold text-gray-700">
                      Brand Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative group">
                      <input
                        ref={brandNameRef}
                        id="brandName"
                        type="text"
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                        placeholder="e.g., Beauty Brand"
                        disabled={isLoading}
                      />
                      <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="brandWebsite" className="block text-sm font-semibold text-gray-700">
                      Brand Website <span className="text-red-500">*</span>
                    </label>
                    <div className="relative group">
                      <input
                        ref={brandWebsiteRef}
                        id="brandWebsite"
                        type="url"
                        value={brandWebsite}
                        onChange={(e) => setBrandWebsite(e.target.value)}
                        className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                        placeholder="https://example.com"
                        disabled={isLoading}
                      />
                      <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700">
                비밀번호
              </label>
              <div className="relative group">
              <input
                ref={passwordRef}
                id="password"
                  type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 pr-12 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                placeholder="At least 6 characters"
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
              <p className="text-xs text-gray-500">Please enter at least 6 characters</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="confirmPassword" className="block text-sm font-semibold text-gray-700">
                Confirm Password
              </label>
              <div className="relative group">
              <input
                ref={confirmPasswordRef}
                id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 pr-12 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                placeholder="Re-enter your password"
                disabled={isLoading}
              />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors duration-200 p-1"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? (
                    <EyeOffIcon className="w-5 h-5" />
                  ) : (
                    <EyeIcon className="w-5 h-5" />
                  )}
                </button>
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
              </div>
              {confirmPassword && password !== confirmPassword && (
                <p className="text-xs text-red-500">Passwords do not match</p>
              )}
              {confirmPassword && password === confirmPassword && (
                <p className="text-xs text-green-500">Passwords match</p>
              )}
            </div>

            {/* 약관 동의 */}
            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-2">
                <input
                  id="agreeToTerms"
                  type="checkbox"
                  checked={agreeToTerms}
                  onChange={(e) => {
                    e.preventDefault();
                    if (agreeToTerms) {
                      // 이미 체크된 상태면 체크 해제
                      setAgreeToTerms(false);
                    } else {
                      // 체크되지 않은 상태면 모달 열기
                      setShowTermsModal(true);
                    }
                  }}
                  className="mt-1 w-4 h-4 text-[#2D19E0] border-gray-300 rounded focus:ring-[#2D19E0] focus:ring-2 cursor-pointer"
                />
                <label 
                  htmlFor="agreeToTerms" 
                  className="text-sm text-gray-700 flex-1 cursor-pointer"
                  onClick={(e) => {
                    e.preventDefault();
                    if (agreeToTerms) {
                      // 이미 체크된 상태면 체크 해제
                      setAgreeToTerms(false);
                    } else {
                      // 체크되지 않은 상태면 모달 열기
                      setShowTermsModal(true);
                    }
                  }}
                >
                  I agree to the Terms of Service
                </label>
              </div>
              <div className="flex items-start gap-2">
                <input
                  id="agreeToPrivacy"
                  type="checkbox"
                  checked={agreeToPrivacy}
                  onChange={(e) => {
                    e.preventDefault();
                    if (agreeToPrivacy) {
                      // 이미 체크된 상태면 체크 해제
                      setAgreeToPrivacy(false);
                    } else {
                      // 체크되지 않은 상태면 모달 열기
                      setShowPrivacyModal(true);
                    }
                  }}
                  className="mt-1 w-4 h-4 text-[#2D19E0] border-gray-300 rounded focus:ring-[#2D19E0] focus:ring-2 cursor-pointer"
                />
                <label 
                  htmlFor="agreeToPrivacy" 
                  className="text-sm text-gray-700 flex-1 cursor-pointer"
                  onClick={(e) => {
                    e.preventDefault();
                    if (agreeToPrivacy) {
                      // 이미 체크된 상태면 체크 해제
                      setAgreeToPrivacy(false);
                    } else {
                      // 체크되지 않은 상태면 모달 열기
                      setShowPrivacyModal(true);
                    }
                  }}
                >
                  I agree to the Privacy Policy
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white py-3.5 rounded-xl font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? 'Signing up...' : 'Sign Up'}
            </button>
            
            {/* 하단 스크롤 인디케이터 - 아래에 더 내용이 있음을 표시 */}
            {showBottomFade && (
              <div className="sticky bottom-0 left-0 right-0 flex justify-center items-center py-3 pointer-events-none">
                <div className="flex flex-col items-center gap-2">
                  <div className="animate-bounce" style={{ animationDuration: '1.5s' }}>
                    <svg 
                      className="w-6 h-6 text-yellow-400 drop-shadow-lg" 
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path 
                        strokeLinecap="round" 
                        strokeLinejoin="round" 
                        strokeWidth={3} 
                        d="M19 14l-7 7m0 0l-7-7m7 7V3" 
                      />
                    </svg>
                  </div>
                  <p className="text-xs text-yellow-500 font-semibold drop-shadow-sm">Scroll down</p>
                </div>
              </div>
            )}
          </form>

          <div className="mt-4 pt-4 border-t border-gray-200 text-center">
            <p className="text-sm text-gray-600">
              Already have an account?{' '}
              <Link href="/login" className="text-[#2D19E0] hover:text-[#4D39F0] font-semibold transition-colors duration-200 hover:underline">
                Log In
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* 약관 모달 */}
      {showTermsModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-6" onClick={() => setShowTermsModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg sm:max-w-2xl lg:max-w-3xl max-h-[70vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">Terms of Service</h2>
                <button
                  onClick={() => setShowTermsModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <pre className="whitespace-pre-wrap text-xs sm:text-sm text-gray-700 font-sans leading-relaxed">
                {TERMS_OF_SERVICE_EN}
              </pre>
            </div>
            <div className="p-4 sm:p-6 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => {
                  setAgreeToTerms(true);
                  setShowTermsModal(false);
                }}
                className="px-5 sm:px-6 py-2 sm:py-2.5 text-sm sm:text-base bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white rounded-lg font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300"
              >
                Agree
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 개인정보 처리방침 모달 */}
      {showPrivacyModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-6" onClick={() => setShowPrivacyModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg sm:max-w-2xl lg:max-w-3xl max-h-[70vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">Privacy Policy</h2>
                <button
                  onClick={() => setShowPrivacyModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <pre className="whitespace-pre-wrap text-xs sm:text-sm text-gray-700 font-sans leading-relaxed">
                {PRIVACY_POLICY_EN}
              </pre>
            </div>
            <div className="p-4 sm:p-6 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => {
                  setAgreeToPrivacy(true);
                  setShowPrivacyModal(false);
                }}
                className="px-5 sm:px-6 py-2 sm:py-2.5 text-sm sm:text-base bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white rounded-lg font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300"
              >
                Agree
              </button>
            </div>
          </div>
        </div>
      )}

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
