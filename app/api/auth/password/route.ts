import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { getSessionToken } from '@/lib/auth/server';
import { bridgeChangePassword } from '@/lib/server/backend-bridge';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

async function handle(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'password');
  const token = await getSessionToken();
  if (!token) {
    return authFailure('non-authentifie');
  }

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return authFailure('corps-invalide');
  }
  if (typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string') {
    return authFailure('champs-requis', { champs: 'currentPassword, newPassword' });
  }

  const result = await bridgeChangePassword(
    token,
    body.currentPassword,
    body.newPassword,
    getTrustedClientIp(request),
  );
  const response = NextResponse.json(result.data, { status: result.status });
  if (result.retryAfter) response.headers.set('Retry-After', result.retryAfter);
  return response;
}

export const POST = localized(handle);
