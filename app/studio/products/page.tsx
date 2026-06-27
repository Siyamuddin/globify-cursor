'use client';

import { useMemo, useCallback, useState, useRef } from 'react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Badge from '@/app/shared/components/Badge';
import Button from '@/app/shared/components/Button';
import PageHeader from '@/app/shared/components/PageHeader';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import { useProducts, useDeleteProduct } from '@/hooks/useStudioData';
import { useQueryClient } from '@tanstack/react-query';
import { getDomainProfile, DEFAULT_DOMAIN } from '@/lib/domains/registry';

interface Product {
  id: string;
  name: string;
  category: string | null;
  domain?: string | null;
  description: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export default function ProductsPage() {
  const { data, isLoading, error } = useProducts();
  const deleteProduct = useDeleteProduct();
  const dialog = useDialog();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const products: Product[] = data?.products || [];
  const hasError = error && !data?.isEmpty;

  // 카테고리별 개수 계산 및 존재하는 카테고리만 필터링
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: products.length };
    products.forEach(product => {
      if (product.category) {
        counts[product.category] = (counts[product.category] || 0) + 1;
      }
    });
    return counts;
  }, [products]);

  // 존재하는 카테고리만 가져오기 (개수가 0보다 큰 것만)
  const availableCategories = useMemo(() => {
    return Object.keys(categoryCounts)
      .filter(cat => cat !== 'all' && categoryCounts[cat] > 0)
      .sort();
  }, [categoryCounts]);

  // 필터링된 제품 목록
  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') {
      return products;
    }
    return products.filter(product => product.category === selectedCategory);
  }, [products, selectedCategory]);

  // 제품 삭제
  const handleDelete = async (id: string) => {
    dialog.confirm(
      'Are you sure you want to delete this product?',
      async () => {
        try {
          await deleteProduct.mutateAsync(id);
          dialog.success('Product deleted successfully!', 'Success');
        } catch (err: any) {
          dialog.error(err.message || 'Failed to delete product', 'Error');
        }
      },
      'Delete Product'
    );
  };

  // 제품 설명 파싱 (최적화: useMemo)
  const parseProductInfo = useCallback((description: string | null) => {
    if (!description) return { keyBenefits: [], ingredients: [], targetSkinType: '' };
    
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
  }, []);

  // 날짜 포맷팅 (최적화: useMemo)
  const formatDate = useCallback((dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  }, []);

  // CSV 업로드 처리
  const handleCSVUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // CSV 파일인지 확인
    if (!file.name.endsWith('.csv') && !file.type.includes('csv')) {
      dialog.warning('Please upload a CSV file.', 'Invalid File');
      return;
    }

    setIsUploading(true);
    setUploadProgress({ current: 0, total: 0 });

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/studio/products/bulk-upload', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to upload CSV');
      }

      // 성공 메시지
      const successMessage = `Successfully created ${data.created} out of ${data.total} products.${data.failed > 0 ? ` ${data.failed} failed.` : ''}`;
      dialog.success(successMessage, 'Upload Complete');

      // 제품 목록 새로고침
      queryClient.invalidateQueries({ queryKey: ['products'] });

      // 파일 입력 초기화
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error: any) {
      dialog.error(error.message || 'Failed to upload CSV file', 'Upload Error');
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };


  if (isLoading) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 mt-4">Loading products...</p>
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

  if (hasError) {
    return (
      <>
        <div className="p-8 max-w-[1200px] mx-auto">
          <Card className="text-center py-12">
            <p className="text-red-600 mb-4">{error?.message || 'Failed to load products'}</p>
            <Button onClick={() => window.location.reload()} variant="primary">
              Retry
            </Button>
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
      <div className="p-8 max-w-[1200px] mx-auto animate-fade-in">
          <PageHeader
            title="Products"
            description="Manage your products"
            actions={
              <div className="flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleCSVUpload}
                  className="hidden"
                  disabled={isUploading}
                />
                <Button
                  variant="ghost"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="text-sm"
                >
                  {isUploading ? 'Uploading...' : '📁 Upload CSV'}
                </Button>
                <Link href="/studio/products/new">
                  <Button variant="primary">+ New Product</Button>
                </Link>
              </div>
            }
          />

          {/* 카테고리 필터 */}
          {products.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              {/* All 필터 */}
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 border ${
                  selectedCategory === 'all'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                All ({categoryCounts.all || 0})
              </button>
              
              {/* 각 카테고리 필터 */}
              {availableCategories.map(category => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 border ${
                    selectedCategory === category
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                  }`}
                >
                  {category} ({categoryCounts[category] || 0})
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredProducts.map((product, idx) => {
              const { keyBenefits, ingredients, targetSkinType } = parseProductInfo(product.description);
              
              return (
                <Card 
                  key={product.id} 
                  className="hover:shadow-lg transition-all duration-200 animate-slide-in flex flex-col relative"
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {/* Domain badge - top left of card */}
                  {product.domain && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 bg-purple-600 text-white text-xs font-semibold rounded shadow-lg z-10">
                      {getDomainProfile(product.domain).label}
                    </span>
                  )}
                  
                  <div className="p-6 flex flex-col h-full">
                    {/* 제품 이미지 */}
                    {product.image_url && (
                      <div className="mb-4">
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-48 object-cover rounded-lg border border-gray-200"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    {/* 제품 정보 */}
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <h3 className="text-xl font-semibold text-slate-900 flex-1 truncate">
                          {product.name}
                        </h3>
                        {product.category && (
                          <Badge status="active">{product.category}</Badge>
                        )}
                      </div>
                      
                      {(keyBenefits.length > 0 || ingredients.length > 0 || targetSkinType) && (
                        <div className="space-y-3 mb-4">
                          {keyBenefits.length > 0 && (
                            <div>
                              <span className="text-xs font-semibold text-slate-700 block mb-1.5">Key Benefits</span>
                              <div className="flex flex-wrap gap-2">
                                {keyBenefits.map((benefit, bidx) => (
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
                          {ingredients.length > 0 && (
                            <div>
                              <span className="text-xs font-semibold text-slate-700 block mb-1.5">Key Ingredients</span>
                              <div className="flex flex-wrap gap-2">
                                {ingredients.map((ingredient, iidx) => (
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
                          {targetSkinType && (
                            <div>
                              <span className="text-xs font-semibold text-slate-700 block mb-1">Target Skin Type</span>
                              <span className="text-sm text-slate-600">{targetSkinType}</span>
                            </div>
                          )}
                        </div>
                      )}
                      
                      <div className="text-xs text-slate-500 pt-3 border-t border-gray-100">
                        Created: {formatDate(product.created_at)}
                      </div>
                    </div>

                    {/* 액션 버튼 */}
                    <div className="flex items-center gap-2 pt-4 mt-4 border-t border-gray-100">
                      <Link href={`/studio/products/${product.id}`} className="flex-1">
                        <Button variant="primary" className="w-full px-4 py-2 text-sm">
                          Edit
                        </Button>
                      </Link>
                      <Button 
                        variant="ghost" 
                        className="px-4 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => handleDelete(product.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {filteredProducts.length === 0 && products.length > 0 && !hasError && (
            <Card className="text-center py-16 animate-fade-in">
              <div className="max-w-md mx-auto">
                <p className="text-slate-600">No products found in this category.</p>
              </div>
            </Card>
          )}

          {products.length === 0 && !hasError && (
            <Card className="text-center py-16 animate-fade-in">
              <div className="max-w-md mx-auto">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">No products yet</h3>
                <p className="text-slate-600 mb-6 text-sm">
                  Create your first product to start building surveys and collecting customer feedback.
                </p>
                <Link href="/studio/products/new">
                  <Button variant="primary" className="px-6 py-2.5">
                    Create Your First Product
                  </Button>
                </Link>
              </div>
            </Card>
          )}
      </div>
      <Dialog
        isOpen={dialog.isOpen}
        onClose={dialog.closeDialog}
        {...dialog.options}
      />
    </>
  );
}
