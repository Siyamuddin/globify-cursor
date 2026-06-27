import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Chrome에서 세션 쿠키/JWT 동기화가 Safari보다 엄격한 경우가 있어
 * get/set/remove 대신 getAll/setAll + getUser() 사용 (Supabase SSR 권장).
 * 리다이렉트 시 갱신된 Set-Cookie가 빠지지 않도록 복사.
 */
function copyCookiesTo(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach(({ name, value }) => {
    to.cookies.set(name, value);
  });
}

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({
    request: { headers: req.headers },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            res.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/studio')) {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      const loginUrl = new URL('/login', req.url);
      const redirect = NextResponse.redirect(loginUrl);
      copyCookiesTo(res, redirect);
      return redirect;
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('role, brand_approval_status')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError || !profile || profile.role !== 'brand') {
      const homeUrl = new URL('/', req.url);
      const redirect = NextResponse.redirect(homeUrl);
      copyCookiesTo(res, redirect);
      return redirect;
    }
  }

  return res;
}

export const config = {
  matcher: ['/studio/:path*', '/studio'],
};
