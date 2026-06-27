'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import SurveyShell from '@/components/log/SurveyShell';
import Toast from '@/components/Toast';
import { useToast } from '@/hooks/useToast';

// Confetti Effect Component
function ConfettiEffect() {
  const colors = ['#fce7f3', '#f3e8ff', '#e0e7ff', '#dbeafe', '#e0f2fe', '#7c3aed', '#a855f7', '#3b82f6'];
  const confettiCount = 30;

  useEffect(() => {
    // Add confetti keyframes to document
    const styleId = 'confetti-keyframes';
    if (typeof document !== 'undefined' && !document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = Array.from({ length: confettiCount }).map((_, i) => {
        const angle = (360 / confettiCount) * i;
        const distance = 150 + (i % 10) * 10;
        const radians = (angle * Math.PI) / 180;
        const x = Math.cos(radians) * distance;
        const y = Math.sin(radians) * distance;
        
        return `
          @keyframes confettiExplode${i} {
            0% {
              transform: translate(-50%, -50%) scale(0) rotate(0deg);
              opacity: 0;
            }
            1% {
              opacity: 1;
            }
            50% {
              opacity: 1;
            }
            100% {
              transform: translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1) rotate(720deg);
              opacity: 0;
            }
          }
        `;
      }).join('');
      document.head.appendChild(style);
    }
  }, [confettiCount]);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 1 }}>
      {Array.from({ length: confettiCount }).map((_, i) => {
        const delay = (i * 0.02) + 0.8;
        const duration = 1.5 + (i % 3) * 0.2;
        const color = colors[i % colors.length];
        const size = 8 + (i % 5) * 2;
        const isCircle = i % 2 === 0;
        
        return (
          <div
            key={i}
            className="absolute"
            style={{
              left: '50%',
              top: '50%',
              width: `${size}px`,
              height: `${size}px`,
              backgroundColor: color,
              borderRadius: isCircle ? '50%' : '2px',
              transform: 'translate(-50%, -50%)',
              opacity: 0,
              animation: `confettiExplode${i} ${duration}s ease-out ${delay}s forwards`,
            }}
          />
        );
      })}
    </div>
  );
}

interface Recommendation {
  product_id: string;
  product_name: string;
  reason: string;
  image_url?: string;
  product_link?: string;
}

interface SummaryRecommendations {
  summary: string;
  recommendations: Recommendation[];
}

