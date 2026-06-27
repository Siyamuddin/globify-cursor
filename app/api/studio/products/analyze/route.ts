import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/studio/products/analyze
 * 제품 설명을 분석하여 keyBenefits, ingredients, targetSkinType 추출
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { description } = body;

    if (!description || !description.trim()) {
      return NextResponse.json(
        { error: 'Description is required' },
        { status: 400 }
      );
    }

    // API 키 확인
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key is not configured. Please set OPENAI_API_KEY environment variable.' },
        { status: 500 }
      );
    }

    // GPT API로 제품 정보 추출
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
            content: `You are a product information extractor. Extract key information from product descriptions for skincare/cosmetics products.

Extract the following information:
1. Key Benefits: List 3-5 main benefits or claims (e.g., "Deep hydration", "Anti-aging", "Brightening")
2. Key Ingredients: List 3-7 main active ingredients (e.g., "Hyaluronic Acid", "Salmon PDRN", "Coenzyme Q10")
3. Target Skin Type: Identify target skin types or concerns (e.g., "Dry skin, Sensitive skin", "Anti-aging, Dehydrated")

Return ONLY a valid JSON object with this structure:
{
  "keyBenefits": ["benefit1", "benefit2", ...],
  "ingredients": ["ingredient1", "ingredient2", ...],
  "targetSkinType": "skin type or concerns"
}

Do not include any other text or explanation.`,
          },
          {
            role: 'user',
            content: description,
          },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
    });

    if (!openaiResponse.ok) {
      const errorData = await openaiResponse.json().catch(() => ({}));
      
      // API 키 에러인 경우 더 명확한 메시지
      if (errorData.error?.code === 'invalid_api_key' || errorData.error?.type === 'invalid_request_error') {
        return NextResponse.json(
          { 
            error: 'OpenAI API key is invalid. Please check your OPENAI_API_KEY environment variable. The key should start with "sk-".',
            details: errorData.error?.message 
          },
          { status: 500 }
        );
      }
      
      return NextResponse.json(
        { 
          error: 'Failed to analyze product description',
          details: errorData.error?.message || 'Unknown error'
        },
        { status: 500 }
      );
    }

    const openaiData = await openaiResponse.json();
    const content = openaiData.choices?.[0]?.message?.content;

    if (!content) {
      return NextResponse.json(
        { error: 'No response from AI' },
        { status: 500 }
      );
    }

    // JSON 파싱
    let extractedData;
    try {
      // JSON 코드 블록 제거 (있는 경우)
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      const jsonString = jsonMatch ? jsonMatch[0] : content;
      extractedData = JSON.parse(jsonString);
    } catch (parseError) {
      return NextResponse.json(
        { error: 'Failed to parse AI response' },
        { status: 500 }
      );
    }

    // 데이터 검증 및 정리
    const keyBenefits = Array.isArray(extractedData.keyBenefits)
      ? extractedData.keyBenefits.filter((b: any) => b && typeof b === 'string').map((b: string) => b.trim())
      : [];
    
    const ingredients = Array.isArray(extractedData.ingredients)
      ? extractedData.ingredients.filter((i: any) => i && typeof i === 'string').map((i: string) => i.trim())
      : [];
    
    const targetSkinType = typeof extractedData.targetSkinType === 'string'
      ? extractedData.targetSkinType.trim()
      : '';

    return NextResponse.json({
      success: true,
      keyBenefits: keyBenefits.slice(0, 5), // 최대 5개
      ingredients: ingredients.slice(0, 7), // 최대 7개
      targetSkinType,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

