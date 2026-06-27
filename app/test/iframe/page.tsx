'use client';

export default function IframeTestPage() {
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-900 mb-6">Iframe 테스트 페이지</h1>
        
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-800 mb-4">설문지 iframe 임베드 테스트</h2>
          <p className="text-slate-600 mb-4">
            아래에 설문지가 iframe으로 임베드됩니다.
          </p>
          
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <iframe 
              src="https://beautyin.site/embed/survey-0d4a2af4" 
              width="100%" 
              height="600px" 
              frameBorder={0}
              style={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
              allow="microphone"
              title="Voice Survey"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
