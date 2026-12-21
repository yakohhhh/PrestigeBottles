import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { getSessionToken } from '@/lib/auth/server';
import { bridgeDeleteAccount } from '@/lib/server/backend-bridge';
import { clearAuthCookies, sameOrigin } from '@/lib/supabase/auth-routes';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

/**
 * Supprime le compte (#262) puis ferme la session dans la même réponse. Le mot
 * de passe exigé dans le corps protège aussi d'une demande venue d'un autre site.
 */
async function handle(request: NextRequest) {
  // Même contrôle d'origine que les autres routes d'authentification à cookie.
  if (!sameOrigin(request)) {
    return authFailure('origine-refusee');
  }
  const token = await getSessionToken();
  if (!token) {
    return authFailure('non-authentifie');
  }

  let body: { password?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return authFailure('corps-invalide');
  }
  if (typeof body.password !== 'string' || !body.password) {
    return authFailure('mot-de-passe-requis');
  }

  const result = await bridgeDeleteAccount(token, body.password, getTrustedClientIp(request));
  const response = NextResponse.json(result.data, { status: result.status });
  if (result.retryAfter) response.headers.set('Retry-After', result.retryAfter);
  if (result.status === 200) clearAuthCookies(request, response);
  return response;
}

export const POST = localized(handle);
