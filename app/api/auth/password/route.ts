import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { getSessionToken } from '@/lib/auth/server';
import { bridgeChangePassword } from '@/lib/server/backend-bridge';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { supabaseAuthRoute } from '@/lib/supabase/auth-routes';

export async function POST(request: NextRequest) {
  if (usesSupabaseAuth()) return supabaseAuthRoute(request, 'password');
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Non authentifié' }, { status: 401 });
  }

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return NextResponse.json({ message: 'Corps de requête invalide' }, { status: 400 });
  }
  if (typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string') {
    return NextResponse.json({ message: 'currentPassword et newPassword sont requis' }, { status: 400 });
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
