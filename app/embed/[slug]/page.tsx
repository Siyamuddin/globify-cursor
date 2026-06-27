'use client';

/**
 * Embed Survey Page
 * 
 * 이 페이지는 기존 설문 페이지(/app/[slug]/page.tsx)를 iframe으로 
 * 임베드할 수 있도록 최적화된 래퍼입니다.
 * 
 * 안전성:
 * - 기존 설문 로직을 100% 재사용 (코드 중복 없음)
 * - DB 쿼리 변경 없음 (기존 쿼리 그대로 사용)
 * - 설문 로직 변경 없음 (동일한 컴포넌트 사용)
 * - 단순히 CSS 클래스만 추가하여 스타일 조정
 */

import { useEffect } from 'react';
import { useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { removeToken } from '@/lib/storage/surveyToken';

// 기존 설문 페이지를 동적으로 로드 (iframe 최적화)
// 동일한 로직을 재사용하므로 설문 기능에 영향 없음
// Embed 환경에서는 항상 시작 페이지부터 시작하도록 보장
const VoiceSurveyPage = dynamic(() => import('@/app/[slug]/page'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="text-center">
        <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm text-gray-600">Loading survey...</p>
      </div>
    </div>
  ),
});

export default function EmbedSurveyPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const [micBanner, setMicBanner] = useState<null | {
    message: string;
    detail?: string;
    canRequest: boolean;
  }>(null);
  const [forceNewTab, setForceNewTab] = useState(false);

  const requestMicrophonePermission = useCallback(async () => {
    try {
      // 권한 프롬프트는 사용자 제스처(버튼 클릭)에서만 안정적으로 뜸
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicBanner(null);
    } catch (e: any) {
      const name = e?.name || 'Error';
      const msg = e?.message || String(e);
      const isPolicyBlocked =
        name === 'SecurityError' ||
        /permissions policy|permission policy|not allowed to call getUserMedia/i.test(msg);

      // SecurityError / NotAllowedError 등은 정책/설정 문제일 수 있음
      setMicBanner({
        message: '마이크 권한을 사용할 수 없습니다.',
        detail:
          isPolicyBlocked
            ? '현재 임베드 환경(브라우저 정책)에서 마이크가 차단되어 있어요. 임베드한 페이지의 정책/설정을 확인하거나, 새 탭에서 열어주세요.'
            : name === 'NotAllowedError'
              ? '브라우저에서 마이크 권한이 거부되었습니다. 주소창의 권한 설정에서 마이크를 허용한 뒤 다시 시도해주세요.'
              : msg,
        canRequest: !isPolicyBlocked,
      });

      if (isPolicyBlocked) setForceNewTab(true);
    }
  }, []);

  const openInNewTab = useCallback(() => {
    if (!slug) return;
    // 동일 도메인에서 본 설문 페이지를 새 탭으로 열기 (iframe 정책 회피)
    window.open(`/${slug}`, '_blank', 'noopener,noreferrer');
  }, [slug]);

  useEffect(() => {
    // iframe 내부임을 표시하기 위한 클래스 추가
    // 이 클래스는 CSS에서만 사용되며, 설문 로직에는 영향 없음
    document.documentElement.classList.add('embedded');
    
    // 디버깅: Embed 페이지 로드 확인
    console.log('[EMBED] ========================================');
    console.log('[EMBED] Embed page loaded!');
    console.log('[EMBED] Slug:', slug);
    console.log('[EMBED] Is iframe:', window.self !== window.top);
    console.log('[EMBED] ========================================');
    
    // Embed 환경에서는 모든 설문 관련 데이터 삭제
    // 설문 로직은 건드리지 않고, Embed 페이지에서만 처리
    // 페이지 로드 시 즉시 실행하여 설문 페이지가 로드되기 전에 삭제
    const clearAllSurveyData = () => {
      try {
        // 모든 설문 관련 localStorage 데이터 삭제
        const keys = Object.keys(localStorage);
        const removedKeys: string[] = [];
        keys.forEach(key => {
          if (key.startsWith('surveyvoice_')) {
            localStorage.removeItem(key);
            removedKeys.push(key);
          }
        });
        if (removedKeys.length > 0) {
          console.log('[EMBED] Removed survey data:', removedKeys);
        } else {
          console.log('[EMBED] No survey data to remove');
        }
      } catch (error) {
        console.error('[EMBED] Failed to clear survey data:', error);
      }
    };
    
    // 즉시 실행
    console.log('[EMBED] Clearing survey data on load...');
    clearAllSurveyData();
    
    // 설문 페이지가 로드된 후에도 한 번 더 확인 (타이밍 이슈 방지)
    const timeout = setTimeout(() => {
      console.log('[EMBED] Clearing survey data again after 100ms...');
      clearAllSurveyData();
    }, 100);

    // 부모 창에 로드 완료 알림 (선택사항, Widget 연동용)
    if (window.parent !== window) {
      window.parent.postMessage({ 
        type: 'surveyvoice:loaded', 
        slug,
        source: 'embed'
      }, '*');
    }

    // Embed 컨텍스트에서 마이크 정책이 막힌 경우를 미리 안내 (UX)
    // 실제 프롬프트는 버튼 클릭 시 발생시키기 위해 여기서는 "안내"만 세팅
    const isInIframe = window.self !== window.top;
    if (isInIframe) {
      // 브라우저가 제공하는 정책 API로 이 프레임에서 microphone이 허용되는지 즉시 판단
      const docAny: any = document;
      const policy = docAny.permissionsPolicy || docAny.featurePolicy;
      const allowsMic: boolean | null =
        typeof policy?.allowsFeature === 'function' ? !!policy.allowsFeature('microphone') : null;

      if (allowsMic === false) {
        // 이 경우는 어떤 버튼/권한 요청으로도 해결 불가 → 새 탭 전환이 정답
        setForceNewTab(true);
        setMicBanner({
          message: '이 임베드에서는 마이크 사용이 차단되어 있어요.',
          detail: '브라우저/플랫폼 정책으로 인해 iframe 안에서는 음성 답변이 불가능합니다. 새 탭에서 계속 진행해주세요.',
          canRequest: false,
        });
      } else if (typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia) {
        // 정책이 허용인 경우에만 “마이크 허용” UX 제공
        setMicBanner({
          message: '이 설문은 마이크 권한이 필요합니다.',
          detail: '아래 버튼을 눌러 마이크 권한을 허용해주세요.',
          canRequest: true,
        });
      }
    }

    return () => {
      clearTimeout(timeout);
      document.documentElement.classList.remove('embedded');
    };
  }, [slug]);

  if (!slug) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <p className="text-gray-600">Invalid survey link</p>
      </div>
    );
  }

  // 기존 설문 페이지를 그대로 사용
  // Next.js의 useParams()가 자동으로 /embed/[slug]의 slug를 읽음
  // 설문 페이지는 slug만 있으면 동작하므로 완전히 안전
  // Embed 환경에서는 항상 시작 페이지부터 시작하도록 보장
  return (
    <div className="embedded-survey-container">
      {forceNewTab && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-6"
          style={{ background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(10px)' }}
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg p-6 text-center space-y-4">
            <p className="text-lg font-semibold text-slate-900">이 임베드에서는 음성 답변을 진행할 수 없어요</p>
            <p className="text-sm text-slate-600">
              iframe/플랫폼 정책 때문에 마이크가 차단되었습니다. 아래 버튼으로 새 탭에서 설문을 계속 진행해주세요.
            </p>
            <button
              onClick={openInNewTab}
              className="w-full px-4 py-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              새 탭에서 계속하기
            </button>
          </div>
        </div>
      )}
      {micBanner && (
        <div
          className="fixed left-0 right-0 top-0 z-[9999] px-4 py-3"
          style={{ background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)' }}
        >
          <div className="max-w-3xl mx-auto flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900">{micBanner.message}</p>
              {micBanner.detail && (
                <p className="text-xs text-slate-600 mt-1">{micBanner.detail}</p>
              )}
            </div>
            {micBanner.canRequest && (
              <button
                onClick={requestMicrophonePermission}
                className="shrink-0 px-3 py-1.5 rounded-md text-sm text-white bg-slate-700 hover:bg-slate-800 transition-colors"
              >
                마이크 허용
              </button>
            )}
            <button
              onClick={openInNewTab}
              className="shrink-0 px-3 py-1.5 rounded-md text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              새 탭에서 열기
            </button>
            {!forceNewTab && (
              <button
                onClick={() => setMicBanner(null)}
                className="shrink-0 px-2 py-1.5 rounded-md text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Close microphone notice"
              >
                닫기
              </button>
            )}
          </div>
        </div>
      )}
      {/* Embed 환경에서는 설문 페이지가 로드되기 전에 모든 데이터 삭제 완료 */}
      <VoiceSurveyPage />
      <style jsx global>{`
        .embedded-survey-container {
          width: 100%;
          height: 100vh; /* iframe 높이에 맞춤 */
          overflow: hidden; /* 스크롤 제거 */
          background-color: #ffffff;
        }
        
        /* iframe 내부에서 불필요한 여백 제거 */
        html.embedded body {
          margin: 0;
          padding: 0;
          background-color: #ffffff;
          overflow: hidden; /* 스크롤 제거 */
        }
        
        html.embedded {
          overflow: hidden; /* 스크롤 제거 */
        }
        
        /* iframe 내부에서 Navbar 숨기기 (필요시) */
        html.embedded .navbar,
        html.embedded nav {
          display: none;
        }
        
        /* Embed 환경에서 시작 페이지 레이아웃 최적화 */
        /* iframe 높이에 맞춰서 전체 내용이 들어가도록 조절 */
        html.embedded .flex-1.flex.flex-col.min-h-screen {
          min-height: 100vh !important;
          height: 100vh !important;
          width: 100%;
          overflow: hidden; /* 스크롤 제거 */
          display: flex;
          flex-direction: column;
        }
        
        /* 메인 콘텐츠 영역: 남은 공간을 차지하되 스크롤 없이 */
        html.embedded .flex-1.flex.items-center {
          flex: 1;
          overflow: hidden; /* 스크롤 제거 */
          display: flex;
          align-items: center;
          justify-content: center;
        }
        
        /* 모든 반응형 브레이크포인트를 모바일로 강제 (sm: 이상 무시) */
        /* iframe 크기에 따라 반응형으로 조정되되, 모바일 스타일 비율 유지 */
        /* iframe 높이에 맞춰서 전체 내용이 한 화면에 들어가도록 조절 */
        
        /* Embed 환경에서 제품 이미지 크기: iframe 크기에 비례하여 조정 */
        html.embedded .w-72.h-72,
        html.embedded .sm\\:w-80.sm\\:h-80,
        html.embedded .md\\:w-96.md\\:h-96 {
          width: min(70vw, 25vh) !important; /* 가로 너비의 70% 또는 높이의 25%, 더 작은 값 */
          height: min(70vw, 25vh) !important;
          aspect-ratio: 1;
        }
        
        /* Embed 환경에서 간격: iframe 크기에 비례, 하지만 전체 높이에 맞춤 */
        html.embedded .space-y-7 > * + * {
          margin-top: min(4.5vw, 2vh) !important; /* 가로 너비의 4.5% 또는 높이의 2%, 더 작은 값 */
        }
        
        html.embedded .sm\\:space-y-9 > * + * {
          margin-top: min(4.5vw, 2vh) !important; /* 모바일 기준 유지 */
        }
        
        html.embedded .pt-8 {
          padding-top: min(5vw, 2.5vh) !important;
        }
        
        html.embedded .sm\\:pt-10 {
          padding-top: min(5vw, 2.5vh) !important; /* 모바일 기준 유지 */
        }
        
        /* Embed 환경에서 텍스트 크기: iframe 크기에 비례 */
        html.embedded .text-2xl {
          font-size: min(4vw, 1.8vh) !important; /* 가로 너비의 4% 또는 높이의 1.8%, 더 작은 값 */
        }
        
        html.embedded .sm\\:text-3xl {
          font-size: min(4vw, 1.8vh) !important; /* 모바일 기준 유지 */
        }
        
        html.embedded .text-base {
          font-size: min(2.5vw, 1.2vh) !important;
        }
        
        html.embedded .sm\\:text-lg {
          font-size: min(2.5vw, 1.2vh) !important; /* 모바일 기준 유지 */
        }
        
        /* Embed 환경에서 상단/하단 고정 영역 패딩: iframe 크기에 비례 */
        html.embedded .sticky.top-0 {
          padding-top: min(2.5vw, 1.5vh) !important;
          padding-bottom: min(2.5vw, 1.5vh) !important;
        }
        
        html.embedded .sticky.bottom-0 {
          padding-top: min(2.5vw, 1.5vh) !important;
          padding-bottom: min(2.5vw, 1.5vh) !important;
        }
        
        html.embedded .sm\\:px-6 {
          padding-left: min(3vw, 1.5vh) !important;
          padding-right: min(3vw, 1.5vh) !important;
        }
        
        html.embedded .sm\\:py-5 {
          padding-top: min(2.5vw, 1.5vh) !important;
          padding-bottom: min(2.5vw, 1.5vh) !important;
        }
        
        /* Start 버튼 크기: iframe 크기에 비례 */
        html.embedded button.px-16,
        html.embedded button.sm\\:px-20 {
          padding-left: min(7.5vw, 4vh) !important;
          padding-right: min(7.5vw, 4vh) !important;
        }
        
        html.embedded button.py-4,
        html.embedded button.sm\\:py-5 {
          padding-top: min(2.2vw, 1.2vh) !important;
          padding-bottom: min(2.2vw, 1.2vh) !important;
        }
        
        html.embedded button.text-lg,
        html.embedded button.sm\\:text-xl {
          font-size: min(2.5vw, 1.2vh) !important;
        }
        
        /* 브랜드 로고 크기: iframe 크기에 비례 */
        html.embedded .w-10.h-10,
        html.embedded .sm\\:w-12.sm\\:h-12 {
          width: min(6vw, 3vh) !important;
          height: min(6vw, 3vh) !important;
          aspect-ratio: 1;
        }
        
        /* 모든 max-w-2xl를 iframe 너비에 맞춤 */
        html.embedded .max-w-2xl {
          max-width: 100% !important;
          padding-left: min(3vw, 1.5vh);
          padding-right: min(3vw, 1.5vh);
        }
        
        /* 콘텐츠 컨테이너: 스크롤 없이 한 화면에 맞춤 */
        html.embedded .w-full.max-w-2xl {
          max-height: 100%;
          overflow: hidden;
        }
      `}</style>
    </div>
  );
}

