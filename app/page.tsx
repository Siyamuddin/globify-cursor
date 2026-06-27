'use client';

import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Link from 'next/link';
import { Inter } from 'next/font/google';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

// 키워드 목록과 고정 위치 (겹치지 않도록 배치)
// 각 워드마다 고정된 상대 위치(퍼센트)를 지정하여 화면 비율에 맞춰 조정됨
const keywordList = [
  { word: 'Soft', size: 50, x: 15, y: 20 },
  { word: 'Nourishing', size: 56, x: 85, y: 15 },
  { word: 'Amazing', size: 52, x: 20, y: 75 },
  { word: 'Natural', size: 42, x: 80, y: 70 },
  { word: 'Glowing', size: 46, x: 45, y: 10 },
  { word: 'Hydrating', size: 55, x: 50, y: 60 },
  { word: 'Moisturizing', size: 60, x: 10, y: 50 },
  { word: 'Gentle', size: 45, x: 90, y: 45 },
  { word: 'Smooth', size: 40, x: 30, y: 35 },
  { word: 'Effective', size: 58, x: 70, y: 55 },
  { word: 'Luxury', size: 44, x: 25, y: 85 },
  { word: 'Perfect', size: 48, x: 75, y: 80 },
  { word: 'Radiant', size: 43, x: 60, y: 25 },
  { word: 'Silky', size: 38, x: 40, y: 90 },
  { word: 'Refreshing', size: 49, x: 65, y: 30 },
];

// 각 워드마다 고유한 keyframe 생성 (소수점을 언더스코어로 변환하여 CSS 유효성 보장)
const createWordKeyframes = (offsetX: number, offsetY: number) => {
  // 소수점을 언더스코어로 변환 (CSS 식별자에서 유효한 문자만 사용)
  const safeX = String(offsetX).replace(/\./g, '_').replace(/-/g, 'm');
  const safeY = String(offsetY).replace(/\./g, '_').replace(/-/g, 'm');
  const animationName = `wordExplode_${safeX}_${safeY}`;
  const floatName = `wordFloat_${safeX}_${safeY}`;
  
  return {
    keyframes: `
  @keyframes ${animationName} {
    0% {
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%) scale(0) rotate(0deg);
      opacity: 0;
    }
    30% {
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%) scale(1.5) rotate(10deg);
      opacity: 0.25;
    }
    100% {
      left: ${50 + offsetX}%;
      top: ${50 + offsetY}%;
      transform: translate(-50%, -50%) scale(1) rotate(0deg);
      opacity: 0.25;
    }
  }
  @keyframes ${floatName} {
    0%, 100% {
      left: ${50 + offsetX}%;
      top: ${50 + offsetY}%;
      transform: translate(-50%, -50%) translateY(0px);
    }
    50% {
      left: ${50 + offsetX}%;
      top: ${50 + offsetY}%;
      transform: translate(-50%, -50%) translateY(-12px);
    }
  }
`,
    animationName,
    floatName,
  };
};

// 워드클라우드 컴포넌트
function BackgroundWordCloud({ words }: { words: Array<{ word: string; size: number; x: string; y: string; delay: number }> }) {
  const [visibleWords, setVisibleWords] = useState<Set<number>>(new Set());

  useEffect(() => {
    words.forEach((word, idx) => {
      setTimeout(() => {
        setVisibleWords(prev => new Set(prev).add(idx));
      }, word.delay * 80);
    });
  }, [words]);

  // 모든 워드의 keyframe 생성
  const keyframeData = words.map((item) => {
    const finalXPercent = parseFloat(item.x);
    const finalYPercent = parseFloat(item.y);
    const offsetX = finalXPercent - 50;
    const offsetY = finalYPercent - 50;
    return createWordKeyframes(offsetX, offsetY);
  });
  
  const allKeyframes = keyframeData.map(k => k.keyframes).join('\n');

  return (
    <>
      <style>{allKeyframes}</style>
      {words.map((item, idx) => {
        const isVisible = visibleWords.has(idx);
        // 중앙(50%)에서 최종 위치로의 변환 계산
        const finalXPercent = parseFloat(item.x);
        const finalYPercent = parseFloat(item.y);
        // 중앙에서 최종 위치로의 오프셋 계산 (퍼센트 차이)
        const offsetX = finalXPercent - 50;
        const offsetY = finalYPercent - 50;
        // keyframe 데이터 가져오기
        const { animationName, floatName } = keyframeData[idx];
        
        const explodeDelay = item.delay * 0.08;
        const floatDelay = item.delay * 0.08 + 1.2;
        
        return (
          <div
            key={idx}
            className="absolute pointer-events-none"
            style={{
              fontSize: `${item.size}px`,
              fontWeight: 'bold',
              color: 'rgba(45, 25, 224, 0.4)', // 채도 낮춘 부드러운 파란색
              opacity: isVisible ? 0.25 : 0,
              WebkitTextStroke: isVisible ? '10px rgba(255, 255, 255, 0.9)' : 'none',
              paintOrder: 'stroke fill',
              ...(isVisible ? {
                animation: `${animationName} 1.2s cubic-bezier(0.34, 1.56, 0.64, 1) ${explodeDelay}s forwards, ${floatName} 5s ease-in-out ${floatDelay}s infinite`,
              } : {}),
            } as React.CSSProperties}
          >
            {item.word}
          </div>
        );
      })}
    </>
  );
}