export default function DonePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params.slug as string;
  const [brandName, setBrandName] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [couponTitle, setCouponTitle] = useState<string | null>(null);
  const [couponExpiresAt, setCouponExpiresAt] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    async function fetchData() {
      if (!slug) {
        return;
      }
      
      let surveyData: any = null;
      
      try {
        setIsLoading(true);
        
        // Extract survey ID from slug
        let partialId: string;
        if (slug.startsWith('survey-')) {
          const surveyIdMatch = slug.match(/^survey-([a-f0-9]{8})/);
          if (!surveyIdMatch) {
            setIsLoading(false);
            return;
          }
          partialId = surveyIdMatch[1];
        } else {
          if (!/^[a-f0-9]{8}$/i.test(slug)) {
            setIsLoading(false);
            return;
          }
          partialId = slug;
        }
        
        // Fetch survey data by partial ID
        const { data: allSurveys, error: surveyError } = await supabase
          .from('surveys')
          .select('id, brand_id, product_id, brands(name)')
          .order('created_at', { ascending: false })
          .limit(100);
        
        if (surveyError) {
          setIsLoading(false);
          return;
        }

        const surveys = (allSurveys || []).filter(s => 
          s.id.substring(0, 8).toLowerCase() === partialId.toLowerCase()
        );

        if (!surveys || surveys.length === 0) {
          setIsLoading(false);
          return;
        }

        surveyData = surveys[0];

        // Set brand name
        const brand = (surveyData as any).brands;
        if (brand?.name) {
          setBrandName(brand.name);
        } else if (surveyData?.brand_id) {
          const { data: brandData } = await supabase
            .from('brands')
            .select('name')
            .eq('id', surveyData.brand_id)
            .single();

          if (brandData?.name) {
            setBrandName(brandData.name);
          }
        }

        // Get sessionId from URL query parameter
        const sessionId = searchParams?.get('sessionId') || undefined;

        // 1. Supabase에서 summary_recommendations 가져오기
        console.log('[DONE PAGE] 🔍 Fetching summary_recommendations for sessionId:', sessionId);
        let summaryData: SummaryRecommendations | null = null;
        
        if (sessionId) {
          const { data: sessionData, error: sessionError } = await supabase
            .from('sessions')
            .select('summary_recommendations, id')
            .eq('session_id', sessionId)
            .maybeSingle();

          console.log('[DONE PAGE] 📊 Session data query result:', {
            hasData: !!sessionData,
            hasError: !!sessionError,
            hasSummaryRecommendations: !!sessionData?.summary_recommendations,
            sessionId: sessionData?.id
          });

          if (sessionError) {
            console.error('[DONE PAGE] ❌ Error fetching session data:', sessionError);
          }

          if (!sessionError && sessionData?.summary_recommendations) {
            const rawData = sessionData.summary_recommendations;
            console.log('[DONE PAGE] 📝 Raw summary_recommendations type:', typeof rawData);
            
            // JSONB 데이터가 이미 파싱되어 있거나 문자열일 수 있음
            if (typeof rawData === 'string') {
              try {
                summaryData = JSON.parse(rawData) as SummaryRecommendations;
                console.log('[DONE PAGE] ✅ Parsed summary from string:', {
                  hasSummary: !!summaryData?.summary,
                  hasRecommendations: !!summaryData?.recommendations,
                  recommendationsCount: summaryData?.recommendations?.length || 0
                });
              } catch (e) {
                console.error('[DONE PAGE] ❌ Failed to parse summary string:', e);
                // 파싱 실패 시 null로 처리
                summaryData = null;
              }
            } else if (rawData && typeof rawData === 'object') {
              // 이미 객체인 경우
              summaryData = rawData as SummaryRecommendations;
              console.log('[DONE PAGE] ✅ Using summary as object:', {
                hasSummary: !!summaryData?.summary,
                hasRecommendations: !!summaryData?.recommendations,
                recommendationsCount: summaryData?.recommendations?.length || 0
              });
            } else {
              console.warn('[DONE PAGE] ⚠️ Unexpected summary_recommendations type:', typeof rawData);
            }
          } else {
            console.warn('[DONE PAGE] ⚠️ No summary_recommendations found in session data');
          }
        } else {
          console.warn('[DONE PAGE] ⚠️ No sessionId provided');
        }

        // 2. summary_recommendations가 없으면 기본 추천 생성
        if (!summaryData) {
          const { data: otherProducts } = await supabase
            .from('products')
            .select('id, name')
            .eq('brand_id', surveyData?.brand_id)
            .neq('id', surveyData?.product_id)
            .limit(3);
          
          const defaultRecommendations = (otherProducts || []).map((p: any) => ({
            product_id: p.id,
            product_name: p.name,
            reason: `This product complements the current product well and can be used together in your skincare routine.`,
          }));
          
          summaryData = {
            summary: 'No survey data available for analysis.',
            recommendations: defaultRecommendations,
          };
        }

        // Set summaryData to state
        if (summaryData) {
          const summaryText = (summaryData.summary && summaryData.summary.trim()) 
            ? summaryData.summary 
            : 'No survey data available for analysis.';
          setSummary(summaryText);
          
          // recommendations가 배열인지 확인
          let finalRecommendations: Recommendation[] = [];
          if (Array.isArray(summaryData.recommendations)) {
            finalRecommendations = summaryData.recommendations;
          } else if (summaryData.recommendations) {
            // 배열이 아닌 경우 빈 배열로 처리
            finalRecommendations = [];
          }
          
          // 빈 배열인 경우 기본 추천 생성
          if (finalRecommendations.length === 0) {
            const { data: otherProducts } = await supabase
              .from('products')
              .select('id, name')
              .eq('brand_id', surveyData?.brand_id)
              .neq('id', surveyData?.product_id)
              .limit(3);
            
            finalRecommendations = (otherProducts || []).map((p: any) => ({
              product_id: p.id,
              product_name: p.name,
              reason: `This product complements the current product well and can be used together in your skincare routine.`,
            }));
          }
          
          setRecommendations(finalRecommendations);

          // Fetch product images and links for recommendations
          if (finalRecommendations.length > 0) {
            const productIds = finalRecommendations.map(r => r.product_id);
            const { data: products } = await supabase
              .from('products')
              .select('id, image_url, product_link')
              .in('id', productIds);

            if (products) {
              const images: Record<string, string> = {};
              const links: Record<string, string> = {};
              products.forEach(p => {
                if (p.image_url) {
                  images[p.id] = p.image_url;
                }
                if (p.product_link) {
                  links[p.id] = p.product_link;
                }
              });
              setProductImages(images);
              
              // Update recommendations with product links
              setRecommendations(prevRecs => 
                prevRecs.map(rec => ({
                  ...rec,
                  product_link: links[rec.product_id] || undefined,
                }))
              );
            }
          }
        }
      } catch (error) {
        // 에러 발생 시 기본 추천 표시
        if (surveyData) {
          try {
            const { data: otherProducts } = await supabase
              .from('products')
              .select('id, name')
              .eq('brand_id', surveyData.brand_id)
              .neq('id', surveyData.product_id)
              .limit(3);
            
            const defaultRecommendations = (otherProducts || []).map((p: any) => ({
              product_id: p.id,
              product_name: p.name,
              reason: `This product complements the current product well and can be used together in your skincare routine.`,
            }));
            
            if (defaultRecommendations.length > 0) {
              setSummary('No survey data available for analysis.');
              setRecommendations(defaultRecommendations);
              
              const productIds = defaultRecommendations.map(r => r.product_id);
              const { data: products } = await supabase
                .from('products')
                .select('id, image_url')
                .in('id', productIds);
              
              if (products) {
                const images: Record<string, string> = {};
                products.forEach(p => {
                  if (p.image_url) {
                    images[p.id] = p.image_url;
                  }
                });
                setProductImages(images);
              }
            }
          } catch (fallbackError) {
            // Silent fail
          }
        }
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [slug, searchParams]);

  // Fetch coupon (already issued in handleCompletion, just fetch)
  useEffect(() => {
    async function fetchCoupon() {
      let sessionId = searchParams?.get('sessionId');
      if (!sessionId) {
        return;
      }
      // Remove leading $ if present (URL encoding issue)
      if (sessionId.startsWith('$')) {
        sessionId = sessionId.substring(1);
      }

      try {
        setCouponLoading(true);
        setCouponError(null);

        // Call coupon issue API (returns existing coupon if already issued)
        const response = await fetch('/api/coupons/issue', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ session_id: sessionId }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          // Don't treat missing coupon as error (may have failed to issue)
          console.warn('[DONE PAGE] Coupon not found or error:', errorData.error);
          setCouponCode(null);
        } else {
          const data = await response.json();
          if (data.success && data.coupon) {
            setCouponCode(data.coupon.coupon_code);
            setCouponTitle(data.coupon.title || null);
            setCouponExpiresAt(data.coupon.expires_at || null);
          }
        }
      } catch (error) {
        console.error('[DONE PAGE] Error fetching coupon:', error);
        setCouponCode(null);
      } finally {
        setCouponLoading(false);
      }
    }

    // Fetch coupon after data loading completes
    if (!isLoading) {
      fetchCoupon();
    }
  }, [isLoading, searchParams]);

  // Copy coupon code function
  const handleCopyCoupon = async () => {
    if (!couponCode) return;

    try {
      await navigator.clipboard.writeText(couponCode);
      toast.showSuccess('Coupon code copied!');
    } catch (error) {
      console.error('Failed to copy coupon code:', error);
      toast.showError('Failed to copy coupon code.');
    }
  };

  return (
    <SurveyShell>
      <div className="flex-1 flex flex-col min-h-screen">
        {/* Fixed top navigation - brand name */}
        {brandName && (
          <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 animate-slide-down-fade-in">
            <div className="max-w-2xl mx-auto">
              <p className="text-sm sm:text-base text-slate-700 font-medium">
                {brandName}
              </p>
            </div>
          </div>
        )}

        {/* Main content - centered, natural ending */}
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-2xl mx-auto">
            <div className="text-center space-y-6">
              {/* Loading state */}
              {isLoading && (
                <div className="animate-fade-in-up" style={{ animationDelay: '0.3s', animationFillMode: 'both' }}>
                  <p className="text-sm sm:text-base text-slate-500">
                    Preparing your personalized recommendations...
                  </p>
                </div>
              )}

              {/* Thank you message - top */}
              {!isLoading && (
                <div className="space-y-3 animate-fade-in-up" style={{ animationDelay: '0.1s', animationFillMode: 'both' }}>
                  <p className="text-2xl sm:text-3xl md:text-4xl text-slate-900 leading-relaxed font-medium">
                    Thank you.
                  </p>
                  <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                    Your feedback has been recorded.
                  </p>
                </div>
              )}

              {/* Summary - in a box (항상 표시) */}
              {!isLoading && (
                <div className="pt-4 animate-fade-in-up" style={{ animationDelay: '0.3s', animationFillMode: 'both' }}>
                  <div className="bg-slate-50 rounded-xl p-6 sm:p-8 text-left border border-slate-200">
                    <h3 className="text-base sm:text-lg font-medium text-slate-900 mb-3">
                      Your Feedback Summary
                    </h3>
                    <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                      {summary || 'No survey data available for analysis.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Coupon Ticket */}
              {!isLoading && couponCode && (
                <div className="pt-4 animate-expand-space relative" style={{ animationDelay: '0.7s', animationFillMode: 'both' }}>
                  {/* Confetti effect */}
                  <ConfettiEffect />
                  <div className="relative max-w-md mx-auto animate-coupon-reveal" style={{ animationDelay: '0.8s', animationFillMode: 'both' }}>
                    {/* Ticket shape with perforated edges and gradient background */}
                    <div 
                      className="relative overflow-hidden rounded-lg"
                      style={{
                        background: 'linear-gradient(135deg, #fce7f3 0%, #f3e8ff 25%, #e0e7ff 50%, #dbeafe 75%, #e0f2fe 100%)',
                      }}
                    >
                        {/* Decorative background elements */}
                        <div className="absolute inset-0 overflow-hidden pointer-events-none">
                          <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-2xl -mr-16 -mt-16"></div>
                          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/20 rounded-full blur-2xl -ml-12 -mb-12"></div>
                        </div>

                        {/* Left perforated edge */}
                        <div 
                          className="absolute top-0 bottom-0 z-10"
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            paddingTop: '8px',
                            paddingBottom: '10px',
                            width: '16px',
                            left: '-1px',
                          }}
                        >
                          {[...Array(5)].map((_, i) => (
                            <div
                              key={`left-${i}`}
                              className="w-3.5 h-3.5 rounded-full bg-white border-2 border-white/50 shadow-sm"
                              style={{
                                marginLeft: '-7px',
                              }}
                            />
                          ))}
                        </div>
                        
                        {/* Right perforated edge */}
                        <div 
                          className="absolute right-0 top-0 bottom-0 z-10"
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            paddingTop: '10px',
                            paddingBottom: '10px',
                            width: '16px',
                            right: '-10px',
                          }}
                        >
                          {[...Array(5)].map((_, i) => (
                            <div
                              key={`right-${i}`}
                              className="w-3.5 h-3.5 rounded-full bg-white border-2 border-white/50 shadow-sm"
                              style={{
                                marginRight: '-7px',
                              }}
                            />
                          ))}
                        </div>

                        {/* Ticket content */}
                        <div className="px-5 py-5 ml-3 mr-3 relative z-0">
                          <div className="space-y-4">
                            {/* Title with gradient text */}
                            <div className="text-center">
                              <p 
                                className="text-base font-bold mb-1"
                                style={{
                                  background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 50%, #3b82f6 100%)',
                                  WebkitBackgroundClip: 'text',
                                  WebkitTextFillColor: 'transparent',
                                  backgroundClip: 'text',
                                }}
                              >
                                {couponTitle || 'Coupon'}
                              </p>
                            </div>

                            {/* Coupon code box with serrated top */}
                            <div className="relative">
                              {/* Serrated top edge */}
                              <div className="absolute -top-2 left-0 right-0 h-4 flex justify-between px-2">
                                {[...Array(12)].map((_, i) => (
                                  <div
                                    key={`serrated-${i}`}
                                    className="w-1 h-2 bg-white rounded-b-full"
                                  />
                                ))}
                              </div>
                              
                              <div className="relative bg-white/90 backdrop-blur-sm rounded-lg px-5 py-4">
                                <div className="flex items-center justify-between gap-3">
                                  <p className="text-xl sm:text-2xl font-mono font-bold tracking-wider flex-1 text-center"
                                     style={{
                                       background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #7c3aed 100%)',
                                       WebkitBackgroundClip: 'text',
                                       WebkitTextFillColor: 'transparent',
                                       backgroundClip: 'text',
                                     }}
                                  >
                                    {couponCode}
                                  </p>
                                  {/* Copy icon */}
                                  <button
                                    onClick={handleCopyCoupon}
                                    className="flex-shrink-0 p-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100/50 transition-all rounded-lg"
                                    aria-label="Copy coupon code"
                                  >
                                    <svg
                                      className="w-5 h-5"
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                                      />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Expires at */}
                            {couponExpiresAt && (
                              <p className="text-xs text-center font-medium"
                                 style={{
                                   color: 'rgba(71, 85, 105, 0.8)',
                                 }}
                              >
                                Valid until: {new Date(couponExpiresAt).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'long',
                                  day: 'numeric'
                                })}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
              )}

              {/* Recommendations - list style (always show, even if empty) */}
              {!isLoading && (
                <div className="pt-4 animate-fade-in-up" style={{ animationDelay: '0.4s', animationFillMode: 'both' }}>
                  <h3 className="text-base sm:text-lg font-medium text-slate-900 mb-4 text-left">
                    Recommended Products for You
                  </h3>
                  {recommendations && recommendations.length > 0 ? (
                    <div className="space-y-3">
                      {recommendations.map((rec, index) => (
                        <div
                          key={rec.product_id || index}
                          onClick={() => {
                            if (rec.product_link) {
                              window.open(rec.product_link, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          className={`bg-white border border-slate-200 rounded-lg p-4 sm:p-5 text-left transition-colors animate-fade-in-up ${
                            rec.product_link 
                              ? 'hover:border-slate-300 hover:shadow-md cursor-pointer' 
                              : 'cursor-default'
                          }`}
                          style={{ 
                            animationDelay: `${0.5 + index * 0.1}s`, 
                            animationFillMode: 'both' 
                          }}
                          role={rec.product_link ? 'button' : undefined}
                          tabIndex={rec.product_link ? 0 : undefined}
                          onKeyDown={(e) => {
                            if (rec.product_link && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              window.open(rec.product_link, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          aria-label={rec.product_link ? `View ${rec.product_name} on brand website` : undefined}
                        >
                          <div className="flex items-start gap-4">
                            {productImages[rec.product_id] && (
                              <div className="flex-shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                                <img
                                  src={productImages[rec.product_id]}
                                  alt={rec.product_name}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <h4 className="text-base sm:text-lg font-medium text-slate-900">
                                  {rec.product_name}
                                </h4>
                                {rec.product_link && (
                                  <svg
                                    className="w-4 h-4 text-slate-400 flex-shrink-0"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                    />
                                  </svg>
                                )}
                              </div>
                              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                                {rec.reason}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 text-center">
                      <p className="text-sm sm:text-base text-slate-500">
                        No recommendations available at this time.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      
      {/* Toast notification */}
      <Toast
        message={toast.toast.message}
        type={toast.toast.type}
        isOpen={toast.toast.isOpen}
        onClose={toast.hideToast}
      />
    </SurveyShell>
  );
}
