import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server-api';
import { createClient } from '@supabase/supabase-js';

/**
 * POST /api/studio/settings/upload-image
 * 브랜드 이미지 파일 업로드
 */
export async function POST(request: NextRequest) {
  try {
    // 인증 확인 (서버 클라이언트 사용)
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Storage 업로드를 위한 서비스 역할 클라이언트
    const storageClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // 파일 타입 검증
    if (!file.type.startsWith('image/')) {
      return NextResponse.json(
        { error: 'File must be an image' },
        { status: 400 }
      );
    }

    // 파일 크기 제한 (5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size must be less than 5MB' },
        { status: 400 }
      );
    }

    // 버킷이 없으면 생성 (서비스 역할로)
    const { data: buckets } = await storageClient.storage.listBuckets();
    const brandAssetsBucket = buckets?.find(b => b.id === 'brand-assets');
    
    if (!brandAssetsBucket) {
      // 버킷 생성 (서비스 역할로만 가능)
      const { error: createError } = await storageClient.storage.createBucket('brand-assets', {
        public: true,
        fileSizeLimit: 5242880, // 5MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
      });

      if (createError) {
        // 버킷이 이미 존재할 수 있으므로 계속 진행
      }
    }

    // 파일 업로드 경로: brands/{user_id}/{timestamp}.{ext}
    const timestamp = Date.now();
    const fileExt = file.name.split('.').pop();
    const fileName = `${timestamp}.${fileExt}`;
    const filePath = `brands/${user.id}/${fileName}`;

    // 파일 업로드 (서비스 역할 클라이언트 사용)
    const { data: uploadData, error: uploadError } = await storageClient.storage
      .from('brand-assets')
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: 'Failed to upload image: ' + uploadError.message },
        { status: 500 }
      );
    }

    // Public URL 생성
    const { data: { publicUrl } } = storageClient.storage
      .from('brand-assets')
      .getPublicUrl(filePath);

    return NextResponse.json({
      success: true,
      url: publicUrl,
      path: filePath,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

