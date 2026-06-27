import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

/**
 * GET /api/studio/reports/[surveyId]
 * Get the latest report for a survey (optionally filtered by purpose)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ surveyId: string }> }
) {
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
        { error: 'Brand not found' },
        { status: 404 }
      );
    }

    const { surveyId } = await params;
    const { searchParams } = new URL(request.url);
    const purpose = searchParams.get('purpose');

    // 설문지 소유권 확인
    const { data: survey, error: surveyError } = await supabase
      .from('surveys')
      .select('id, brand_id, name')
      .eq('id', surveyId)
      .eq('brand_id', brand.id)
      .maybeSingle();

    if (surveyError || !survey) {
      return NextResponse.json(
        { error: 'Survey not found or access denied' },
        { status: 404 }
      );
    }

    // 리포트 조회 (목적 필터링 옵션)
    let query = supabase
      .from('reports')
      .select('*')
      .eq('survey_id', surveyId)
      .order('created_at', { ascending: false });

    if (purpose) {
      query = query.eq('purpose', purpose);
    }

    const { data: reports, error: reportsError } = await query;

    if (reportsError) {
      console.error('[REPORT GET] Error fetching reports:', reportsError);
      return NextResponse.json(
        { error: 'Failed to fetch reports', details: reportsError.message },
        { status: 500 }
      );
    }

    if (!reports || reports.length === 0) {
      return NextResponse.json({
        reports: [],
        message: 'No reports found',
      });
    }

    // 목적별로 그룹화하여 최신 리포트만 반환
    const latestReportsByPurpose: Record<string, any> = {};
    reports.forEach((report: any) => {
      if (!latestReportsByPurpose[report.purpose] || 
          new Date(report.created_at) > new Date(latestReportsByPurpose[report.purpose].created_at)) {
        latestReportsByPurpose[report.purpose] = report;
      }
    });

    const latestReports = Object.values(latestReportsByPurpose);

    return NextResponse.json({
      reports: latestReports.map((r: any) => ({
        id: r.id,
        surveyId: r.survey_id,
        purpose: r.purpose,
        reportContent: r.report_content,
        responseCount: r.response_count,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (error) {
    console.error('[REPORT GET] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch reports', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

