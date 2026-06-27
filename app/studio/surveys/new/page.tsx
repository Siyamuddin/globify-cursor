'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import PageHeader from '@/app/shared/components/PageHeader';
import Input from '@/app/shared/components/Input';
import Select from '@/app/shared/components/Select';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { getAvailableDomains, DEFAULT_DOMAIN } from '@/lib/domains/registry';

export default function NewSurveyPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const [selectedDomain, setSelectedDomain] = useState<string>(DEFAULT_DOMAIN);
  const [selectedObjective, setSelectedObjective] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [products, setProducts] = useState<Array<{ id: string; name: string; category: string | null; domain?: string | null; image_url: string | null }>>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const availableDomains = getAvailableDomains();

  // API에서 제품 목록 가져오기 (최적화: 한 번만 호출)
  useEffect(() => {
    let mounted = true;

    const fetchProducts = async () => {
      try {
        setIsLoadingProducts(true);
        const response = await fetch('/api/studio/products', {
          cache: 'no-store', // 항상 최신 데이터
        });
        const data = await response.json();

        if (!mounted) return;

        if (response.ok && data.success) {
          setProducts(data.products || []);
        } else {
        }
      } catch (error) {
      } finally {
        if (mounted) {
          setIsLoadingProducts(false);
        }
      }
    };

    fetchProducts();

    return () => {
      mounted = false;
    };
  }, []);

  const decisionObjectives = [
    { 
      id: 'product', 
      label: 'Product Decision', 
      description: 'Decide whether to maintain, improve, renew, or discontinue the product' 
    },
    { 
      id: 'message', 
      label: 'Message Decision', 
      description: 'Decide which marketing messages to use or discard' 
    },
    { 
      id: 'portfolio', 
      label: 'Portfolio Decision', 
      description: 'Decide the role of this product within the brand lineup' 
    },
  ];

  const selectedProduct = products.find(p => p.id === selectedProductId);
  
  // Auto-select domain when product is selected
  const effectiveDomain = selectedProduct?.domain || selectedDomain;

  const handleGenerateSurvey = async () => {
    if (!selectedObjective || !selectedProductId) {
      dialog.warning('Please select an objective and a product.', 'Validation Error');
      return;
    }

    setIsGenerating(true);
    
    try {
      // 목적 매핑 (UI의 id를 실제 purpose 값으로 변환)
      const purposeMap: Record<string, string> = {
        'product': 'product_decision',
        'message': 'message_decision',
        'portfolio': 'portfolio_decision',
      };

      const purpose = purposeMap[selectedObjective];
      if (!purpose) {
        throw new Error('Invalid objective selected');
      }

      const response = await fetch('/api/studio/surveys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          productId: selectedProductId,
          purpose: purpose,
          domain: effectiveDomain,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate survey');
      }

      // 설문지 생성 성공
      dialog.success(`Survey "${data.survey.name}" created successfully!`, 'Success');
      
      // React Query 캐시 무효화하여 자동 refetch
      queryClient.invalidateQueries({ queryKey: ['surveys'] });
      router.push('/studio/surveys');
    } catch (error) {
      dialog.error(error instanceof Error ? error.message : 'Failed to generate survey. Please try again.', 'Error');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <>
      <div className="p-8 max-w-[800px] mx-auto animate-fade-in">
          <PageHeader
            title="Create Survey"
            description="Simple survey builder - just select objective and product"
            backHref="/studio/surveys"
            backLabel="Back to Surveys"
          />

          <div className="space-y-6">
            {/* 업종(Domain) 선택 */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Product Category *</h2>
                <p className="text-sm text-slate-500 mb-4">
                  {availableDomains.length === 1 
                    ? 'Currently supporting Beauty/Skincare products' 
                    : 'Select the industry category for this product'}
                </p>
                <div className="space-y-3">
                  {availableDomains.map((domain) => (
                    <label
                      key={domain.value}
                      className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition-all duration-200 ${
                        selectedDomain === domain.value
                          ? 'border-blue-500 bg-blue-50 shadow-sm'
                          : 'border-gray-200 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="domain"
                        value={domain.value}
                        checked={selectedDomain === domain.value}
                        onChange={(e) => setSelectedDomain(e.target.value)}
                        className="mt-1 text-blue-600"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-slate-900">{domain.label}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </Card>

            {/* Decision Objective 선택 */}
            <Card className="animate-slide-in" style={{ animationDelay: '50ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Select Objective *</h2>
                <p className="text-sm text-slate-500 mb-4">Choose one decision objective for this survey</p>
                <div className="space-y-3">
                  {decisionObjectives.map((obj) => (
                    <label
                      key={obj.id}
                      className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition-all duration-200 ${
                        selectedObjective === obj.id
                          ? 'border-blue-500 bg-blue-50 shadow-sm'
                          : 'border-gray-200 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="objective"
                        value={obj.id}
                        checked={selectedObjective === obj.id}
                        onChange={(e) => setSelectedObjective(e.target.value)}
                        className="mt-1 text-blue-600"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-slate-900">{obj.label}</div>
                        <div className="text-sm text-slate-600 mt-1">{obj.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </Card>

            {/* 제품 선택 */}
            <Card className="animate-slide-in" style={{ animationDelay: '150ms' }}>
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-slate-900">Select Product *</h2>
                  <Link href="/studio/products/new">
                    <Button variant="ghost" className="text-sm">+ New Product</Button>
                  </Link>
                </div>
                {isLoadingProducts ? (
                  <div className="text-sm text-slate-500">Loading products...</div>
                ) : products.length === 0 ? (
                  <div className="text-sm text-slate-500">
                    No products found. <Link href="/studio/products/new" className="text-blue-600 hover:text-blue-700">Create one first</Link>.
                  </div>
                ) : (
                  <>
                    <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                      {products.map((product) => (
                        <label
                          key={product.id}
                          className={`flex items-center gap-3 p-3 cursor-pointer transition-all duration-200 border-b border-gray-100 last:border-b-0 ${
                            selectedProductId === product.id
                              ? 'bg-blue-50 border-l-4 border-l-blue-500'
                              : 'hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="product"
                            value={product.id}
                            checked={selectedProductId === product.id}
                            onChange={(e) => setSelectedProductId(e.target.value)}
                            className="text-blue-600"
                          />
                          {product.image_url ? (
                            <div className="flex-shrink-0 w-12 h-12 rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
                              <img
                                src={product.image_url}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center">
                              <span className="text-xs text-gray-400">No Image</span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-slate-900">{product.name}</div>
                            {product.category && (
                              <div className="text-xs text-slate-500">{product.category}</div>
                            )}
                          </div>
                        </label>
                      ))}
                    </div>
                    {selectedProduct && (
                      <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200 animate-fade-in">
                        <div className="flex items-center gap-3">
                          {selectedProduct.image_url && (
                            <div className="flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden bg-white border border-blue-200">
                              <img
                                src={selectedProduct.image_url}
                                alt={selectedProduct.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="flex-1">
                            <div className="text-sm font-medium text-slate-900">
                              Selected: {selectedProduct.name}
                            </div>
                            {selectedProduct.category && (
                              <div className="text-xs text-slate-500 mt-1">
                                {selectedProduct.category}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </Card>

            {/* 생성 버튼 */}
            <div className="flex items-center justify-end gap-3 animate-slide-in" style={{ animationDelay: '250ms' }}>
              <Link href="/studio/surveys">
                <Button variant="ghost">Cancel</Button>
              </Link>
              <Button
                onClick={handleGenerateSurvey}
                disabled={!selectedObjective || !selectedProductId || isGenerating}
                variant="primary"
                className="min-w-[200px]"
              >
                {isGenerating ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Generating...
                  </span>
                ) : (
                  'Generate Survey'
                )}
              </Button>
            </div>

            {/* 안내 */}
            <Card variant="highlight" className="animate-slide-in" style={{ animationDelay: '350ms' }}>
              <div className="p-6">
                <div className="text-sm text-slate-700">
                  <p className="font-medium mb-2">What happens next?</p>
                  <ul className="list-disc list-inside space-y-1 text-slate-600">
                    <li>Questions will be automatically generated based on your objective and product</li>
                    <li>A survey link will be created and copied to your clipboard</li>
                    <li>Share the link to start collecting responses</li>
                    <li>View real-time insights in Overview and detailed analysis in Insights</li>
                  </ul>
                </div>
              </div>
            </Card>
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
