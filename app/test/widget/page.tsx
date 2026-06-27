'use client';

import { useEffect } from 'react';
import Script from 'next/script';

declare global {
  interface Window {
    SurveyVoice?: {
      init: (options: {
        surveySlug: string;
        container: string | HTMLElement;
        theme?: string;
        height?: string;
        width?: string;
        baseUrl?: string;
        onLoad?: (instanceId: string) => void;
        onSurveyLoaded?: (data: any) => void;
        onComplete?: (data: any) => void;
        onError?: (error: any) => void;
      }) => any;
      setBaseUrl?: (url: string) => void;
      baseUrl?: string;
    };
  }
}

export default function WidgetTestPage() {
  useEffect(() => {
    // survey-widget.js가 로드된 후 자동으로 초기화
    const initWidget = () => {
      if (window.SurveyVoice) {
        window.SurveyVoice.init({
          surveySlug: 'survey-0d4a2af4',
          container: '#survey-container',
          theme: 'light',
          height: '600px',
          baseUrl: 'https://beautyin.site'
        });
      } else {
        // 아직 로드되지 않았으면 잠시 후 다시 시도
        setTimeout(initWidget, 100);
      }
    };

    // Script가 로드된 후 초기화
    initWidget();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-900 mb-6">JavaScript Widget 테스트 페이지</h1>
        
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-800 mb-4">SurveyVoice Widget 테스트</h2>
          <p className="text-slate-600 mb-4">
            survey-widget.js를 사용하여 설문지가 자동으로 로드됩니다.
          </p>
          
          <div id="survey-container" className="border border-slate-200 rounded-lg min-h-[600px] bg-slate-50 flex items-center justify-center">
            <p className="text-slate-400">위젯을 로드하는 중...</p>
          </div>
        </div>
      </div>
      
      {/* survey-widget.js 로드 */}
      <Script 
        src="https://beautyin.site/survey-widget.js" 
        strategy="afterInteractive"
        onLoad={() => {
          console.log('SurveyVoice widget script loaded');
        }}
      />
    </div>
  );
}
