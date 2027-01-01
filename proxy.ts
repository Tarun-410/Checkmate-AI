// Refreshes the Supabase session cookie and keeps signed-out users off the dashboard.
import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';

export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const toLogin = () =>
    req.nextUrl.pathname.startsWith('/dashboard')
      ? NextResponse.redirect(new URL('/login', req.url))
      : res;
  if (!url || !key) return toLogin();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) =>
          res.cookies.set(name, value, options)
        );
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  return data.user ? res : toLogin();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/games/:path*', '/api/coach/:path*', '/api/analyze/:path*'],
};
