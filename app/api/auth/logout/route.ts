import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth/session';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { sameOrigin, supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

function clearSession(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return response;
}

async function handle(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'logout');
  if (!sameOrigin(request)) return authFailure('origine-refusee');
  return clearSession(NextResponse.json({ ok: true }));
}

export const POST = localized(handle);
