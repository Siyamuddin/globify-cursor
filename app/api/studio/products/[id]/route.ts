import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/products/[id]
 * 제품 상세 정보 조회
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    // 제품 조회
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, name, category, domain, description, image_url, product_link, created_at, updated_at')
      .eq('id', id)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (productError) {
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    // description 파싱
    const parseProductDescription = (description: string | null) => {
      if (!description) {
        return {
          keyBenefits: [],
          ingredients: [],
          targetSkinType: '',
        };
      }

      const keyBenefits: string[] = [];
      const ingredients: string[] = [];
      let targetSkinType = '';

      // Key Benefits 파싱
      const benefitsMatch = description.match(/Key Benefits:\s*(.+?)(?:\n|$)/i);
      if (benefitsMatch) {
        keyBenefits.push(...benefitsMatch[1].split(',').map(b => b.trim()).filter(Boolean));
      }

      // Key Ingredients 파싱
      const ingredientsMatch = description.match(/Key Ingredients:\s*(.+?)(?:\n|$)/i);
      if (ingredientsMatch) {
        ingredients.push(...ingredientsMatch[1].split(',').map(i => i.trim()).filter(Boolean));
      }

      // Target Skin Type 파싱
      const skinTypeMatch = description.match(/Target Skin Type:\s*(.+?)(?:\n|$)/i);
      if (skinTypeMatch) {
        targetSkinType = skinTypeMatch[1].trim();
      }

      return { keyBenefits, ingredients, targetSkinType };
    };

    const { keyBenefits, ingredients, targetSkinType } = parseProductDescription(product.description);

    return NextResponse.json({
      success: true,
      product: {
        ...product,
        keyBenefits,
        ingredients,
        targetSkinType,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/studio/products/[id]
 * 제품 정보 업데이트
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createSupabaseServerClient();
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    // 제품이 해당 브랜드에 속하는지 확인
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, brand_id')
      .eq('id', id)
      .maybeSingle();

    if (productError) {
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (product.brand_id !== brand.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await request.json();
    const { name, category, keyBenefits, ingredients, targetSkinType, imageUrl, productLink } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Product name is required' },
        { status: 400 }
      );
    }

    // 제품 설명 생성
    const productDescription = [
      keyBenefits && keyBenefits.length > 0 && `Key Benefits: ${keyBenefits.filter((b: string) => b.trim()).join(', ')}`,
      ingredients && ingredients.length > 0 && `Key Ingredients: ${ingredients.filter((i: string) => i.trim()).join(', ')}`,
      targetSkinType && `Target Skin Type: ${targetSkinType}`,
    ].filter(Boolean).join('\n');

    // 제품 업데이트
    const { error: updateError } = await supabase
      .from('products')
      .update({
        name: name.trim(),
        category: category || null,
        description: productDescription || null,
        image_url: imageUrl || null,
        product_link: productLink || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) {
      return NextResponse.json(
        { error: 'Failed to update product' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Product updated successfully',
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
