'use client';

import { useState, use, useEffect } from 'react';
import Link from 'next/link';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import Input from '@/app/shared/components/Input';
import Select from '@/app/shared/components/Select';
import PageHeader from '@/app/shared/components/PageHeader';
import Dialog from '@/app/shared/components/Dialog';
import { useDialog } from '@/app/shared/hooks/useDialog';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { getDomainProfile, DEFAULT_DOMAIN } from '@/lib/domains/registry';

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  
  const [productDomain, setProductDomain] = useState<string>(DEFAULT_DOMAIN);
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [keyBenefits, setKeyBenefits] = useState<string[]>(['']);
  const [ingredients, setIngredients] = useState<string[]>(['']);
  const [targetSkinType, setTargetSkinType] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [productLink, setProductLink] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // 원본 데이터 저장 (변경 감지용)
  const [originalData, setOriginalData] = useState<{
    name: string;
    category: string;
    domain: string;
    keyBenefits: string[];
    ingredients: string[];
    targetSkinType: string;
    imageUrl: string;
    productLink: string;
  } | null>(null);

  const categories = [
    'Ampoule', 'Cleanser', 'Cream', 'Essence', 'Eye Cream', 'Mask', 'Oil', 'Serum', 'Sunscreen', 'Toner', 'Other'
  ];

  // 제품 데이터 로드
  useEffect(() => {
    async function loadProduct() {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/studio/products/${resolvedParams.id}`);
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Failed to load product');
        }

        const product = data.product;
        setProductDomain(product.domain || DEFAULT_DOMAIN);
        setProductName(product.name || '');
        setProductCategory(product.category || '');
        setKeyBenefits(product.keyBenefits && product.keyBenefits.length > 0 ? product.keyBenefits : ['']);
        setIngredients(product.ingredients && product.ingredients.length > 0 ? product.ingredients : ['']);
        setTargetSkinType(product.targetSkinType || '');
        setImageUrl(product.image_url || '');
        setProductLink(product.product_link || '');

        // 원본 데이터 저장
        setOriginalData({
          name: product.name || '',
          category: product.category || '',
          domain: product.domain || DEFAULT_DOMAIN,
          keyBenefits: product.keyBenefits && product.keyBenefits.length > 0 ? product.keyBenefits : [''],
          ingredients: product.ingredients && product.ingredients.length > 0 ? product.ingredients : [''],
          targetSkinType: product.targetSkinType || '',
          imageUrl: product.image_url || '',
          productLink: product.product_link || '',
        });
      } catch (error: any) {
        dialog.error(error.message || 'Failed to load product', 'Error');
        router.push('/studio/products');
      } finally {
        setIsLoading(false);
      }
    }

    loadProduct();
  }, [resolvedParams.id, router]);

  // 변경사항 감지
  const hasChanges = () => {
    if (!originalData) return false;

    const currentBenefits = keyBenefits.filter(b => b.trim());
    const currentIngredients = ingredients.filter(i => i.trim());
    const originalBenefits = originalData.keyBenefits.filter(b => b.trim());
    const originalIngredients = originalData.ingredients.filter(i => i.trim());

    return (
      productName !== originalData.name ||
      productCategory !== originalData.category ||
      JSON.stringify(currentBenefits.sort()) !== JSON.stringify(originalBenefits.sort()) ||
      JSON.stringify(currentIngredients.sort()) !== JSON.stringify(originalIngredients.sort()) ||
      targetSkinType !== originalData.targetSkinType ||
      imageUrl !== originalData.imageUrl ||
      productLink !== originalData.productLink
    );
  };

  const handleAddBenefit = () => {
    setKeyBenefits([...keyBenefits, '']);
  };

  const handleRemoveBenefit = (index: number) => {
    if (keyBenefits.length > 1) {
      setKeyBenefits(keyBenefits.filter((_, i) => i !== index));
    }
  };

  const handleBenefitChange = (index: number, value: string) => {
    const newBenefits = [...keyBenefits];
    newBenefits[index] = value;
    setKeyBenefits(newBenefits);
  };

  const handleAddIngredient = () => {
    setIngredients([...ingredients, '']);
  };

  const handleRemoveIngredient = (index: number) => {
    if (ingredients.length > 1) {
      setIngredients(ingredients.filter((_, i) => i !== index));
    }
  };

  const handleIngredientChange = (index: number, value: string) => {
    const newIngredients = [...ingredients];
    newIngredients[index] = value;
    setIngredients(newIngredients);
  };

  const handleSave = async () => {
    if (!productName || !productCategory) {
      dialog.warning('Please fill in product name and category.', 'Validation Error');
      return;
    }

    setIsSaving(true);
    
    try {
      const response = await fetch(`/api/studio/products/${resolvedParams.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: productName,
          category: productCategory,
          keyBenefits: keyBenefits.filter(b => b.trim()),
          ingredients: ingredients.filter(i => i.trim()),
          targetSkinType: targetSkinType.trim(),
          imageUrl: imageUrl.trim() || null,
          productLink: productLink.trim() || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update product');
      }

      // React Query 캐시 무효화하여 자동 refetch
      queryClient.invalidateQueries({ queryKey: ['products'] });
      router.push('/studio/products');
    } catch (error: any) {
      dialog.error(error.message || 'Failed to save product. Please try again.', 'Error');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <>
        <div className="p-8 max-w-[800px] mx-auto">
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 mt-4">Loading product...</p>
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

  const domainProfile = getDomainProfile(productDomain);

  return (
    <>
      <div className="p-8 max-w-[800px] mx-auto animate-fade-in">
          <PageHeader
            title="Edit Product"
            description="Update product information"
            backHref="/studio/products"
            backLabel="Back to Products"
          />

          <div className="space-y-6">
            {/* Product Domain (Read-only) */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Product Domain</h2>
                <p className="text-sm text-slate-500 mb-4">The industry category for this product (cannot be changed)</p>
                <div className="flex items-center gap-3 p-4 border border-slate-200 rounded-lg bg-slate-50">
                  <div className="flex-1">
                    <div className="font-medium text-slate-900">{domainProfile.label}</div>
                    <div className="text-sm text-slate-500 mt-1">Domain cannot be modified after creation to maintain data consistency with existing surveys</div>
                  </div>
                  <div className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full">
                    {productDomain}
                  </div>
                </div>
              </div>
            </Card>

            {/* 기본 정보 */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Basic Information *</h2>
                <div className="space-y-4">
                  <Input
                    label="Product Name *"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                  />
                  <Select
                    label="Category *"
                    options={categories.map(cat => ({ value: cat, label: cat }))}
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                  />
                </div>
              </div>
            </Card>

            {/* 제품 강점 */}
            <Card className="animate-slide-in" style={{ animationDelay: '100ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Key Benefits</h2>
                <div className="space-y-2">
                  {keyBenefits.map((benefit, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={benefit}
                        onChange={(e) => handleBenefitChange(idx, e.target.value)}
                        className="flex-1"
                      />
                      {keyBenefits.length > 1 && (
                        <button
                          onClick={() => handleRemoveBenefit(idx)}
                          className="text-red-600 hover:text-red-700 px-3 transition-colors duration-200"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    onClick={handleAddBenefit}
                    className="text-sm text-blue-600 hover:text-blue-700 transition-colors duration-200"
                  >
                    + Add Benefit
                  </button>
                </div>
              </div>
            </Card>

            {/* 주요 성분 */}
            <Card className="animate-slide-in" style={{ animationDelay: '200ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Key Ingredients</h2>
                <div className="space-y-2">
                  {ingredients.map((ingredient, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={ingredient}
                        onChange={(e) => handleIngredientChange(idx, e.target.value)}
                        className="flex-1"
                      />
                      {ingredients.length > 1 && (
                        <button
                          onClick={() => handleRemoveIngredient(idx)}
                          className="text-red-600 hover:text-red-700 px-3 transition-colors duration-200"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    onClick={handleAddIngredient}
                    className="text-sm text-blue-600 hover:text-blue-700 transition-colors duration-200"
                  >
                    + Add Ingredient
                  </button>
                </div>
              </div>
            </Card>

            {/* 타겟 피부 타입 */}
            <Card className="animate-slide-in" style={{ animationDelay: '300ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Target Skin Type / Concerns</h2>
                <Input
                  value={targetSkinType}
                  onChange={(e) => setTargetSkinType(e.target.value)}
                />
              </div>
            </Card>

            {/* 제품 이미지 */}
            <Card className="animate-slide-in" style={{ animationDelay: '300ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Product Image</h2>
                <Input
                  label="Image URL"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/product.jpg"
                />
                {imageUrl && (
                  <div className="mt-4">
                    <p className="text-xs text-slate-500 mb-2">Preview:</p>
                    <img
                      src={imageUrl}
                      alt="Product preview"
                      className="w-32 h-32 object-cover rounded-lg border border-gray-200"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}
              </div>
            </Card>

            {/* 제품 링크 */}
            <Card className="animate-slide-in" style={{ animationDelay: '350ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Product Link</h2>
                <Input
                  label="Product Page URL"
                  value={productLink}
                  onChange={(e) => setProductLink(e.target.value)}
                  placeholder="https://brand.com/products/product-name"
                />
                <p className="text-xs text-slate-500 mt-2">
                  Link to the product page on your brand website. This will be used when users click on recommended products.
                </p>
              </div>
            </Card>

            {/* 저장 버튼 */}
            <div className="flex items-center justify-end gap-3 animate-slide-in" style={{ animationDelay: '400ms' }}>
              <Link href="/studio/products">
                <Button variant="ghost">Cancel</Button>
              </Link>
              <Button
                onClick={handleSave}
                disabled={!productName || !productCategory || isSaving || !hasChanges()}
                variant="primary"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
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
