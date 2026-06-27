'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import Toast from '@/components/Toast';
import { useToast } from '@/hooks/useToast';

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (!email) {
      toast.showError('Please enter your email');
      setIsLoading(false);
      return;
    }

    const result = await resetPassword(email);

    if (result.error) {
      toast.showError(result.error.message || 'Failed to send email');
    } else {
      setIsSent(true);
      toast.showSuccess('Password reset link has been sent to your email');
    }

    setIsLoading(false);
  };

  if (isSent) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] flex items-center justify-center px-4 overflow-y-auto">
        <div className="w-full max-w-md my-auto">
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8 md:p-10 text-center animate-fadeIn border border-white/20">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-br from-green-100 to-green-200 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Check your email</h1>
              <p className="text-gray-600">
                We've sent a password reset link to {email}.
                <br />
                Please check your email and click the link to reset your password.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-block px-6 py-3 bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white rounded-xl font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98]"
            >
              로그인으로 돌아가기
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
    <div className="fixed inset-0 bg-gradient-to-br from-[#2D19E0] via-[#4D39F0] to-[#6B5BFF] flex items-center justify-center px-4 overflow-y-auto">
      <div className="w-full max-w-md my-auto">
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8 md:p-10 animate-fadeIn border border-white/20">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700">
                Email
              </label>
              <div className="relative group">
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#2D19E0]/50 focus:border-[#2D19E0] outline-none transition-all duration-300 bg-white/50 backdrop-blur-sm placeholder:text-gray-400 text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed group-hover:border-gray-300"
                  placeholder="your@email.com"
                  disabled={isLoading}
                />
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2D19E0]/0 via-[#4D39F0]/0 to-[#6B5BFF]/0 group-hover:from-[#2D19E0]/5 group-hover:via-[#4D39F0]/5 group-hover:to-[#6B5BFF]/5 transition-all duration-300 pointer-events-none"></div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-[#2D19E0] to-[#4D39F0] text-white py-3.5 rounded-xl font-semibold hover:from-[#4D39F0] hover:to-[#6B5BFF] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200 text-center">
            <Link
              href="/login"
              className="text-sm text-[#2D19E0] hover:text-[#4D39F0] font-semibold transition-colors duration-200 hover:underline"
            >
              로그인으로 돌아가기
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
