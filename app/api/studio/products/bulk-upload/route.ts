import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { normalizeDomain, DEFAULT_DOMAIN } from '@/lib/domains/registry';

interface CSVRow {
  product_name: string;
  list_image_url: string;
  ingredients: string;
  domain?: string;
}

/**
 * POST /api/studio/products/bulk-upload
 * CSV 파일을 업로드하여 제품을 일괄 생성
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 브랜드 ID 조회 (없으면 생성)
    let { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id, name')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError) {
      return NextResponse.json(
        { error: 'Failed to lookup brand' },
        { status: 500 }
      );
    }

    if (!brand) {
      const { data: profile } = await supabase
        .from('users')
        .select('brand_name, brand_website, brand_image_url')
        .eq('id', user.id)
        .single();

      const { data: newBrand, error: createError } = await supabase
        .from('brands')
        .insert({
          auth_user_id: user.id,
          name: profile?.brand_name || user.email?.split('@')[0] || 'My Brand',
          logo_url: profile?.brand_image_url || null,
        })
        .select('id, name')
        .single();

      if (createError || !newBrand) {
        return NextResponse.json(
          { error: 'Failed to create brand' },
          { status: 500 }
        );
      }

      brand = newBrand;
    }

    // FormData에서 CSV 파일 가져오기
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'CSV file is required' },
        { status: 400 }
      );
    }

    // CSV 파일 읽기
    const text = await file.text();
    const lines = text.split('\n').filter(line => line.trim());
    
    if (lines.length < 2) {
      return NextResponse.json(
        { error: 'CSV file must have at least a header and one data row' },
        { status: 400 }
      );
    }

    // 헤더 파싱
    const header = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
    const productNameIdx = header.findIndex(h => h.toLowerCase() === 'product_name');
    const imageUrlIdx = header.findIndex(h => h.toLowerCase() === 'list_image_url');
    const ingredientsIdx = header.findIndex(h => h.toLowerCase() === 'ingredients');
    const domainIdx = header.findIndex(h => h.toLowerCase() === 'domain');

    if (productNameIdx === -1 || imageUrlIdx === -1 || ingredientsIdx === -1) {
      return NextResponse.json(
        { error: 'CSV must contain columns: product_name, list_image_url, ingredients (domain is optional)' },
        { status: 400 }
      );
    }

    // 데이터 행 파싱
    const rows: CSVRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      if (values[productNameIdx] && values[productNameIdx].trim()) {
        rows.push({
          product_name: values[productNameIdx],
          list_image_url: values[imageUrlIdx] || '',
          ingredients: values[ingredientsIdx] || '',
          domain: domainIdx !== -1 && values[domainIdx] ? values[domainIdx] : undefined,
        });
      }
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No valid product rows found in CSV' },
        { status: 400 }
      );
    }

    // API 키 확인
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key is not configured' },
        { status: 500 }
      );
    }

    // 각 제품에 대해 GPT API로 정보 추출 및 생성
    const results = [];
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      
      try {
        // GPT API로 제품 정보 추출
        const prompt = `Analyze this skincare/cosmetics product and extract structured information.

Product Name: ${row.product_name}
Ingredients/Description: ${row.ingredients}
Image URL: ${row.list_image_url}

Extract the following information:
1. Category: One of these categories - Ampoule, Cleanser, Cream, Essence, Eye Cream, Mask, Oil, Serum, Sunscreen, Toner, Other
2. Key Benefits: 3-5 main benefits (e.g., "Deep hydration", "Anti-aging", "Brightening")
3. Key Ingredients: 3-7 main active ingredients from the ingredients text
4. Target Skin Type: Target skin types or concerns (e.g., "Dry skin, Sensitive skin", "Anti-aging, Dehydrated")
5. Description: A brief product description (2-3 sentences)

Return ONLY a valid JSON object with this structure:
{
  "category": "Serum",
  "keyBenefits": ["benefit1", "benefit2", ...],
  "ingredients": ["ingredient1", "ingredient2", ...],
  "targetSkinType": "skin type or concerns",
  "description": "brief description"
}

Do not include any other text or explanation.`;

        const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: 'You are a product information extractor for skincare and cosmetics products. Extract structured information from product names, ingredients, and descriptions.',
              },
              {
                role: 'user',
                content: prompt,
              },
            ],
            temperature: 0.3,
            max_tokens: 500,
          }),
        });

        if (!openaiResponse.ok) {
          const errorData = await openaiResponse.json().catch(() => ({}));
          throw new Error(`OpenAI API error: ${errorData.error?.message || 'Unknown error'}`);
        }

        const openaiData = await openaiResponse.json();
        const content = openaiData.choices?.[0]?.message?.content;

        if (!content) {
          throw new Error('No response from AI');
        }

        // JSON 파싱
        let extractedData;
        try {
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          const jsonString = jsonMatch ? jsonMatch[0] : content;
          extractedData = JSON.parse(jsonString);
        } catch (parseError) {
          throw new Error('Failed to parse AI response');
        }

        // 데이터 검증 및 정리
        const category = extractedData.category || 'Other';
        const keyBenefits = Array.isArray(extractedData.keyBenefits)
          ? extractedData.keyBenefits.filter((b: any) => b && typeof b === 'string').map((b: string) => b.trim()).slice(0, 5)
          : [];
        const ingredients = Array.isArray(extractedData.ingredients)
          ? extractedData.ingredients.filter((i: any) => i && typeof i === 'string').map((i: string) => i.trim()).slice(0, 7)
          : [];
        const targetSkinType = typeof extractedData.targetSkinType === 'string'
          ? extractedData.targetSkinType.trim()
          : '';
        const description = typeof extractedData.description === 'string'
          ? extractedData.description.trim()
          : '';

        // 제품 설명 생성
        const productDescription = [
          description && `Description: ${description}`,
          keyBenefits.length > 0 && `Key Benefits: ${keyBenefits.join(', ')}`,
          ingredients.length > 0 && `Key Ingredients: ${ingredients.join(', ')}`,
          targetSkinType && `Target Skin Type: ${targetSkinType}`,
        ].filter(Boolean).join('\n');

        // 제품 생성
        const productDomain = row.domain ? normalizeDomain(row.domain) : DEFAULT_DOMAIN;
        
        const { data: product, error: productError } = await supabase
          .from('products')
          .insert({
            brand_id: brand.id,
            name: row.product_name,
            category: category,
            description: productDescription || null,
            image_url: row.list_image_url || null,
            domain: productDomain,
          })
          .select()
          .single();

        if (productError) {
          // 중복 제품명은 에러로 처리하지 않고 스킵
          if (productError.message.includes('duplicate key') || productError.message.includes('unique constraint')) {
            errors.push({
              row: i + 1,
              product_name: row.product_name,
              error: 'Product with this name already exists',
            });
            continue;
          }
          throw productError;
        }

        results.push({
          row: i + 1,
          product_name: row.product_name,
          product_id: product.id,
          success: true,
        });

        // API 호출 제한을 피하기 위해 약간의 딜레이
        if (i < rows.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error: any) {
        errors.push({
          row: i + 1,
          product_name: row.product_name,
          error: error.message || 'Unknown error',
        });
      }
    }

    return NextResponse.json({
      success: true,
      total: rows.length,
      created: results.length,
      failed: errors.length,
      results,
      errors,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

