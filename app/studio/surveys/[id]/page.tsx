'use client';

import { useState, use, useEffect, useRef } from 'react';
import Link from 'next/link';
import Button from '@/app/shared/components/Button';
import Card from '@/app/shared/components/Card';
import Input from '@/app/shared/components/Input';
import PageHeader from '@/app/shared/components/PageHeader';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import QRCode from 'qrcode';

export default function SurveyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);

  const [survey, setSurvey] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState('draft');
  const [originalStatus, setOriginalStatus] = useState('draft');
  const [surveyName, setSurveyName] = useState('');
  const [originalName, setOriginalName] = useState('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [isGeneratingQR, setIsGeneratingQR] = useState(false);
  const [displayQRDataUrl, setDisplayQRDataUrl] = useState<string>('');
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const dialog = useDialog();
  
  // Embed 코드 관련 상태
  const [embedCode, setEmbedCode] = useState<string>('');
  const [embedUrl, setEmbedUrl] = useState<string>('');
  const [widgetCode, setWidgetCode] = useState<string>('');
  const [isLoadingEmbed, setIsLoadingEmbed] = useState(false);
  const [showEmbedCode, setShowEmbedCode] = useState(true); // 기본적으로 표시
  const [embedMethod, setEmbedMethod] = useState<'iframe' | 'widget'>('iframe');
  const [showHelpDialog, setShowHelpDialog] = useState(false);
  const [helpContent, setHelpContent] = useState<{ title: string; content: string } | null>(null);
  
  // 질문 수정 관련 상태
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editedQuestionText, setEditedQuestionText] = useState<string>('');
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);

  // Coupon settings state
  const [defaultCouponPrefix, setDefaultCouponPrefix] = useState('');
  const [defaultCouponTitle, setDefaultCouponTitle] = useState('');
  const [defaultCouponExpiresDays, setDefaultCouponExpiresDays] = useState<string>('');
  const [originalCouponPrefix, setOriginalCouponPrefix] = useState('');
  const [originalCouponTitle, setOriginalCouponTitle] = useState('');
  const [originalCouponExpiresDays, setOriginalCouponExpiresDays] = useState<string>('');

  // Survey 데이터 로드
  useEffect(() => {
    const fetchSurvey = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/studio/surveys/${resolvedParams.id}`);
        const data = await response.json();

        if (response.ok && data.success) {
          setSurvey(data.survey);
          setStatus(data.survey.status || 'draft');
          setOriginalStatus(data.survey.status || 'draft');
          setSurveyName(data.survey.name || '');
          setOriginalName(data.survey.name || '');
          setDefaultCouponPrefix(data.survey.default_coupon_prefix || '');
          setDefaultCouponTitle(data.survey.default_coupon_title || '');
          setDefaultCouponExpiresDays(data.survey.default_coupon_expires_days?.toString() || '');
          setOriginalCouponPrefix(data.survey.default_coupon_prefix || '');
          setOriginalCouponTitle(data.survey.default_coupon_title || '');
          setOriginalCouponExpiresDays(data.survey.default_coupon_expires_days?.toString() || '');
        } else {
          dialog.error(data.error || 'Failed to load survey', 'Error');
        }
      } catch (error) {
        dialog.error('Failed to load survey', 'Error');
      } finally {
        setIsLoading(false);
      }
    };

    fetchSurvey();
  }, [resolvedParams.id]);

  // Embed 코드 로드
  useEffect(() => {
    const fetchEmbedCode = async () => {
      if (!survey?.id) return;
      
      try {
        setIsLoadingEmbed(true);
        const response = await fetch(`/api/studio/surveys/${survey.id}/embed`);
        const data = await response.json();
        
        if (response.ok && data.success) {
          setEmbedCode(data.embed.iframeCode);
          setEmbedUrl(data.embed.url);
          setWidgetCode(data.embed.widgetCode);
        }
      } catch (error) {
        console.error('Failed to load embed code:', error);
      } finally {
        setIsLoadingEmbed(false);
      }
    };

    if (survey?.id) {
      fetchEmbedCode();
    }
  }, [survey?.id]);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const response = await fetch(`/api/studio/surveys/${resolvedParams.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: surveyName,
          status,
          default_coupon_prefix: defaultCouponPrefix || null,
          default_coupon_title: defaultCouponTitle || null,
          default_coupon_expires_days: defaultCouponExpiresDays || null,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        dialog.success('Survey saved successfully!', 'Success');
        setOriginalStatus(status);
        setOriginalName(surveyName);
        // 데이터 다시 로드
        const refreshResponse = await fetch(`/api/studio/surveys/${resolvedParams.id}`);
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.success) {
          setSurvey(refreshData.survey);
          setSurveyName(refreshData.survey.name || '');
          setOriginalName(refreshData.survey.name || '');
          setDefaultCouponPrefix(refreshData.survey.default_coupon_prefix || '');
          setDefaultCouponTitle(refreshData.survey.default_coupon_title || '');
          setDefaultCouponExpiresDays(refreshData.survey.default_coupon_expires_days?.toString() || '');
          setOriginalCouponPrefix(refreshData.survey.default_coupon_prefix || '');
          setOriginalCouponTitle(refreshData.survey.default_coupon_title || '');
          setOriginalCouponExpiresDays(refreshData.survey.default_coupon_expires_days?.toString() || '');
        }
      } else {
        throw new Error(data.error || 'Failed to save survey');
      }
    } catch (error: any) {
      dialog.error(error.message || 'Failed to save survey', 'Error');
    } finally {
      setIsSaving(false);
    }
  };

  const surveyUrl = survey?.slug 
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/${survey.slug}`
    : '';

  const hasChanges = status !== originalStatus 
    || surveyName !== originalName
    || defaultCouponPrefix !== originalCouponPrefix
    || defaultCouponTitle !== originalCouponTitle
    || defaultCouponExpiresDays !== originalCouponExpiresDays;

  // 질문 수정 시작
  const handleEditQuestion = (question: any) => {
    setEditingQuestionId(question.id);
    setEditedQuestionText(question.question_text);
  };

  // 질문 수정 취소
  const handleCancelEdit = () => {
    setEditingQuestionId(null);
    setEditedQuestionText('');
  };

  // 질문 수정 저장
  const handleSaveQuestion = async (questionId: string) => {
    if (!editedQuestionText.trim()) {
      dialog.error('Question text cannot be empty', 'Error');
      return;
    }

    try {
      setIsSavingQuestion(true);
      const response = await fetch(`/api/studio/surveys/${resolvedParams.id}/turns/${questionId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question_text: editedQuestionText.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        dialog.success('Question updated successfully!', 'Success');
        setEditingQuestionId(null);
        setEditedQuestionText('');
        
        // 데이터 다시 로드
        const refreshResponse = await fetch(`/api/studio/surveys/${resolvedParams.id}`);
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.success) {
          setSurvey(refreshData.survey);
        }
      } else {
        const errorMessage = data.details 
          ? `${data.error}: ${data.details}`
          : data.error || 'Failed to update question';
        throw new Error(errorMessage);
      }
    } catch (error: any) {
      dialog.error(error.message || 'Failed to update question', 'Error');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  // QR 코드 생성 (로고 및 텍스트 포함)
  useEffect(() => {
    const generateQRCode = async () => {
      if (!surveyUrl || !qrCanvasRef.current) {
        return;
      }

      try {
        setIsGeneratingQR(true);
        
        // 표시용 QR 코드 크기 (박스 크기에 맞춤: 128px = w-32 h-32)
        const displaySize = 128;
        // 다운로드용 QR 코드 크기 (크게)
        const downloadSize = 512;
        
        // 서비스 로고 URL (퍼블릭 폴더의 icon.png 사용)
        const logoUrl = '/icon.png';
        
        // 표시용 QR 코드 생성 (별도 캔버스)
        const displayCanvas = document.createElement('canvas');
        displayCanvas.width = displaySize;
        displayCanvas.height = displaySize;
        await generateQRWithLogo(
          displayCanvas,
          surveyUrl,
          displaySize,
          logoUrl,
          false // 표시용은 작게
        );
        const displayDataUrl = displayCanvas.toDataURL('image/png');
        setDisplayQRDataUrl(displayDataUrl);

        // 다운로드용 QR 코드 생성 (별도 캔버스)
        const downloadCanvas = document.createElement('canvas');
        downloadCanvas.width = downloadSize;
        downloadCanvas.height = downloadSize;
        await generateQRWithLogo(
          downloadCanvas,
          surveyUrl,
          downloadSize,
          logoUrl,
          true // 다운로드용은 크게
        );
        
        const downloadDataUrl = downloadCanvas.toDataURL('image/png');
        setQrCodeDataUrl(downloadDataUrl);
        
        // Canvas에도 표시용 QR 코드 그리기 (fallback)
        if (qrCanvasRef.current) {
          const ctx = qrCanvasRef.current.getContext('2d');
          if (ctx) {
            qrCanvasRef.current.width = displaySize;
            qrCanvasRef.current.height = displaySize;
            const img = new Image();
            img.onload = () => {
              if (ctx && qrCanvasRef.current) {
                ctx.clearRect(0, 0, displaySize, displaySize);
                ctx.drawImage(img, 0, 0, displaySize, displaySize);
              }
            };
            img.src = displayDataUrl;
          }
        }
      } catch (error) {
      } finally {
        setIsGeneratingQR(false);
      }
    };

    // survey와 profile이 모두 준비되었을 때만 실행
    if (survey?.slug && surveyUrl) {
      // 약간의 지연을 두어 DOM이 완전히 렌더링된 후 실행
      const timer = setTimeout(() => {
        generateQRCode();
      }, 100);
      
      return () => clearTimeout(timer);
    }
  }, [survey?.slug, surveyUrl]);

  // QR 코드에 로고와 텍스트 추가하는 함수
  const generateQRWithLogo = async (
    canvas: HTMLCanvasElement,
    url: string,
    size: number,
    logoUrl: string,
    includeText: boolean
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    // Canvas 크기 명시적 설정
    canvas.width = size;
    canvas.height = size;

    // QR 코드 생성 (임시 캔버스)
    const tempCanvas = document.createElement('canvas');
    await QRCode.toCanvas(tempCanvas, url, {
      width: size,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });

    // 메인 캔버스에 QR 코드 그리기
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(tempCanvas, 0, 0, size, size);

    // 로고 이미지 로드 및 그리기
    const logoSize = Math.floor(size * 0.2); // QR 코드 크기의 20%
    const logoX = (size - logoSize) / 2;
    const logoY = includeText ? (size - logoSize) / 2 - 20 : (size - logoSize) / 2;

    // 로고 이미지 로드 시도 (실패해도 QR 코드는 계속 진행)
    const logoImg = new Image();
    const logoLoaded = await new Promise<boolean>((resolve) => {
      logoImg.onload = () => resolve(true);
      logoImg.onerror = () => {
        resolve(false); // 로고 로드 실패해도 계속 진행
      };
      logoImg.src = logoUrl;
    });
    
    // 로고가 성공적으로 로드되었을 때만 그리기
    if (logoLoaded && logoImg.complete && logoImg.naturalWidth > 0) {
      // 로고 배경 (흰색 원)
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(size / 2, logoY + logoSize / 2, logoSize / 2 + 4, 0, Math.PI * 2);
      ctx.fill();

      // 로고 그리기
      ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    }

    // 텍스트 추가 (다운로드용에만)
    if (includeText) {
      ctx.fillStyle = '#000000';
      ctx.font = `bold ${Math.floor(size * 0.04)}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Beautyin.site', size / 2, size - 10);
    }
  };

  // QR 코드 다운로드
  const handleDownloadQR = () => {
    if (!qrCodeDataUrl) return;

    const link = document.createElement('a');
    link.download = `survey-qr-${survey?.slug || survey?.id || 'code'}.png`;
    link.href = qrCodeDataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isLoading) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 mt-4">Loading survey...</p>
          </div>
        </div>
        <Dialog
          isOpen={dialog.isOpen}
          onClose={dialog.closeDialog}
          {...dialog.options}
        />
      </>
    );
  }

  if (!survey) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <Card className="text-center py-12">
            <p className="text-red-600 mb-4">Survey not found</p>
            <Link href="/studio/surveys">
              <Button variant="primary">Back to Surveys</Button>
            </Link>
          </Card>
        </div>
        <Dialog
          isOpen={dialog.isOpen}
          onClose={dialog.closeDialog}
          {...dialog.options}
        />
      </>
    );
  }

  return (
    <>
      <div className="p-8 max-w-[1200px] mx-auto">
          <PageHeader
            title="Survey Details"
            description="Manage your survey"
            backHref="/studio/surveys"
            backLabel="Back to Surveys"
          />

          <div className="space-y-6 mt-6">
            {/* 설문 제목 및 상태 */}
            <Card>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Survey Title
                  </label>
                  <input
                    type="text"
                    value={surveyName}
                    onChange={(e) => setSurveyName(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter survey title"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
            </Card>

            {/* 코어 질문 목록 */}
            {survey?.questions && survey.questions.length > 0 && (
              <Card>
                <div className="p-6">
                  <h2 className="text-lg font-semibold text-slate-900 mb-4">Core Questions</h2>
                  <div className="space-y-3">
                    {survey.questions.map((question: any, index: number) => (
                      <div
                        key={question.id}
                        className="p-4 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-sm font-semibold">
                            {question.turn_number}
                          </div>
                          <div className="flex-1 min-w-0">
                            {editingQuestionId === question.id ? (
                              // 편집 모드
                              <div className="space-y-3">
                                <textarea
                                  value={editedQuestionText}
                                  onChange={(e) => setEditedQuestionText(e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                  rows={3}
                                  placeholder="Enter question text"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleSaveQuestion(question.id)}
                                    disabled={isSavingQuestion || !editedQuestionText.trim()}
                                    className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {isSavingQuestion ? 'Saving...' : 'Save'}
                                  </button>
                                  <button
                                    onClick={handleCancelEdit}
                                    disabled={isSavingQuestion}
                                    className="px-3 py-1.5 bg-gray-200 text-gray-700 text-sm rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              // 읽기 모드
                              <>
                                <p className="text-sm text-slate-900 mb-1">{question.question_text}</p>
                                <div className="flex items-center gap-2 mt-2">
                                  <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-700 rounded">
                                    {question.question_type === 'number' ? 'Numeric' : 'Voice'}
                                  </span>
                                  {question.collection_intent && (
                                    <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded">
                                      {question.collection_intent.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                          {editingQuestionId !== question.id && (
                            <div className="flex-shrink-0">
                              <button
                                onClick={() => handleEditQuestion(question)}
                                className="px-3 py-1.5 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                Edit
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {/* 프로덕트 정보 */}
            {survey?.product && (() => {
              // 프로덕트 설명 파싱
              const parseProductInfo = (description: string | null) => {
                if (!description) return { keyBenefits: [], ingredients: [], targetSkinType: '' };
                
                try {
                  const desc = typeof description === 'string' 
                    ? JSON.parse(description) 
                    : description;
                  return {
                    keyBenefits: desc.keyBenefits || [],
                    ingredients: desc.ingredients || [],
                    targetSkinType: desc.targetSkinType || ''
                  };
                } catch (e) {
                  // JSON 파싱 실패 시 텍스트 파싱 시도
                  const keyBenefits: string[] = [];
                  const ingredients: string[] = [];
                  let targetSkinType = '';

                  const benefitsMatch = description.match(/Key Benefits:\s*(.+)/);
                  if (benefitsMatch) {
                    keyBenefits.push(...benefitsMatch[1].split(',').map(b => b.trim()).filter(Boolean));
                  }

                  const ingredientsMatch = description.match(/Key Ingredients:\s*(.+)/);
                  if (ingredientsMatch) {
                    ingredients.push(...ingredientsMatch[1].split(',').map(i => i.trim()).filter(Boolean));
                  }

                  const skinTypeMatch = description.match(/Target Skin Type:\s*(.+)/);
                  if (skinTypeMatch) {
                    targetSkinType = skinTypeMatch[1].trim();
                  }

                  return { keyBenefits, ingredients, targetSkinType };
                }
              };

              const { keyBenefits, ingredients, targetSkinType } = parseProductInfo(survey.product.description);

              return (
                <Card>
                  <div className="p-6">
                    <h2 className="text-lg font-semibold text-slate-900 mb-4">Product</h2>
                    
                    {/* 제품 정보 - 가로 레이아웃 */}
                    <div className="flex items-start gap-4">
                      {/* 제품 이미지 - 왼쪽 정방형 */}
                      {survey.product.image_url ? (
                        <div className="flex-shrink-0 w-32 h-32 sm:w-40 sm:h-40 rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                          <img
                            src={survey.product.image_url}
                            alt={survey.product.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      ) : (
                        <div className="flex-shrink-0 w-32 h-32 sm:w-40 sm:h-40 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center">
                          <span className="text-xs text-gray-400">No Image</span>
                        </div>
                      )}

                      {/* 제품 기본 정보 - 오른쪽 */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-3">
                          <h3 className="text-xl font-semibold text-slate-900 flex-1">
                            {survey.product.name}
                          </h3>
                          {survey.product.category && (
                            <span className="px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-100 rounded-md whitespace-nowrap">
                              {survey.product.category}
                            </span>
                          )}
                        </div>

                        {/* 상세 정보 */}
                        {(keyBenefits.length > 0 || ingredients.length > 0 || targetSkinType) && (
                          <div className="space-y-4">
                            {/* Key Benefits */}
                            {keyBenefits.length > 0 && (
                              <div>
                                <span className="text-sm font-semibold text-slate-700 block mb-2">Key Benefits</span>
                                <div className="flex flex-wrap gap-2">
                                  {keyBenefits.map((benefit: string, bidx: number) => (
                                    <span 
                                      key={bidx} 
                                      className="text-xs px-2.5 py-1 bg-blue-100 text-blue-700 rounded-md"
                                    >
                                      {benefit}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Key Ingredients */}
                            {ingredients.length > 0 && (
                              <div>
                                <span className="text-sm font-semibold text-slate-700 block mb-2">Key Ingredients</span>
                                <div className="flex flex-wrap gap-2">
                                  {ingredients.map((ingredient: string, iidx: number) => (
                                    <span 
                                      key={iidx} 
                                      className="text-xs px-2.5 py-1 bg-green-100 text-green-700 rounded-md"
                                    >
                                      {ingredient}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Target Skin Type */}
                            {targetSkinType && (
                              <div>
                                <span className="text-sm font-semibold text-slate-700 block mb-1">Target Skin Type</span>
                                <span className="text-sm text-slate-600">{targetSkinType}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })()}

            {/* Coupon Settings */}
            <Card>
              <div className="p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 mb-4">Coupon Settings</h2>
                  <p className="text-sm text-slate-600 mb-4">
                    Set default coupon title, expiration period, and code prefix for coupons issued when users complete this survey.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Input
                      label="Coupon Code Prefix"
                      value={defaultCouponPrefix}
                      onChange={(e) => setDefaultCouponPrefix(e.target.value.toUpperCase())}
                      placeholder="e.g., BRAND"
                      maxLength={10}
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      Prefix for coupon codes (default: brand name)
                    </p>
                  </div>
                  <div>
                    <Input
                      label="Default Coupon Title"
                      value={defaultCouponTitle}
                      onChange={(e) => setDefaultCouponTitle(e.target.value)}
                      placeholder="e.g., 10% Discount"
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      This title will be displayed on the coupon ticket
                    </p>
                  </div>
                  <div>
                    <Input
                      label="Expiration Days"
                      type="number"
                      value={defaultCouponExpiresDays}
                      onChange={(e) => setDefaultCouponExpiresDays(e.target.value)}
                      placeholder="e.g., 30"
                      min="1"
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      Number of days until coupon expires (from issue date)
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* 공유 */}
            <Card>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Share</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      URL
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={surveyUrl}
                        readOnly
                        className="flex-1 px-4 py-2 border border-gray-200 rounded-lg bg-gray-50"
                      />
                      <button
                        onClick={() => {
                          if (surveyUrl) {
                            navigator.clipboard.writeText(surveyUrl);
                            dialog.success('URL copied to clipboard!', 'Copied');
                          }
                        }}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      QR Code
                    </label>
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0">
                        {isGeneratingQR ? (
                          <div className="w-32 h-32 bg-gray-100 rounded-lg flex items-center justify-center border border-gray-200">
                            <div className="inline-block w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                          </div>
                        ) : (
                          <div className="w-32 h-32 bg-white rounded-lg border border-gray-200 p-2 flex items-center justify-center relative overflow-hidden">
                            {displayQRDataUrl ? (
                              <img
                                src={displayQRDataUrl}
                                alt="QR Code"
                                className="w-full h-full object-contain"
                                style={{ imageRendering: 'crisp-edges' }}
                              />
                            ) : (
                              <>
                                <canvas
                                  ref={qrCanvasRef}
                                  className="w-full h-full"
                                  style={{ 
                                    display: 'block',
                                    imageRendering: 'crisp-edges',
                                    maxWidth: '100%',
                                    maxHeight: '100%'
                                  }}
                                />
                                {!displayQRDataUrl && !isGeneratingQR && (
                                  <span className="text-xs text-slate-400 absolute inset-0 flex items-center justify-center pointer-events-none bg-white">No QR Code</span>
                                )}
                              </>
                            )}
                            {isGeneratingQR && (
                              <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-90 pointer-events-none z-10">
                                <div className="inline-block w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="text-xs text-slate-500 mb-3">
                          Scan this QR code to access the survey
                        </p>
                        <Button
                          variant="ghost"
                          onClick={handleDownloadQR}
                          disabled={!qrCodeDataUrl || isGeneratingQR}
                          className="text-sm"
                        >
                          Download QR Code
                        </Button>
                      </div>
                    </div>
                  </div>
                  
                  {/* Embed Code - 두 가지 방식 제공 */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <label className="block text-sm font-medium text-slate-700">
                        Embed & Widget
                      </label>
                      <button
                        onClick={() => setShowEmbedCode(!showEmbedCode)}
                        className="text-xs text-blue-600 hover:text-blue-700"
                      >
                        {showEmbedCode ? 'Hide' : 'Show'} Embed Options
                      </button>
                    </div>
                    {showEmbedCode && (
                      <div className="space-y-4">
                        {isLoadingEmbed ? (
                          <div className="flex items-center justify-center py-8 border border-gray-200 rounded-lg bg-gray-50">
                            <div className="inline-block w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                          </div>
                        ) : (
                          <>
                            {/* 방식 선택 탭 */}
                            <div className="flex gap-2 border-b border-gray-200">
                              <button
                                onClick={() => setEmbedMethod('iframe')}
                                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                                  embedMethod === 'iframe'
                                    ? 'border-blue-600 text-blue-600'
                                    : 'border-transparent text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                iframe Embed
                              </button>
                              <button
                                onClick={() => setEmbedMethod('widget')}
                                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                                  embedMethod === 'widget'
                                    ? 'border-blue-600 text-blue-600'
                                    : 'border-transparent text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                JavaScript Widget
                              </button>
                            </div>

                            {/* iframe 방식 */}
                            {embedMethod === 'iframe' && (
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <label className="block text-xs font-medium text-slate-600">
                                    iframe Code (이메일/웹사이트에 삽입)
                                  </label>
                                  <button
                                    onClick={() => {
                                      setHelpContent({
                                        title: 'iframe Embed 사용법',
                                        content: `iframe 방식은 이메일이나 웹사이트에 설문을 직접 삽입하는 방법입니다.

📧 이메일 사용:
1. 이메일 클라이언트에서 HTML 편집 모드로 전환
2. 위의 iframe 코드를 복사하여 붙여넣기
3. 일부 이메일 클라이언트는 iframe을 지원하지 않을 수 있습니다

🌐 웹사이트 사용:
1. 웹사이트 HTML 편집기에서 원하는 위치 선택
2. 위의 iframe 코드를 복사하여 붙여넣기
3. 높이(height)는 필요에 따라 조정 가능합니다

💡 장점:
- 간단하고 빠른 설정
- 별도 스크립트 불필요
- 대부분의 환경에서 작동`
                                      });
                                      setShowHelpDialog(true);
                                    }}
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
                                  >
                                    <span>사용법 보기</span>
                                  </button>
                                </div>
                                <div className="relative">
                                  <textarea
                                    value={embedCode}
                                    readOnly
                                    rows={6}
                                    className="w-full px-3 py-2 text-xs font-mono border border-gray-200 rounded-lg bg-gray-50 resize-none"
                                    onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                                  />
                                  <button
                                    onClick={() => {
                                      if (embedCode) {
                                        navigator.clipboard.writeText(embedCode);
                                        dialog.success('iframe 코드가 복사되었습니다!', 'Copied');
                                      }
                                    }}
                                    className="absolute top-2 right-2 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                  >
                                    Copy
                                  </button>
                                </div>
                                <p className="text-xs text-slate-500">
                                  이 코드를 이메일 HTML이나 웹사이트에 붙여넣으세요.
                                </p>
                              </div>
                            )}

                            {/* Widget 방식 */}
                            {embedMethod === 'widget' && (
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <label className="block text-xs font-medium text-slate-600">
                                    JavaScript Widget Code
                                  </label>
                                  <button
                                    onClick={() => {
                                      setHelpContent({
                                        title: 'JavaScript Widget 사용법',
                                        content: `JavaScript Widget은 더 유연한 커스터마이징과 이벤트 핸들링이 가능한 방식입니다.

📝 기본 사용법:
1. 위의 Widget 코드를 복사
2. 웹사이트 HTML의 <body> 태그 안에 붙여넣기
3. #survey-container 요소가 자동으로 생성됩니다

⚙️ 커스터마이징:
- theme: 'light' 또는 'dark' 설정 가능
- height: 높이 조정 (예: '800px')
- container: 다른 요소 ID 지정 가능
- baseUrl: 서버 URL 명시 (선택사항)

🎯 이벤트 핸들링:
onComplete 콜백으로 설문 완료 후 액션 실행 가능

예시:
SurveyVoice.init({
  surveySlug: 'survey-abc12345',
  container: '#survey-container',
  theme: 'light',
  height: '600px',
  onComplete: function(data) {
    console.log('설문 완료!', data);
  }
});

💡 장점:
- 완전한 커스터마이징 가능
- 설문 완료 후 자동 액션 실행
- 모바일 반응형 자동 지원
- iframe으로 격리되어 안전`
                                      });
                                      setShowHelpDialog(true);
                                    }}
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
                                  >
                                    <span>사용법 보기</span>
                                  </button>
                                </div>
                                <div className="relative">
                                  <textarea
                                    value={widgetCode}
                                    readOnly
                                    rows={8}
                                    className="w-full px-3 py-2 text-xs font-mono border border-gray-200 rounded-lg bg-gray-50 resize-none"
                                    onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                                  />
                                  <button
                                    onClick={() => {
                                      if (widgetCode) {
                                        navigator.clipboard.writeText(widgetCode);
                                        dialog.success('Widget 코드가 복사되었습니다!', 'Copied');
                                      }
                                    }}
                                    className="absolute top-2 right-2 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                  >
                                    Copy
                                  </button>
                                </div>
                                <p className="text-xs text-slate-500">
                                  이 코드를 웹사이트 HTML에 붙여넣으세요. 이메일에서는 사용할 수 없습니다.
                                </p>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* 통계 */}
            <Card>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Stats</h2>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Questions</p>
                    <p className="text-2xl font-semibold text-slate-900">{survey.questionCount || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Responses</p>
                    <p className="text-2xl font-semibold text-slate-900">{survey.responseCount || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Estimated Time</p>
                    <p className="text-2xl font-semibold text-slate-900">
                      {survey.estimated_time ? `${Math.floor(survey.estimated_time / 60)}m ${survey.estimated_time % 60}s` : 'N/A'}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* 액션 버튼 */}
            <div className="flex items-center justify-end gap-3">
              <Button
                variant="primary"
                onClick={handleSave}
                disabled={isSaving || !hasChanges}
              >
                {isSaving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
      </div>
      <Dialog
        isOpen={dialog.isOpen}
        onClose={dialog.closeDialog}
        {...dialog.options}
      />
      {/* 도움말 Dialog */}
      <Dialog
        isOpen={showHelpDialog}
        onClose={() => setShowHelpDialog(false)}
        title={helpContent?.title || '사용법 안내'}
        message={helpContent?.content || ''}
        type="info"
        confirmText="확인"
      />
    </>
  );
}

