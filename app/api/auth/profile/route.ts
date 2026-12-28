import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/auth/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/session';
import { bridgeUpdateProfile } from '@/lib/server/backend-bridge';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

async function handle(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'profile');
  const token = await getSessionToken();
  if (!token) {
    return authFailure('non-authentifie');
  }

  let body: { name?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return authFailure('corps-invalide');
  }
  if (typeof body.name !== 'string') {
    return authFailure('champs-requis', { champs: 'name' });
  }

  const result = await bridgeUpdateProfile(token, body.name, getTrustedClientIp(request));
  if (result.status === 429) {
    const limited = NextResponse.json(result.data, { status: 429 });
    if (result.retryAfter) limited.headers.set('Retry-After', result.retryAfter);
    return limited;
  }
  if (result.status >= 400) {
    return NextResponse.json(result.data, { status: result.status });
  }

  // Le nom est embarqué dans le JWT : on repose le cookie avec le jeton frais.
  const response = NextResponse.json({ user: result.data.user });
  response.cookies.set(SESSION_COOKIE, String(result.data.accessToken), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

export const PATCH = localized(handle);
