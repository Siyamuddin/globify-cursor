import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * POST /api/gemini/generate-summary-recommendations
 * 설문 내용을 기반으로 요약 및 제품 추천 생성
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { transcript, productId, brandId } = body;

    // transcript가 없어도 기본 추천은 가능 (productId와 brandId만 있으면 됨)
    if (!brandId) {
      return NextResponse.json(
        { error: 'brandId is required' },
        { status: 400 }
      );
    }

    const hasTranscript = transcript && transcript.trim() !== '';

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY or GOOGLE_AI_API_KEY not configured' },
        { status: 500 }
      );
    }

    // Supabase에서 브랜드의 모든 제품 가져오기 (현재 제품 제외)
    const supabase = supabaseServer;
    const { data: allProducts, error: productsError } = await supabase
      .from('products')
      .select('id, name, description, category, image_url, product_link')
      .eq('brand_id', brandId);

    if (productsError) {
      return NextResponse.json(
        { error: 'Failed to fetch products' },
        { status: 500 }
      );
    }

    // 현재 제품 제외
    const otherProducts = (allProducts || []).filter(p => p.id !== productId);

    // 제품 description 파싱 함수 (keyBenefits, ingredients, targetSkinType 추출)
    const parseProductDescription = (description: string | null) => {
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
    };

    // 현재 제품 정보 가져오기 및 파싱
    let currentProduct = null;
    let currentProductDetails = null;
    if (productId) {
      const { data: currentProductData } = await supabase
        .from('products')
        .select('id, name, description, category')
        .eq('id', productId)
        .single();
      currentProduct = currentProductData;
      if (currentProduct?.description) {
        currentProductDetails = parseProductDescription(currentProduct.description);
      }
    }

    // 브랜드 제품 목록 상세 포맷팅 (모든 정보 포함)
    const productsList = otherProducts.length > 0
      ? otherProducts.map((p: any) => {
          const details = parseProductDescription(p.description);
          return `- ${p.name} (ID: ${p.id})
  Category: ${p.category || 'Other'}
  Key Benefits: ${details.keyBenefits.join(', ') || 'Not specified'}
  Key Ingredients: ${details.ingredients.join(', ') || 'Not specified'}
  Target Skin Type: ${details.targetSkinType || 'Not specified'}
  Full Description: ${p.description || 'No description'}`;
        }).join('\n\n')
      : 'No other products available';

    // 현재 제품 상세 정보 포맷팅
    const currentProductInfo = currentProduct && currentProductDetails
      ? `Current Product: ${currentProduct.name}
Category: ${currentProduct.category || 'Other'}
Key Benefits: ${currentProductDetails.keyBenefits.join(', ') || 'Not specified'}
Key Ingredients: ${currentProductDetails.ingredients.join(', ') || 'Not specified'}
Target Skin Type: ${currentProductDetails.targetSkinType || 'Not specified'}
Full Description: ${currentProduct.description || ''}`
      : currentProduct
      ? `Current Product: ${currentProduct.name} (Category: ${currentProduct.category || 'Other'})\n${currentProduct.description || ''}`
      : '';

    let prompt = '';
    
    if (hasTranscript) {
      // 설문 데이터가 있는 경우: 개인화된 추천
      prompt = `You are a skincare product recommendation assistant. Based on the user's survey feedback, generate:
1. A brief summary (1-2 sentences) of the user's experience and concerns from their perspective
2. Product recommendations (MINIMUM 1, MAXIMUM 4 products) from the available brand products

CRITICAL RECOMMENDATION LOGIC:
- Analyze the user's satisfaction/dissatisfaction, concerns, and feedback from the survey transcript
- Consider ALL product information: category, key benefits, key ingredients, target skin type, and full description
- If user is SATISFIED: Recommend complementary products that work well together (similar category, compatible ingredients, similar benefits)
- If user is DISSATISFIED or has CONCERNS: Recommend products that address their specific concerns (different ingredients, different benefits, suitable for their skin type/concerns)
- Consider user's skin type and skin concerns from the survey transcript
- Match products based on: ingredients compatibility, benefit alignment, skin type suitability, category relevance
- Prioritize products that best match the user's needs, concerns, and satisfaction level
- Return MINIMUM 1 product, MAXIMUM 4 products

IMPORTANT GUIDELINES:
- The summary should be from the user's perspective, focusing on their concerns, satisfaction level, and experience
- Only recommend products from the available brand products list
- Provide specific, detailed reasons for each recommendation based on:
  * User's feedback (satisfaction/dissatisfaction)
  * User's concerns mentioned in the survey
  * Product's key benefits matching user's needs
  * Product's ingredients addressing user's skin concerns
  * Product's target skin type matching user's profile
  * Product category and formulation compatibility
- Return ONLY a valid JSON object with this exact structure:

{
  "summary": "Brief 1-2 sentence summary from user's perspective",
  "recommendations": [
    {
      "product_id": "uuid",
      "product_name": "Product Name",
      "reason": "Specific reason why this product is recommended based on user's feedback"
    }
  ]
}

${currentProductInfo}

Available Brand Products:
${productsList}

Survey Transcript:
${transcript}

Return ONLY the JSON object, no other text.`;
    } else {
      // 설문 데이터가 없는 경우: 기본 추천 (현재 제품과 함께 쓰기 좋은 제품)
      prompt = `You are a skincare product recommendation assistant. The user has not completed the survey yet, so recommend complementary products that work well with the current product.

TASK:
1. Summary: Return "No survey data available for analysis."
2. Product recommendations (MINIMUM 1, MAXIMUM 4 products) from the available brand products that complement the current product

CRITICAL RECOMMENDATION LOGIC:
- Recommend products that work well TOGETHER with the current product
- Consider product compatibility: similar category, compatible ingredients, complementary benefits
- Look for products that enhance or complete the current product's benefits
- Consider the current product's category, key benefits, and key ingredients
- Match products based on: category compatibility, ingredient synergy, benefit complementarity
- Return MINIMUM 1 product, MAXIMUM 4 products

IMPORTANT GUIDELINES:
- Only recommend products from the available brand products list
- Provide specific, detailed reasons for each recommendation based on:
  * How the product complements the current product
  * Category compatibility (e.g., serum + cream, cleanser + toner)
  * Ingredient synergy (compatible ingredients that work well together)
  * Benefit complementarity (products that enhance each other's effects)
- Return ONLY a valid JSON object with this exact structure:

{
  "summary": "No survey data available for analysis.",
  "recommendations": [
    {
      "product_id": "uuid",
      "product_name": "Product Name",
      "reason": "Specific reason why this product complements the current product well"
    }
  ]
}

${currentProductInfo}

Available Brand Products:
${productsList}

Return ONLY the JSON object, no other text.`;
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{ text: prompt }],
          }],
          generationConfig: {
            temperature: 0.5, // 더 정확한 추천을 위해 낮춤
            maxOutputTokens: 800, // 더 많은 제품 정보를 위해 증가
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `Gemini API failed: ${errorText}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    let result: any = {};
    try {
      result = JSON.parse(responseText);
    } catch (e) {
      // JSON 파싱 실패 시 기본값 반환
      result = {
        summary: hasTranscript ? "Thank you for your feedback. We appreciate your time." : "No survey data available for analysis.",
        recommendations: []
      };
    }
    
    // recommendations가 없거나 빈 배열인 경우 기본 추천 생성
    if (!result.recommendations || result.recommendations.length === 0) {
      if (otherProducts.length > 0) {
        const complementaryProducts = otherProducts.slice(0, 3).map((p: any) => ({
          product_id: p.id,
          product_name: p.name,
          reason: `This product complements ${currentProduct?.name || 'the current product'} well and can be used together in your skincare routine.`,
          product_link: p.product_link || null,
        }));
        result.recommendations = complementaryProducts;
      }
    }

    // 추천 제품 수 제한 (최대 4개)
    if (result.recommendations && result.recommendations.length > 4) {
      result.recommendations = result.recommendations.slice(0, 4);
    }

    // 제품 링크 매핑 (Gemini 응답에 product_link가 없으므로 제품 정보에서 추가)
    const productMap = new Map(otherProducts.map((p: any) => [p.id, p]));
    const recommendationsWithLinks = (result.recommendations || []).map((rec: any) => {
      const product = productMap.get(rec.product_id);
      return {
        ...rec,
        product_link: product?.product_link || null,
      };
    });

    return NextResponse.json({
      summary: result.summary || (hasTranscript ? "Thank you for your feedback. We appreciate your time." : "No survey data available for analysis."),
      recommendations: recommendationsWithLinks,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server error occurred' },
      { status: 500 }
    );
  }
}


