import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/session';
import { bridgeLogin } from '@/lib/server/backend-bridge';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

async function handle(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'login');
  let body: { email?: unknown; password?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return authFailure('corps-invalide');
  }
  if (typeof body.email !== 'string' || typeof body.password !== 'string') {
    return authFailure('champs-requis', { champs: 'email, password' });
  }

  // IP posée par la plateforme uniquement — jamais le X-Forwarded-For du
  // client, falsifiable (revue PR #103, P1.2).
  const result = await bridgeLogin(body.email, body.password, getTrustedClientIp(request));

  if (result.status >= 400) {
    const response = NextResponse.json(result.data, { status: result.status });
    if (result.retryAfter) response.headers.set('Retry-After', result.retryAfter);
    return response;
  }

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

export const POST = localized(handle);
