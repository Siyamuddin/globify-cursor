import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/products
 * 현재 브랜드의 제품 목록 조회
 */
export async function GET(request: NextRequest) {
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

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { 
          success: true,
          products: [],
          isEmpty: true,
          message: 'No products yet. Create your first product to get started.'
        },
        { status: 200 }
      );
    }

    // 제품 목록 조회
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, category, domain, description, image_url, created_at, updated_at')
      .eq('brand_id', brand.id)
      .order('created_at', { ascending: false });

    if (productsError) {
      return NextResponse.json(
        { error: 'Failed to fetch products' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      products: products || [],
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/studio/products
 * 새 제품 생성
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

    const body = await request.json();
    const { domain, name, category, description, keyBenefits, ingredients, targetSkinType, imageUrl, productLink } = body;

    if (!name || !category) {
      return NextResponse.json(
        { error: 'Product name and category are required' },
        { status: 400 }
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

    // 브랜드가 없으면 생성
    if (!brand) {
      // 사용자 프로필에서 브랜드 정보 가져오기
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
          { error: 'Failed to create brand. Please contact support.' },
          { status: 500 }
        );
      }

      brand = newBrand;
    }

    // 제품 설명 생성 (keyBenefits, ingredients, targetSkinType 포함)
    const productDescription = [
      description && `Description: ${description}`,
      keyBenefits && keyBenefits.length > 0 && `Key Benefits: ${keyBenefits.filter((b: string) => b.trim()).join(', ')}`,
      ingredients && ingredients.length > 0 && `Key Ingredients: ${ingredients.filter((i: string) => i.trim()).join(', ')}`,
      targetSkinType && `Target Skin Type: ${targetSkinType}`,
    ].filter(Boolean).join('\n');

    // 제품 생성
    const { data: product, error: productError } = await supabase
      .from('products')
      .insert({
        brand_id: brand.id,
        domain: domain || 'beauty',
        name,
        category,
        description: productDescription || null,
        image_url: imageUrl || null,
        product_link: productLink || null,
      })
      .select()
      .single();

    if (productError) {
      
      // 중복 제품명 에러 처리
      if (productError.message.includes('duplicate key') || productError.message.includes('unique constraint')) {
        return NextResponse.json(
          { error: 'A product with this name already exists' },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: 'Failed to create product' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      product: {
        id: product.id,
        name: product.name,
        category: product.category,
        description: product.description,
        imageUrl: product.image_url,
        keyBenefits: keyBenefits || [],
        ingredients: ingredients || [],
        targetSkinType: targetSkinType || '',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

