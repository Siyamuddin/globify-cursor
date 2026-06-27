'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import type { User } from '@supabase/supabase-js';

export type UserRole = 'user' | 'brand' | 'admin' | 'super_admin';
export type BrandApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  brand_approval_status?: BrandApprovalStatus;
  brand_name?: string;
  brand_website?: string;
  brand_image_url?: string;
  profile_image_url?: string;
}

interface UseAuthReturn {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signUp: (email: string, password: string, name: string, role: UserRole, brandInfo?: { name: string; website?: string }) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  isBrand: boolean;
  isApprovedBrand: boolean;
}

export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let mounted = true;

    // 초기 세션 확인 (즉시 실행)
    const initSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (!mounted) return;

        if (error) {
          // Refresh Token 에러인 경우 세션 클리어
          if (error.message?.includes('Refresh Token') || error.message?.includes('Invalid Refresh Token')) {
            console.warn('Invalid refresh token, clearing session:', error.message);
            await supabase.auth.signOut();
            setUser(null);
            setProfile(null);
            setLoading(false);
            return;
          }
          
          console.error('Session error:', error);
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }

        if (session?.user) {
          setUser(session.user);
          // 프로필은 비동기로 가져오되, 로딩 상태는 먼저 해제
          fetchUserProfile(session.user.id).catch(() => {
            if (mounted) setLoading(false);
          });
        } else {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      } catch (error: any) {
        // Refresh Token 에러인 경우 세션 클리어
        if (error?.message?.includes('Refresh Token') || error?.message?.includes('Invalid Refresh Token')) {
          console.warn('Invalid refresh token, clearing session:', error.message);
          await supabase.auth.signOut();
        } else {
          console.error('Failed to get session:', error);
        }
        
        if (mounted) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      }
    };

    // 즉시 세션 확인 시작
    initSession();

    // 인증 상태 변경 리스너 (실시간 업데이트)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;

      // TOKEN_REFRESHED 에러 처리
      if (event === 'TOKEN_REFRESHED' && !session) {
        console.warn('Token refresh failed, signing out');
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      // SIGNED_OUT 이벤트 처리
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(session?.user ?? null);
      
      if (session?.user) {
        // SIGNED_UP 이벤트인 경우 트리거가 프로필을 생성할 시간을 줌
        if (event === 'SIGNED_UP' as any) {
          // 트리거가 작동할 시간을 주기 위해 약간 대기
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        await fetchUserProfile(session.user.id);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const fetchUserProfile = async (userId: string) => {
    try {
      // 타임아웃 설정 (최대 5초)
      const timeoutPromise = new Promise<void>((resolve) => {
        setTimeout(() => {
          setLoading(false);
          resolve();
        }, 5000);
      });

      const fetchPromise = (async () => {
        // 보안: 최소한의 정보만 조회 (UI 표시에 필요한 정보만)
        // 민감한 정보는 서버에서만 처리
        const { data, error } = await supabase
          .from('users')
          .select('id, email, name, role, brand_approval_status, brand_name, brand_website, brand_image_url, profile_image_url')
          .eq('id', userId)
          .maybeSingle(); // .single() 대신 .maybeSingle() 사용 (레코드가 없어도 에러 발생 안 함)

        if (error) {
          // RLS 정책 위반이 아닌 실제 에러만 로깅 (개발 환경에서만)
          if (!error.message.includes('row-level security') && process.env.NODE_ENV === 'development') {
            console.error('Failed to fetch user profile:', error);
          }
          setProfile(null);
          setLoading(false);
          return;
        }

        if (data) {
          // 보안: 최소한의 정보만 상태로 관리
          setProfile({
            id: data.id,
            email: data.email,
            name: data.name,
            role: data.role,
            brand_approval_status: data.brand_approval_status,
            brand_name: data.brand_name,
            brand_website: data.brand_website,
            brand_image_url: data.brand_image_url,
            profile_image_url: data.profile_image_url,
          } as UserProfile);
        } else {
          // 레코드가 없는 경우 (트리거가 아직 작동하지 않았을 수 있음)
          setProfile(null);
        }
        setLoading(false);
      })();

      // 타임아웃 또는 프로필 조회 중 먼저 완료되는 것 사용
      await Promise.race([fetchPromise, timeoutPromise]);
    } catch (error: any) {
      // PGRST116 에러 (레코드 없음)는 정상적인 경우일 수 있음
      if (error?.code === 'PGRST116' || error?.message?.includes('0 rows')) {
        // 트리거가 아직 작동하지 않았을 수 있으므로 에러로 처리하지 않음
        setProfile(null);
      } else {
        console.error('Failed to fetch user profile:', error);
        setProfile(null);
      }
      setLoading(false);
    }
  };

  const signUp = async (
    email: string,
    password: string,
    name: string,
    role: UserRole,
    brandInfo?: { name: string; website?: string }
  ): Promise<{ error: Error | null }> => {
    try {
      // 1. Supabase Auth로 회원가입
      // Database Trigger가 자동으로 users 테이블에 레코드를 생성합니다
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            role,
            brand_name: brandInfo?.name,
            brand_website: brandInfo?.website,
          },
        },
      });

      if (authError) throw authError;
      if (!authData.user) throw new Error('User creation failed');

      const userId = authData.user.id;

      // 2. Database Trigger가 자동으로 users 테이블에 프로필을 생성합니다
      // 트리거가 작동하지 않는 경우를 대비해 직접 INSERT 시도
      // 주의: 트리거가 정상 작동하면 ON CONFLICT로 인해 업데이트만 됨
      let profileCreated = false;
      
      // 타임아웃 설정 (최대 3초)
      const timeoutPromise = new Promise<boolean>((resolve) => {
        setTimeout(() => resolve(false), 3000);
      });

      const profileCheckPromise = (async () => {
        try {
          const { error: profileError } = await supabase.from('users').insert({
            id: userId,
            email,
            name,
            role,
            brand_approval_status: role === 'brand' ? 'pending' : undefined,
            brand_name: brandInfo?.name,
            brand_website: brandInfo?.website,
          });

          if (!profileError) {
            return true;
          } else if (profileError.message.includes('duplicate key') || 
                     profileError.message.includes('already exists')) {
            // 이미 트리거가 생성한 경우
            return true;
          } else if (profileError.message.includes('row-level security')) {
            // RLS 위반인 경우, 트리거가 생성했을 가능성이 높음
            // 잠시 대기 후 확인
            await new Promise(resolve => setTimeout(resolve, 500));
            const { data: checkData } = await supabase
              .from('users')
              .select('id')
              .eq('id', userId)
              .maybeSingle();
            return !!checkData;
          } else {
            // 다른 에러는 무시하고 트리거가 생성했는지 확인
            await new Promise(resolve => setTimeout(resolve, 500));
            const { data: checkData } = await supabase
              .from('users')
              .select('id')
              .eq('id', userId)
              .maybeSingle();
            return !!checkData;
          }
        } catch (insertError: any) {
          // INSERT 실패했지만 트리거가 생성했을 수 있음
          // 잠시 대기 후 확인
          await new Promise(resolve => setTimeout(resolve, 500));
          const { data: checkData } = await supabase
            .from('users')
            .select('id')
            .eq('id', userId)
            .maybeSingle();
          return !!checkData;
        }
      })();

      // 타임아웃 또는 프로필 확인 중 먼저 완료되는 것 사용
      profileCreated = await Promise.race([profileCheckPromise, timeoutPromise]);

      // 프로필이 생성되지 않았다면 최종 확인 (타임아웃 없이 빠르게)
      if (!profileCreated) {
        const { data: finalCheck } = await supabase
          .from('users')
          .select('id')
          .eq('id', userId)
          .maybeSingle();
        
        if (finalCheck) {
          profileCreated = true;
        } else {
          // 프로필이 없어도 auth.users는 생성되었으므로 성공으로 처리
          // (트리거가 나중에 생성할 수 있음)
          console.warn('Profile not found immediately, but auth user created. Trigger may create it later.');
          profileCreated = true; // 성공으로 처리하여 UI가 멈추지 않도록
        }
      }

      return { error: null };
    } catch (error: any) {
      // 에러 메시지 개선
      let errorMessage = error?.message || '회원가입에 실패했습니다';
      
      // Supabase 에러 메시지 처리
      if (errorMessage.includes('already registered') || errorMessage.includes('User already registered')) {
        errorMessage = '이미 등록된 이메일입니다';
      } else if (errorMessage.includes('Invalid email')) {
        errorMessage = '유효하지 않은 이메일입니다';
      } else if (errorMessage.includes('Password')) {
        errorMessage = '비밀번호가 너무 짧습니다';
      }
      
      return { error: new Error(errorMessage) };
    }
  };

  const signIn = async (email: string, password: string): Promise<{ error: Error | null }> => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      // 브랜드 계정인 경우 승인 상태 확인
      if (data.user) {
        const { data: profile, error: profileError } = await supabase
          .from('users')
          .select('role, brand_approval_status')
          .eq('id', data.user.id)
          .maybeSingle();

        if (!profileError && profile) {
          // 브랜드 계정이고 승인되지 않은 경우 로그인 차단
          if (profile.role === 'brand' && profile.brand_approval_status !== 'approved') {
            // 로그아웃 처리
            await supabase.auth.signOut();
            return { 
              error: new Error(
                profile.brand_approval_status === 'pending' 
                  ? 'Your brand account is pending approval. Please wait for admin approval.'
                  : 'Your brand account has been rejected. Please contact support.'
              ) 
            };
          }
        }
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = async (): Promise<void> => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    router.push('/');
  };

  const resetPassword = async (email: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const updatePassword = async (newPassword: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const isBrand = profile?.role === 'brand';
  const isApprovedBrand = isBrand && profile?.brand_approval_status === 'approved';

  return {
    user,
    profile,
    loading,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
    isBrand,
    isApprovedBrand,
  };
}

