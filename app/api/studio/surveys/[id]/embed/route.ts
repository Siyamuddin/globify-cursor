import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/surveys/[id]/embed
 * Embed 코드 생성 API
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

    // 브랜드 ID 조회
    const { data: brand, error: brandError } = await supabase
      .from('brands')
      .select('id')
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
      .select('id, status')
      .eq('id', id)
      .eq('brand_id', brand.id)
      .single();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found' },
        { status: 404 }
      );
    }

    // Slug 생성
    const slug = `survey-${id.substring(0, 8)}`;
    
    // Base URL 가져오기
    // 우선순위: 환경 변수 > Vercel URL > 요청 Origin > 기본값 (beautyin.site)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
                    request.headers.get('origin') ||
                    'https://beautyin.site';

    const embedUrl = `${baseUrl}/embed/${slug}`;
    const surveyUrl = `${baseUrl}/${slug}`;

    // Embed 코드 생성
    const embedCode = `<iframe 
  src="${embedUrl}" 
  width="100%" 
  height="600px" 
  frameborder="0"
  style="border-radius: 8px; border: 1px solid #e5e7eb;"
  allow="microphone; autoplay"
  title="Voice Survey">
</iframe>`;

    // JavaScript Widget 코드
    const widgetCode = `<script src="${baseUrl}/survey-widget.js"></script>
<script>
  SurveyVoice.init({
    surveySlug: '${slug}',
    container: '#survey-container',
    theme: 'light',
    height: '600px',
    baseUrl: '${baseUrl}'
  });
</script>
<div id="survey-container"></div>`;

    return NextResponse.json({
      success: true,
      embed: {
        url: embedUrl,
        surveyUrl: surveyUrl,
        slug: slug,
        iframeCode: embedCode,
        widgetCode: widgetCode,
        estimatedHeight: 600,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

