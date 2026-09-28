import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { routeSupabase } from '@/lib/supabase/auth-routes';
import { safeCallbackUrl } from '@/lib/safe-callback-url';

export async function GET(request: NextRequest) {
  const next = safeCallbackUrl(request.nextUrl.searchParams.get('next') ?? undefined);
  const failure = new URL('/login', request.url);
  failure.searchParams.set('error', 'confirmation_failed');
  failure.searchParams.set('callbackUrl', next);
  let finish = (response: NextResponse) => {
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };
  try {
    if (!usesSupabaseAuth()) return finish(NextResponse.redirect(failure));
    const route = routeSupabase(request);
    finish = route.finish;
    const code = request.nextUrl.searchParams.get('code');
    if (code && !request.nextUrl.searchParams.has('error')) {
      // PKCE verifies that the callback belongs to the browser that started it.
      const { error } = await route.client.auth.exchangeCodeForSession(code);
      if (!error) return finish(NextResponse.redirect(new URL(next, request.url)));
    }
  } catch { /* Never echo provider errors or authorization codes in the URL. */ }
  return finish(NextResponse.redirect(failure));
}
