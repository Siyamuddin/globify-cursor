'use client';

import { useState } from 'react';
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
import { getAvailableDomains, DEFAULT_DOMAIN, type Domain } from '@/lib/domains/registry';

export default function NewProductPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const [productDomain, setProductDomain] = useState<Domain>(DEFAULT_DOMAIN);
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [productImageUrl, setProductImageUrl] = useState('');
  const [productLink, setProductLink] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [keyBenefits, setKeyBenefits] = useState<string[]>(['']);
  const [ingredients, setIngredients] = useState<string[]>(['']);
  const [targetSkinType, setTargetSkinType] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);

  const categories = [
    'Ampoule', 'Cleanser', 'Cream', 'Essence', 'Eye Cream', 'Mask', 'Oil', 'Serum', 'Sunscreen', 'Toner', 'Other'
  ];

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

  // AI로 제품 정보 자동 추출
  const handleAiExtract = async () => {
    if (!productDescription.trim()) {
      dialog.warning('Please enter product description.', 'Validation Error');
      return;
    }

    setIsAiAnalyzing(true);
    try {
      const response = await fetch('/api/studio/products/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: productDescription,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMessage = data.error || 'AI analysis failed.';
        const details = data.details ? `\n\nDetails: ${data.details}` : '';
        throw new Error(errorMessage + details);
      }

      // 추출된 정보로 필드 채우기
      if (data.keyBenefits && data.keyBenefits.length > 0) {
        setKeyBenefits(data.keyBenefits);
      }
      if (data.ingredients && data.ingredients.length > 0) {
        setIngredients(data.ingredients);
      }
      if (data.targetSkinType) {
        setTargetSkinType(data.targetSkinType);
      }
      
      // 성공 메시지
      dialog.success('AI analysis completed. Please review and modify the extracted information if needed.', 'Analysis Complete');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'AI analysis failed.';
      dialog.error(errorMessage, 'Analysis Error');
    } finally {
      setIsAiAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!productName || !productCategory) {
      dialog.warning('Please fill in product name and category.', 'Validation Error');
      return;
    }

    setIsSaving(true);
    
    try {
      const response = await fetch('/api/studio/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          domain: productDomain,
          name: productName,
          category: productCategory,
          description: '',
          imageUrl: productImageUrl.trim() || undefined,
          productLink: productLink.trim() || undefined,
          keyBenefits: keyBenefits.filter(b => b.trim()),
          ingredients: ingredients.filter(i => i.trim()),
          targetSkinType: targetSkinType.trim() || undefined,
        }),
        cache: 'no-store', // 항상 최신 데이터
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to save product');
      }

      router.push('/studio/products');
    } catch (error) {
      dialog.error(error instanceof Error ? error.message : 'Failed to save product. Please try again.', 'Error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="p-8 max-w-[800px] mx-auto animate-fade-in">
          <PageHeader
            title="New Product"
            description="Add product information for survey generation"
            backHref="/studio/products"
            backLabel="Back to Products"
          />

          <div className="space-y-6">
            {/* Domain Selection */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Product Domain *</h2>
                <p className="text-sm text-slate-500 mb-4">Select the industry category for this product</p>
                <div className="space-y-3">
                  {getAvailableDomains().map((domainOption) => (
                    <label
                      key={domainOption.value}
                      className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition-all duration-200 ${
                        productDomain === domainOption.value
                          ? 'border-blue-500 bg-blue-50 shadow-sm'
                          : 'border-gray-200 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="productDomain"
                        value={domainOption.value}
                        checked={productDomain === domainOption.value}
                        onChange={(e) => setProductDomain(e.target.value as Domain)}
                        className="mt-1 text-blue-600"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-slate-900">{domainOption.label}</div>
                      </div>
                    </label>
                  ))}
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
                    placeholder="e.g., Moisturizing Cream"
                  />
                  <Select
                    label="Category *"
                    options={[
                      { value: '', label: 'Select category' },
                      ...categories.map(cat => ({ value: cat, label: cat }))
                    ]}
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                  />
                  <div>
                    <Input
                      label="Product Image URL"
                      type="url"
                      value={productImageUrl}
                      onChange={(e) => setProductImageUrl(e.target.value)}
                      placeholder="https://example.com/product-image.jpg"
                    />
                    <p className="text-xs text-slate-500 mt-1">Optional: URL to product image</p>
                  </div>
                  <div>
                    <Input
                      label="Product Link"
                      type="url"
                      value={productLink}
                      onChange={(e) => setProductLink(e.target.value)}
                      placeholder="https://brand.com/products/product-name"
                    />
                    <p className="text-xs text-slate-500 mt-1">Optional: Link to product page on your brand website</p>
                  </div>
                </div>
              </div>
            </Card>

            {/* 제품 설명 */}
            <Card className="animate-slide-in" style={{ animationDelay: '100ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Product Description</h2>
                <p className="text-sm text-slate-500 mb-4">Enter detailed product description. AI will automatically extract key information below.</p>
                <div className="space-y-3">
                  <textarea
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    placeholder="e.g., The ampoule contains 1% of salmon PDRN which is the highest content to give multi-functional effect and high-efficacy to resolve fundamental skin concerns..."
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                    rows={6}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleAiExtract}
                    disabled={!productDescription.trim() || isAiAnalyzing}
                    className="text-sm"
                  >
                    {isAiAnalyzing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2 inline-block"></div>
                        Analyzing with AI...
                      </>
                    ) : (
                      'Auto-extract with AI'
                    )}
                  </Button>
                </div>
              </div>
            </Card>

            {/* 제품 강점 */}
            <Card className="animate-slide-in" style={{ animationDelay: '200ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Key Benefits</h2>
                <p className="text-sm text-slate-500 mb-4">Main marketing claims and product strengths</p>
                <div className="space-y-2">
                  {keyBenefits.map((benefit, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={benefit}
                        onChange={(e) => handleBenefitChange(idx, e.target.value)}
                        placeholder={`Benefit ${idx + 1} (e.g., Deep hydration, Anti-aging)`}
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
            <Card className="animate-slide-in" style={{ animationDelay: '300ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Key Ingredients</h2>
                <p className="text-sm text-slate-500 mb-4">Main active ingredients</p>
                <div className="space-y-2">
                  {ingredients.map((ingredient, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={ingredient}
                        onChange={(e) => handleIngredientChange(idx, e.target.value)}
                        placeholder={`Ingredient ${idx + 1} (e.g., Hyaluronic Acid, Retinol)`}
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
            <Card className="animate-slide-in" style={{ animationDelay: '400ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Target Skin Type / Concerns</h2>
                <Input
                  value={targetSkinType}
                  onChange={(e) => setTargetSkinType(e.target.value)}
                  placeholder="e.g., Dry skin, Dehydrated, Anti-aging, Acne-prone"
                />
              </div>
            </Card>

            {/* 저장 버튼 */}
            <div className="flex items-center justify-end gap-3 animate-slide-in" style={{ animationDelay: '500ms' }}>
              <Link href="/studio/products">
                <Button variant="ghost">Cancel</Button>
              </Link>
              <Button
                onClick={handleSave}
                disabled={!productName || !productCategory || isSaving}
                variant="primary"
              >
                {isSaving ? 'Saving...' : 'Save Product'}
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
