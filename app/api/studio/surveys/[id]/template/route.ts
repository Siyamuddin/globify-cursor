import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { replaceTemplateVariables, getDefaultEmailTemplate, getDefaultSMSTemplate, getAvailableVariables } from '@/lib/utils/emailTemplate';

/**
 * POST /api/studio/surveys/[id]/template
 * 템플릿 변수를 치환하여 최종 메시지 생성
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { id } = await params;
    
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
      .select('id, name')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    // Survey 조회
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select(`
        id,
        name,
        estimated_time,
        product_id,
        products(name)
      `)
      .eq('id', id)
      .eq('brand_id', brand.id)
      .single();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const { template, variables, type = 'email' } = body;

    if (!template) {
      return NextResponse.json(
        { error: 'Template is required' },
        { status: 400 }
      );
    }

    // Slug 생성
    const slug = `survey-${id.substring(0, 8)}`;
    
    // Base URL 가져오기
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 
                    (request.headers.get('origin') || 'https://your-app.com');

    const surveyUrl = `${baseUrl}/${slug}`;

    // 기본 변수 설정
    const defaultVariables = {
      survey_url: surveyUrl,
      survey_name: survey.name || '',
      brand_name: brand.name || '',
      estimated_time: survey.estimated_time ? Math.ceil(survey.estimated_time / 60) : 5,
      product_name: (survey.products as any)?.name || '',
      ...variables, // 사용자 제공 변수로 덮어쓰기
    };

    // 템플릿 변수 치환
    const processedMessage = replaceTemplateVariables(template, defaultVariables);

    return NextResponse.json({
      success: true,
      message: processedMessage,
      variables: defaultVariables,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/studio/surveys/[id]/template
 * 기본 템플릿 및 사용 가능한 변수 목록 반환
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { id } = await params;
    
    // 인증 확인
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'email';
    const language = (searchParams.get('language') as 'ko' | 'en') || 'ko';

    // 기본 템플릿 가져오기
    const defaultTemplate = type === 'sms' 
      ? getDefaultSMSTemplate(language)
      : getDefaultEmailTemplate(language);

    // 사용 가능한 변수 목록
    const availableVariables = getAvailableVariables();

    return NextResponse.json({
      success: true,
      template: defaultTemplate,
      availableVariables,
      type,
      language,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

