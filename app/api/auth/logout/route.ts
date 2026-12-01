import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth/session';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { sameOrigin, supabaseAuthRoute } from '@/lib/supabase/auth-routes';

function clearSession(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return response;
}

export async function POST(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'logout');
  if (!sameOrigin(request)) return NextResponse.json({ message: 'Origine non autorisée' }, { status: 403 });
  return clearSession(NextResponse.json({ ok: true }));
}