function PartnerLogo({
  name,
  src,
}: {
  name: string;
  src: string;
}) {
  return (
    <div className="flex-none h-14 sm:h-16 lg:h-20 flex items-center justify-center">
      <img
        src={src}
        alt={`${name} logo`}
        className="h-11 sm:h-12 lg:h-[58px] w-auto object-contain opacity-90 transition-opacity duration-300 hover:opacity-100"
        loading="lazy"
      />
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

// 보이스 설문 애니메이션 컴포넌트
function VoiceSurveyAnimation() {
  const [step, setStep] = useState(0);
  const [questionText, setQuestionText] = useState('');
  const [transcript, setTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const questions = [
    "How would you describe the texture and feel of this moisturizer when you first apply it?",
    "That's great! What specific benefits have you noticed after using this product?",
    "How does it compare to other products you've tried?",
    "Would you purchase this product again?",
    "What's your favorite thing about the product?",
    "Is there anything you'd like to see improved?",
    "How likely are you to recommend it to friends?",
    "What made you decide to try this product initially?"
  ];

  const transcripts = [
    "I really love how smooth it feels. The texture is amazing and it absorbs quickly.",
    "My skin feels much more hydrated and looks brighter. I've noticed fewer dry patches.",
    "This is definitely better than my previous moisturizer. It feels lighter and more natural.",
    "Absolutely! I've already added it to my regular routine.",
    "I love that it doesn't feel greasy at all. It's perfect for daily use.",
    "Maybe a version with SPF would be nice, but otherwise it's perfect.",
    "Very likely! I've already told my friends about it.",
    "I saw great reviews online and the ingredients looked natural and safe."
  ];

  // Intersection Observer로 뷰포트 진입 감지
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.2 } // 20% 보일 때 시작
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isVisible) return; // 뷰포트에 보이지 않으면 애니메이션 시작하지 않음
    let cycleTimeout: NodeJS.Timeout;
    let recordingTimer: NodeJS.Timeout;
    let questionTypingInterval: NodeJS.Timeout;
    let transcriptTypingInterval: NodeJS.Timeout;

    const typeQuestion = (questionIndex: number, onComplete: () => void) => {
      const targetQuestion = questions[questionIndex];
      let qIndex = 0;
      setQuestionText('');
      
      const typeChar = () => {
        if (qIndex < targetQuestion.length) {
          setQuestionText(targetQuestion.slice(0, qIndex + 1));
          qIndex++;
          questionTypingInterval = setTimeout(typeChar, 30); // 20ms → 30ms (1.5배)
        } else {
          onComplete();
        }
      };
      
      typeChar();
    };

    const showAnswerButton = (questionIndex: number, onComplete: () => void) => {
      setIsRecording(false);
      setTranscript('');
      setRecordingTime(0);
      cycleTimeout = setTimeout(onComplete, 1500); // 1000ms → 1500ms (1.5배)
    };

    const showListening = (questionIndex: number, onComplete: () => void) => {
      setIsRecording(true);
      setRecordingTime(0);
      setTranscript('');
      
      // 녹음 시간 카운트 (1.5초)
      let time = 0;
      const updateTime = () => {
        time += 0.05;
        setRecordingTime(time);
        if (time < 1.5) { // 1.0초 → 1.5초 (1.5배)
          recordingTimer = setTimeout(updateTime, 50);
        } else {
          setIsRecording(false);
          // 1.5초 녹음 후 바로 다음 단계로
          onComplete();
        }
      };
      updateTime();
    };

    const typeTranscript = (questionIndex: number) => {
      const targetText = transcripts[questionIndex];
      let tIndex = 0;
      let currentText = '';
      
      const typeChar = () => {
        if (tIndex < targetText.length) {
          currentText += targetText[tIndex];
          setTranscript(currentText);
          tIndex++;
          transcriptTypingInterval = setTimeout(typeChar, 38); // 25ms → 38ms (1.5배)
        }
      };
      
      typeChar();
    };

    let currentStep = 0;
    let questionIndex = 0;

    const nextStep = () => {
      const stepType = currentStep % 5; // 5단계로 변경
      
      if (stepType === 0) {
        // 질문 타이핑
        typeQuestion(questionIndex, () => {
          cycleTimeout = setTimeout(nextStep, 1200); // 800ms → 1200ms (1.5배)
        });
      } else if (stepType === 1) {
        // Answer 버튼
        showAnswerButton(questionIndex, nextStep);
      } else if (stepType === 2) {
        // Listening
        showListening(questionIndex, nextStep);
      } else if (stepType === 3) {
        // Customer Response 타이핑 시작
        typeTranscript(questionIndex);
        cycleTimeout = setTimeout(nextStep, 3750); // 2500ms → 3750ms (1.5배)
      } else if (stepType === 4) {
        // AI Analyzing (응답 분석 중)
        setTranscript(''); // transcript 지우기
        questionIndex = (questionIndex + 1) % questions.length;
        cycleTimeout = setTimeout(nextStep, 1800); // 1200ms → 1800ms (1.5배)
      }
      
      setStep(currentStep);
      currentStep++;
    };

    // 초기 질문 타이핑 시작
    nextStep();

    return () => {
      if (cycleTimeout) clearTimeout(cycleTimeout);
      if (recordingTimer) clearTimeout(recordingTimer);
      if (questionTypingInterval) clearTimeout(questionTypingInterval);
      if (transcriptTypingInterval) clearTimeout(transcriptTypingInterval);
    };
  }, [isVisible]);

  const currentQuestionIndex = Math.floor(step / 5) % questions.length;
  const showQuestion = step % 5 === 0;
  const showAnswerButton = step % 5 === 1;
  const showListening = step % 5 === 2;
  const showTranscript = step % 5 === 3;
  const showAnalyzing = step % 5 === 4;

  return (
    <div ref={containerRef} className="aspect-video rounded-2xl overflow-hidden shadow-xl bg-gradient-to-br from-gray-50 to-white border border-gray-200 relative">
      <div className="w-full h-full p-6 sm:p-8 flex flex-col items-center justify-center relative">
        {/* 질문 카드 */}
        {showQuestion && (
          <div className="w-full max-w-md animate-fade-in">
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-[#2D19E0] animate-pulse"></div>
                <span className="text-sm text-gray-500">Question</span>
              </div>
              <p className="text-lg font-medium text-gray-900">
                {questionText}
                <span className="inline-block w-0.5 h-5 bg-[#2D19E0] ml-1 animate-pulse"></span>
              </p>
            </div>
          </div>
        )}

        {/* Answer 버튼 (녹음 전) */}
        {showAnswerButton && (
          <div className="w-full max-w-md animate-fade-in flex flex-col items-center gap-6">
            <div className="relative">
              <button
                className="w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-xl border-2 bg-white border-[#2D19E0] text-[#2D19E0] hover:bg-[#2D19E0] hover:text-white hover:scale-105"
              >
                <span className="text-base font-medium">Answer</span>
              </button>
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-600">Tap to answer</p>
            </div>
          </div>
        )}

        {/* Listening 상태 (녹음 중) */}
        {showListening && (
          <div className="w-full max-w-md animate-fade-in flex flex-col items-center gap-6">
            <div className="relative">
              <button
                className="w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-xl border-2 bg-white border-slate-400 text-slate-700 scale-110"
              >
                <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              </button>
              {isRecording && (
                <>
                  <div className="absolute inset-0 rounded-full border-2 border-slate-400 animate-ping opacity-75"></div>
                  <div className="absolute inset-0 rounded-full border-2 border-slate-400 animate-pulse"></div>
                </>
              )}
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-2">Listening...</p>
              <div className="flex gap-1 justify-center">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-1 h-8 bg-[#2D19E0] rounded-full"
                    style={{
                      animation: `wave 1s ease-in-out infinite`,
                      animationDelay: `${i * 0.1}s`,
                    }}
                  ></div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 전사 텍스트 */}
        {showTranscript && transcript && (
          <div className="w-full max-w-md animate-fade-in">
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span className="text-sm text-gray-500">Customer Response</span>
              </div>
              <p className="text-base text-gray-700 leading-relaxed">
                {transcript}
                {transcript.length < transcripts[currentQuestionIndex]?.length && (
                  <span className="inline-block w-0.5 h-4 bg-[#2D19E0] ml-1 animate-pulse"></span>
                )}
              </p>
            </div>
          </div>
        )}

        {/* AI 분석 중 */}
        {showAnalyzing && (
          <div className="w-full max-w-md animate-fade-in">
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-4 h-4 border-2 border-[#2D19E0] border-t-transparent rounded-full animate-spin"></div>
                <span className="text-sm text-gray-500">AI Analyzing Response</span>
              </div>
              <p className="text-base text-gray-600 leading-relaxed">
                Processing your answer and preparing the next question
                <span className="inline-block ml-1 animate-pulse">.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.2s' }}>.</span>
                <span className="inline-block ml-0.5 animate-pulse" style={{ animationDelay: '0.4s' }}>.</span>
              </p>
            </div>
          </div>
        )}

        <style jsx>{`
          @keyframes fade-in {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          @keyframes wave {
            0%, 100% {
              transform: scaleY(0.3);
              opacity: 0.6;
            }
            50% {
              transform: scaleY(1);
              opacity: 1;
            }
          }
          .animate-fade-in {
            animation: fade-in 0.4s ease-out;
          }
        `}</style>
      </div>
    </div>
  );
}

// Beyond Multiple Choice - 분석 인사이트 차트 애니메이션 컴포넌트
// Flow: Customer Response -> AI Analysis -> Insights (Emotional Signals, Customer Intent, Satisfaction, Repurchase Rate, Key Topics)
function BeyondMultipleChoiceAnimation() {
  const [step, setStep] = useState(0);
  const [animatedData, setAnimatedData] = useState<any[]>([]);
  const [showResponse, setShowResponse] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const customerResponse = "I really love how smooth it feels. The texture is amazing and it absorbs quickly without leaving any greasy residue. My skin feels much more hydrated and looks brighter.";

  // Intersection Observer로 뷰포트 진입 감지
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.2 } // 20% 보일 때 시작
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, []); // 의존성 배열 수정: 빈 배열로 변경하여 한 번만 실행

  // 핵심 인사이트 5개: 막대차트, 파이차트, 워드클라우드 3가지 종류를 섞어서 사용
  const charts = [
    {
      title: 'Emotional Signals',
      description: 'Sentiment analysis from voice tone',
      data: [
        { name: 'Positive', value: 72, color: '#10b981' },
        { name: 'Neutral', value: 20, color: '#6b7280' },
        { name: 'Negative', value: 8, color: '#ef4444' },
      ],
      type: 'bar-vertical' as const,
    },
    {
      title: 'Customer Intent',
      description: 'Purchase intention from responses',
      data: [
        { name: 'High', value: 68, color: '#10b981' },
        { name: 'Medium', value: 24, color: '#f59e0b' },
        { name: 'Low', value: 8, color: '#ef4444' },
      ],
      type: 'pie' as const,
    },
    {
      title: 'Satisfaction Indicators',
      description: 'Overall satisfaction breakdown',
      data: [
        { name: 'Delighted', value: 52, color: '#10b981' },
        { name: 'Satisfied', value: 32, color: '#34d399' },
        { name: 'Neutral', value: 12, color: '#fbbf24' },
        { name: 'Concerned', value: 4, color: '#f87171' },
      ],
      type: 'bar-vertical' as const,
    },
    {
      title: 'Repurchase Rate',
      description: 'Likelihood to purchase again',
      data: [
        { name: 'Very Likely', value: 60, color: '#10b981' },
        { name: 'Likely', value: 28, color: '#34d399' },
        { name: 'Unlikely', value: 12, color: '#ef4444' },
      ],
      type: 'pie' as const,
    },
    {
      title: 'Key Topics',
      description: 'Most mentioned product attributes',
      data: [
        { name: 'Texture', value: 90, color: '#2D19E0' },
        { name: 'Hydration', value: 80, color: '#4D39F0' },
        { name: 'Absorption', value: 68, color: '#6B5BFF' },
        { name: 'Comfort', value: 55, color: '#7C6BFF' },
        { name: 'Glow', value: 48, color: '#9D8BFF' },
      ],
      type: 'wordcloud' as const,
    },
  ];

  useEffect(() => {
    if (!isVisible) return;
    
    let cycleTimeout: NodeJS.Timeout;
    let animationFrameId: number | null = null;
    let typingTimeout: NodeJS.Timeout;
    let startTime: number;
    let isAnimating = false;

    const animateChart = (targetData: any[], chartType: string) => {
      // 기존 애니메이션 정리
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (isAnimating) return;
      
      // 파이차트는 즉시 최종 값으로 설정 (움찔거림 방지)
      if (chartType === 'pie') {
        setAnimatedData(targetData);
        return;
      }
      
      isAnimating = true;
      startTime = performance.now();
      const duration = 1200; // 800ms → 1200ms (1.5배)
      
      // 초기 데이터 설정
      setAnimatedData(targetData.map(item => ({ ...item, value: 0 })));
      
      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const t = Math.min(elapsed / duration, 1);
        
        // Ease-out quad 함수로 더 부드러운 애니메이션 (cubic보다 부드러움)
        const progress = 1 - Math.pow(1 - t, 2); // quad ease-out
        
        const animated = targetData.map((item) => {
          const targetValue = item.value;
          const currentValue = Math.round(targetValue * progress);
          
          return {
            ...item,
            value: currentValue,
          };
        });
        
        // 부드러운 업데이트를 위해 배열 복사 제거
        setAnimatedData(animated);
        
        if (t < 1) {
          animationFrameId = requestAnimationFrame(animate);
        } else {
          // 최종 값으로 정확히 설정
          setAnimatedData(targetData);
          isAnimating = false;
          animationFrameId = null;
        }
      };
      
      animationFrameId = requestAnimationFrame(animate);
    };

    const startFullCycle = () => {
      // 커스터머 응답 타이핑
      setShowResponse(true);
      setShowAnalysis(false);
      setResponseText('');
      let textIndex = 0;
      
      const typeChar = () => {
        if (textIndex < customerResponse.length) {
          setResponseText(customerResponse.slice(0, textIndex + 1));
          textIndex++;
          typingTimeout = setTimeout(typeChar, 45); // 30ms → 45ms (1.5배)
        } else {
          // 1.5초 후 AI 분석 시작 (1000ms → 1500ms)
          cycleTimeout = setTimeout(() => {
            setShowResponse(false);
            setShowAnalysis(true);
            setStep(0);
            animateChart(charts[0].data, charts[0].type);
            
            // 차트 순환 시작 (총 5개 차트)
            let chartIndex = 0;
            const nextChart = () => {
              chartIndex++;
              
              // 모든 차트를 다 보여준 후 (5개 완료)
              if (chartIndex >= charts.length) {
                // 다시 처음부터 시작
                cycleTimeout = setTimeout(() => {
                  startFullCycle(); // 전체 사이클 다시 시작
                }, 0);
                return;
              }
              
              setStep(chartIndex);
              animateChart(charts[chartIndex].data, charts[chartIndex].type);
              
              // 워드클라우드(마지막 차트)는 3초, 나머지는 1.8초 (1.5배)
              const displayTime = chartIndex === charts.length - 1 ? 3000 : 1800;
              cycleTimeout = setTimeout(nextChart, displayTime);
            };
            
            // 첫 번째 차트 표시 후 다음으로 (1.8초)
            cycleTimeout = setTimeout(nextChart, 1800); // 1200ms → 1800ms (1.5배)
          }, 1500); // 1000ms → 1500ms (1.5배)
        }
      };
      
      typeChar();
    };

    // 초기 시작
    startFullCycle();

    return () => {
      if (cycleTimeout) clearTimeout(cycleTimeout);
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      if (typingTimeout) clearTimeout(typingTimeout);
      isAnimating = false;
    };
  }, [isVisible]);

  const currentChart = charts[step];

  return (
    <div ref={containerRef} className="aspect-video rounded-2xl overflow-hidden shadow-xl bg-gradient-to-br from-gray-50 to-white border border-gray-200 relative">
      <div className="w-full h-full p-4 sm:p-6 flex flex-col relative">
        {/* Customer Response 표시 */}
        {showResponse && (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-full max-w-md">
              <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-2 h-2 rounded-full bg-[#2D19E0] animate-pulse"></div>
                  <span className="text-sm text-gray-500">Customer Response</span>
                </div>
                <p className="text-base text-gray-700 leading-relaxed">
                  {responseText}
                  {responseText.length < customerResponse.length && (
                    <span className="inline-block w-0.5 h-4 bg-[#2D19E0] ml-1 animate-pulse"></span>
                  )}
                </p>
                {responseText.length >= customerResponse.length && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      <span>AI analyzing response...</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* AI Analysis Insights */}
        {showAnalysis && currentChart && (
          <>
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-2 rounded-full bg-[#2D19E0] animate-pulse"></div>
                <h4 className="text-sm font-semibold text-gray-900">{currentChart.title}</h4>
              </div>
              <p className="text-xs text-gray-500 ml-4">{currentChart.description}</p>
            </div>

            <div className="flex-1 flex items-center justify-center min-h-0">
              <div className="w-full h-full animate-chart-in">
                {currentChart.type === 'wordcloud' ? (
                  // 워드클라우드 표시
                  <div className="w-full h-full flex items-center justify-center relative">
                    {animatedData.map((item, index) => {
                      const maxValue = Math.max(...animatedData.map(d => d.value));
                      const minSize = 14;
                      const maxSize = 48;
                      const fontSize = minSize + (maxSize - minSize) * (item.value / maxValue);
                      const positions = [
                        { x: '15%', y: '25%' },
                        { x: '50%', y: '20%' },
                        { x: '75%', y: '30%' },
                        { x: '25%', y: '60%' },
                        { x: '65%', y: '65%' },
                      ];
                      const pos = positions[index % positions.length];
                      
                      return (
                        <div
                          key={index}
                          className="absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                          style={{
                            left: pos.x,
                            top: pos.y,
                            fontSize: `${fontSize}px`,
                            fontWeight: 'bold',
                            color: item.color,
                            opacity: item.value / 100,
                          }}
                        >
                          {item.name}
                        </div>
                      );
                    })}
                  </div>
                ) : currentChart.type === 'pie' ? (
                  // 파이 차트 표시 (움찔거림 방지를 위해 즉시 표시)
                  <div className="w-full h-full animate-fade-in-smooth">
                <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={animatedData}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, value }) => `${name}: ${value}%`}
                          outerRadius={80}
                          fill="#8884d8"
                          dataKey="value"
                          isAnimationActive={false}
                        >
                          {animatedData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any) => `${value}%`}
                          contentStyle={{ 
                            backgroundColor: 'white', 
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '8px'
                          }}
                        />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36}
                          formatter={(value) => <span style={{ fontSize: '11px' }}>{value}</span>}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : currentChart.type === 'bar-vertical' ? (
                  // 세로 막대 차트
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      key={`chart-${step}`}
                      data={animatedData} 
                      margin={{ top: 10, right: 20, left: 10, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis 
                        dataKey="name" 
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                        angle={-15}
                        textAnchor="end"
                        height={60}
                      />
                      <YAxis 
                        domain={[0, 100]} 
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                      />
                      <Tooltip 
                        formatter={(value: any) => `${value}%`}
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb',
                          borderRadius: '8px',
                          padding: '8px'
                        }}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {animatedData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  ) : (
                  // 가로 막대 차트 (bar-horizontal)
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      key={`chart-${step}`}
                      data={animatedData} 
                      layout="horizontal"
                      margin={{ top: 10, right: 20, left: 10, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis 
                        dataKey="name" 
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                        angle={-15}
                        textAnchor="end"
                        height={60}
                      />
                      <YAxis 
                        domain={[0, 100]} 
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                      />
                      <Tooltip 
                        formatter={(value: any) => `${value}%`}
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb',
                          borderRadius: '8px',
                          padding: '8px'
                        }}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {animatedData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                </ResponsiveContainer>
                )}
              </div>
            </div>
          </>
        )}

        <style jsx>{`
          @keyframes fade-in {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          @keyframes fade-in-smooth {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }
          @keyframes chart-in {
            from {
              opacity: 0;
              transform: scale(0.95) translateY(10px);
            }
            to {
              opacity: 1;
              transform: scale(1) translateY(0);
            }
          }
          .animate-fade-in {
            animation: fade-in 0.4s ease-out;
          }
          .animate-fade-in-smooth {
            animation: fade-in-smooth 0.5s ease-out;
          }
          .animate-chart-in {
            animation: chart-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
          }
        `}</style>
      </div>
    </div>
  );
}

  // 고정 위치로 배경 워드 생성 (클라이언트에서만 실행하여 hydration 에러 방지)
  const [backgroundWords, setBackgroundWords] = useState<Array<{ word: string; size: number; x: string; y: string; delay: number }>>([]);

  useEffect(() => {
    // 고정 위치를 사용하여 워드 생성 (겹치지 않도록 미리 계산된 위치)
    const words = keywordList.map((item, index) => {
      return {
        word: item.word,
        size: item.size,
        x: `${item.x}%`, // 고정된 상대 위치 (퍼센트)
        y: `${item.y}%`, // 고정된 상대 위치 (퍼센트)
        delay: index * 0.1,
      };
    });

    setBackgroundWords(words);
  }, []);

  const partnerLogos: Array<{ name: string; src: string }> = [
    { name: 'Manyo Factory', src: '/logos/normalized/manyo-factory.png' },
    { name: 'Glow', src: '/logos/normalized/glow.png' },
    { name: 'De:maf', src: '/logos/normalized/de-maf.png' },
    { name: 'Ongredients', src: '/logos/normalized/ongredients.png' },
    { name: 'Muldream', src: '/logos/normalized/muldream.png' },
    { name: 'PO:DL', src: '/logos/normalized/podl.png' },
  ];
  const partnerMarqueeItems = [...partnerLogos, ...partnerLogos];

  return (
    <div 
      className={`${inter.variable} min-h-screen w-full overflow-x-hidden`}
      style={{
        background: 'linear-gradient(180deg, #ffffff 0%, #ffffff 25%, #667eea 25%, #764ba2 50%, #f093fb 100%)',
        fontFamily: 'var(--font-inter), system-ui, sans-serif',
      }}
    >
      <main className="w-full max-w-full flex flex-col items-center">
        {/* 헤더 섹션 */}
        <section className="relative pt-24 pb-20 sm:pt-32 sm:pb-28 lg:pt-40 lg:pb-32 px-4 sm:px-6 lg:px-8 w-full overflow-hidden bg-white">
          {/* 배경 워드클라우드 */}
          {backgroundWords.length > 0 && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
              <BackgroundWordCloud words={backgroundWords} />
            </div>
          )}
          
          {/* 배경 장식 요소 */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
            <div className="absolute top-20 left-1/4 w-96 h-96 bg-[#2D19E0]/5 rounded-full blur-3xl"></div>
            <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-[#2D19E0]/5 rounded-full blur-3xl"></div>
          </div>
          
          <div className={`relative mx-auto max-w-6xl text-center transition-all duration-1000 w-full z-10 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
            {/* 로고 및 태그 */}
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 mb-10 sm:mb-14">
              <div className="relative">
                <div className="absolute inset-0 bg-[#2D19E0]/20 blur-xl rounded-full"></div>
                <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shadow-lg overflow-hidden" style={{ 
                  background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                }}>
                  <img src="/icon.png" alt="Beautyin.site" className="w-full h-full object-cover" />
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 bg-clip-text text-transparent tracking-tight">
                Beautyin.site
              </h1>
              <div className="px-2 sm:px-2.5 py-1 sm:py-1 rounded-full border border-[#2D19E0]/20 bg-gradient-to-r from-[#2D19E0]/5 to-[#2D19E0]/10 backdrop-blur-sm flex-shrink-0 shadow-sm">
                <span className="text-[9px] sm:text-[10px] font-medium text-[#2D19E0] whitespace-nowrap">Voice Driven Insights</span>
              </div>
            </div>
            
            {/* 메인 헤드라인 */}
            <h2 className="text-5xl sm:text-6xl lg:text-7xl xl:text-8xl font-bold text-gray-900 mb-6 sm:mb-8 leading-[1.1] tracking-tight">
              Truly Understand Your
              <br />
              <span className="bg-gradient-to-r from-[#2D19E0] via-[#4D39F0] to-[#2D19E0] bg-clip-text text-transparent">
                Beauty Customers
              </span>
            </h2>
            
            {/* 서브헤드라인 */}
            <p className="text-lg sm:text-xl lg:text-2xl text-gray-600 mb-8 sm:mb-12 max-w-3xl mx-auto leading-relaxed font-light">
              Capture authentic voice responses from U.S. consumers and turn them into decisive, brand-ready strategies.
            </p>
            
            {/* CTA 버튼 */}
            <div className="flex items-center justify-center">
              <button
                onClick={() => router.push('/signup')}
                className="group relative px-10 sm:px-12 py-4.5 sm:py-5 text-lg sm:text-xl font-semibold text-white rounded-xl overflow-hidden transition-all duration-300 hover:scale-105 active:scale-95 shadow-xl hover:shadow-2xl"
                style={{ 
                  background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                }}
              >
                <span className="relative z-10">Start Trial</span>
                <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </button>
            </div>
          </div>
        </section>

        {/* 파트너/고객사 로고 섹션 (히어로와 How It Works 사이) */}
        <section className="py-10 sm:py-12 lg:py-14 px-4 sm:px-6 lg:px-8 w-full bg-white">
          <style>{`
            @keyframes partner-marquee {
              0% { transform: translateX(0); }
              100% { transform: translateX(-50%); }
            }
            .partner-marquee-track {
              animation: partner-marquee 40s linear infinite;
              will-change: transform;
            }
            .partner-marquee:hover .partner-marquee-track {
              animation-play-state: paused;
            }
            @media (prefers-reduced-motion: reduce) {
              .partner-marquee-track {
                animation: none !important;
                transform: none !important;
              }
            }
          `}</style>

          <div className="mx-auto max-w-6xl w-full">
            <div className="text-center mb-7 sm:mb-9">
              <p className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] text-gray-500 uppercase">
                Trusted by leading beauty brands
              </p>
              {/* 시각적으로는 숨기되, 접근성/검색/의미 전달을 위해 브랜드명은 남김 */}
              <p className="sr-only">
                {partnerLogos.map(p => p.name).join(', ')}
              </p>
            </div>

            <div
              className="partner-marquee relative overflow-hidden"
              style={{
                WebkitMaskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                maskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
              }}
            >
              <div className="partner-marquee-track flex w-max gap-12 sm:gap-14 py-2">
                {partnerMarqueeItems.map((p, idx) => (
                  <PartnerLogo
                    key={`${p.name}-${idx}`}
                    name={p.name}
                    src={p.src}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 비디오 홍보 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #f8f9fa 100%)',
          }}
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 tracking-tight">
                See How It Works
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
                See how leading beauty brands reshape customer insight through voice-driven research.
              </p>
            </div>
            
            {/* 비디오 컨테이너 */}
            <div className="relative max-w-5xl mx-auto">
              <div className="relative aspect-video rounded-2xl overflow-hidden shadow-2xl bg-gray-900">
                <video
                  className="w-full h-full object-cover"
                  src="/introvideo.mp4"
                  controls
                  autoPlay
                  muted
                  loop
                  playsInline
                  title="VOIX How It Works"
                >
                  Your browser does not support the video tag.
                </video>
              </div>
            </div>
          </div>
        </section>

        {/* 설문 제작의 간편함 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden bg-white"
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:5xl font-bold text-gray-900 mb-4 tracking-tight">
                Build Executive-Grade Surveys in Minutes
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
                Intelligent automation crafts professional questionnaires with remarkable precision, tailored to your products.
              </p>
            </div>
            
            {/* 스텝별 설명 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 mb-16">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-[#2D19E0] flex items-center justify-center mx-auto mb-6 shadow-lg">
                  <span className="text-2xl font-bold text-white">1</span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Add Your Product</h3>
                <p className="text-gray-600 leading-relaxed">
                  Provide the product name, image, and description; no complex setup required.
                </p>
                  </div>
              
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-[#2D19E0] flex items-center justify-center mx-auto mb-6 shadow-lg">
                  <span className="text-2xl font-bold text-white">2</span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Intelligent Question Generation</h3>
                <p className="text-gray-600 leading-relaxed">
                  Advanced intelligence produces optimized questions aligned to your product and research objectives with high precision.
                </p>
              </div>

              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-[#2D19E0] flex items-center justify-center mx-auto mb-6 shadow-lg">
                  <span className="text-2xl font-bold text-white">3</span>
                  </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Launch & Collect</h3>
                <p className="text-gray-600 leading-relaxed">
                  Send unique links and immediately begin collecting high-quality voice responses.
                </p>
                </div>
              </div>

            {/* 프로페셔널한 분석 강조 섹션 추가 */}
            <div className="mt-16 p-8 rounded-2xl bg-gradient-to-br from-[#2D19E0]/5 to-[#4D39F0]/5 border border-[#2D19E0]/10">
              <div className="max-w-4xl mx-auto text-center">
                <h3 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-4">
                  Engineered for Executive-Grade Analysis
                </h3>
                <p className="text-lg text-gray-700 leading-relaxed mb-6">
                  Every question is structured to map directly to insight objectives, enabling disciplined analysis and defensible decisions without additional wrangling.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
                  <div className="p-4 bg-white/60 rounded-lg">
                    <div className="text-2xl font-bold text-[#2D19E0] mb-2">Structured Data</div>
                    <p className="text-sm text-gray-600">Automatically organized for immediate analysis</p>
                  </div>
                  <div className="p-4 bg-white/60 rounded-lg">
                    <div className="text-2xl font-bold text-[#2D19E0] mb-2">Purpose-Built Design</div>
                    <p className="text-sm text-gray-600">Question sets aligned to your strategic goals</p>
                  </div>
                  <div className="p-4 bg-white/60 rounded-lg">
                    <div className="text-2xl font-bold text-[#2D19E0] mb-2">Decision-Ready</div>
                    <p className="text-sm text-gray-600">Actionable out of the box; no extra prep required</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 참여자의 간편함 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #f8f9fa 0%, #ffffff 100%)',
          }}
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 tracking-tight">
                Consumers Prefer Voice
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
                No tedious forms; just a natural exchange that wraps in minutes.
              </p>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
              <div className="space-y-6">
                <h3 className="text-2xl sm:text-3xl font-bold text-gray-900">
                  Just Speak Naturally
                </h3>
                <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                  No typing or clicking through choices; customers share thoughts as if speaking to a trusted advisor.
                </p>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Frictionless voice responses</span>
                      <p className="text-gray-600 text-sm">Speak naturally; nothing else required.</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Conversational flow</span>
                      <p className="text-gray-600 text-sm">Adaptive logic shapes the dialogue based on prior answers.</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Fast completion</span>
                      <p className="text-gray-600 text-sm">Most sessions finish in 3–5 minutes.</p>
                    </div>
                  </li>
                </ul>
              </div>
              <div className="relative">
                <VoiceSurveyAnimation />
              </div>
            </div>
          </div>
        </section>

        {/* 보이스 설문의 강점 - 상세한 인사이트 수집 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden bg-white"
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 tracking-tight">
                Voice Captures What Text Can't
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
                Go beyond words; capture conviction, hesitation, and genuine sentiment.
              </p>
            </div>
            
            {/* 핵심 기능 그리드 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 mb-16">
              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Voice Intelligence</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Advanced analysis surfaces emotional nuance, response patterns, and subtle cues that traditional surveys miss.
                </p>
              </div>
              
              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Purchase Intent</h3>
                  <p className="text-gray-600 text-sm leading-relaxed">
                  Identify loyalists and high-intent buyers through natural conversation, not forced checkboxes.
                </p>
            </div>

              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Product Experience</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Capture rich feedback on texture, scent, absorption, and sensitivity through open-ended voice responses.
                </p>
            </div>

              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Real-time Processing</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  An advanced engine delivers instant transcription, sentiment analysis, and structured data extraction as responses arrive.
                </p>
            </div>

              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Adaptive Question Flow</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  An intelligent system generates contextual follow-ups from responses, revealing deeper insight through sophisticated analysis.
                </p>
            </div>

              <div className="p-6 rounded-2xl border border-gray-200 hover:border-[#2D19E0] hover:shadow-lg transition-all duration-300">
                <div className="w-12 h-12 rounded-xl bg-[#2D19E0]/10 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-[#2D19E0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Deep Insights Extraction</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Sophisticated analysis automatically extracts customer intent, satisfaction indicators, expectation patterns, and emotional signals from voice data.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 차별화 강점 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #f8f9fa 100%)',
          }}
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 tracking-tight">
                Why Voice Surveys Are Transformational
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
                Traditional surveys miss the nuance. Voice captures the full signal.
              </p>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
              <div className="space-y-6">
                <h3 className="text-2xl sm:text-3xl font-bold text-gray-900">
                  Beyond Multiple Choice
                </h3>
                <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                  Unlike predefined options, voice captures authentic, unfiltered thinking; every hesitation, emphasis, and emotional nuance is preserved and analyzed.
                </p>
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
                    <svg className="w-5 h-5 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Advanced Voice Processing</span>
                      <p className="text-gray-600 text-sm">Proprietary technology sharpens transcription accuracy through sophisticated pattern recognition and adaptive learning.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
                    <svg className="w-5 h-5 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Purpose-Driven Analysis</span>
                      <p className="text-gray-600 text-sm">Tailored insights for product decisions, message optimization, and portfolio strategy, anchored to your research mandate.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
                    <svg className="w-5 h-5 text-[#2D19E0] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <div>
                      <span className="font-semibold text-gray-900">Evidence-Based Decisions</span>
                      <p className="text-gray-600 text-sm">Structured data and clear signals to back every strategic call with evidence, not intuition.</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="relative">
                <BeyondMultipleChoiceAnimation />
              </div>
            </div>
          </div>
        </section>

        {/* 고객 사례/케이스 스터디 섹션 */}
        <section 
          className="py-16 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-8 w-full relative overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #667eea 0%, #764ba2 50%, #f093fb 100%)',
          }}
        >
          <div className="mx-auto max-w-7xl w-full relative z-10">
            <div className="text-center mb-12 sm:mb-16 lg:mb-20">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-4 tracking-tight">
                Trusted by Beauty Leaders
              </h2>
              <p className="text-lg sm:text-xl text-white/90 max-w-2xl mx-auto">
                See how category leaders uncover insight, validate decisions, and deepen customer connection.
              </p>
            </div>
            
            {/* 케이스 스터디 카드 그리드 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              <div className="group relative rounded-2xl backdrop-blur-xl bg-white/10 p-6 sm:p-8 border border-white/20 hover:border-white/40 transition-all duration-300 hover:-translate-y-2 cursor-pointer">
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  Scaling Customer Feedback
                </h3>
                <p className="text-base text-white/80 leading-relaxed">
                  How a leading skincare brand dramatically increased engagement with voice-driven surveys
                </p>
              </div>
              
              <div className="group relative rounded-2xl backdrop-blur-xl bg-white/10 p-6 sm:p-8 border border-white/20 hover:border-white/40 transition-all duration-300 hover:-translate-y-2 cursor-pointer">
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  Accelerating Product Validation
                </h3>
                <p className="text-base text-white/80 leading-relaxed">
                  How a beauty brand shortened development cycles with real-time voice insight
                </p>
              </div>
                      
              <div className="group relative rounded-2xl backdrop-blur-xl bg-white/10 p-6 sm:p-8 border border-white/20 hover:border-white/40 transition-all duration-300 hover:-translate-y-2 cursor-pointer">
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  Smarter Marketing Strategies
                </h3>
                <p className="text-base text-white/80 leading-relaxed">
                  Turning customer insight into high-converting campaigns
                </p>
              </div>
            </div>
          </div>
        </section>
          
        {/* 최종 CTA 섹션 */}
        <section 
          className="relative py-20 sm:py-24 lg:py-32 px-4 sm:px-6 lg:px-8 w-full overflow-hidden bg-white"
        >
          <div className="relative mx-auto max-w-4xl text-center w-full z-10">
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-gray-900 mb-6 tracking-tight">
              Start Understanding Your
              <br />
              <span className="bg-gradient-to-r from-[#2D19E0] via-[#4D39F0] to-[#2D19E0] bg-clip-text text-transparent">
                Beauty Customers Today
              </span>
            </h2>
            <p className="text-lg sm:text-xl text-gray-600 mb-10 max-w-2xl mx-auto">
              Join the brands already turning authentic voice responses into growth-defining insight.
            </p>
            <div className="flex items-center justify-center">
              <button
                onClick={() => router.push('/signup')}
                className="group relative px-10 sm:px-12 py-4.5 sm:py-5 text-lg sm:text-xl font-semibold text-white rounded-xl overflow-hidden transition-all duration-300 hover:scale-105 active:scale-95 shadow-xl hover:shadow-2xl"
                style={{ 
                  background: 'linear-gradient(135deg, #2D19E0 0%, #4D39F0 100%)',
                }}
              >
                <span className="relative z-10">Start Trial</span>
                <div className="absolute inset-0 bg-gradient-to-r from-[#4D39F0] to-[#2D19E0] opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
