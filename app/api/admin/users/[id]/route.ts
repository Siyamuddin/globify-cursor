import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const userId = resolvedParams.id;
    const body = await request.json();
    const { role, brand_approval_status } = body;

    const supabase = await createSupabaseServerClient();

    // 현재 사용자 확인
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 권한 확인
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // 역할 변경은 super_admin만 가능
    if (role && profile.role !== 'super_admin') {
      return NextResponse.json({ error: 'Only Super Admins can change user roles' }, { status: 403 });
    }

    // 브랜드 승인 상태 변경은 admin 이상 가능
    if (brand_approval_status && profile.role !== 'admin' && profile.role !== 'super_admin') {
      return NextResponse.json({ error: 'Admin permissions required' }, { status: 403 });
    }

    // 자기 자신의 역할은 변경 불가
    if (role && userId === user.id) {
      return NextResponse.json({ error: 'Cannot change your own role' }, { status: 400 });
    }

    // 업데이트할 필드 준비
    const updateData: any = {
      updated_at: new Date().toISOString(),
    };

    if (role) {
      // 역할 검증
      const validRoles = ['user', 'brand', 'admin', 'super_admin'];
      if (!validRoles.includes(role)) {
        return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
      }
      updateData.role = role;
    }

    if (brand_approval_status) {
      // 승인 상태 검증
      const validStatuses = ['pending', 'approved', 'rejected'];
      if (!validStatuses.includes(brand_approval_status)) {
        return NextResponse.json({ error: 'Invalid approval status' }, { status: 400 });
      }
      updateData.brand_approval_status = brand_approval_status;
    }

    // 사용자 정보 업데이트
    const { error: updateError } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', userId);

    if (updateError) {
      console.error('Error updating user:', updateError);
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error in PUT /api/admin/users/[id]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

