import { readJsonBody } from '@/lib/server/validation';
import { NextRequest, NextResponse } from 'next/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { getSessionToken } from '@/lib/auth/server';
import { bridgeDeleteAccount } from '@/lib/server/backend-bridge';
import { clearAuthCookies, sameOrigin } from '@/lib/supabase/auth-routes';

/**
 * Supprime le compte (#262) puis ferme la session dans la même réponse. Le mot
 * de passe exigé dans le corps protège aussi d'une demande venue d'un autre site.
 */
export async function POST(request: NextRequest) {
  // Même contrôle d'origine que les autres routes d'authentification à cookie.
  if (!sameOrigin(request)) {
    return NextResponse.json({ message: 'Origine non autorisée' }, { status: 403 });
  }
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Non authentifié' }, { status: 401 });
  }

  let body: { password?: unknown };
  try {
    body = await readJsonBody(request);
  } catch {
    return NextResponse.json({ message: 'Corps de requête invalide' }, { status: 400 });
  }
  if (typeof body.password !== 'string' || !body.password) {
    return NextResponse.json({ message: 'Le mot de passe est requis' }, { status: 400 });
  }

  const result = await bridgeDeleteAccount(token, body.password, getTrustedClientIp(request));
  const response = NextResponse.json(result.data, { status: result.status });
  if (result.retryAfter) response.headers.set('Retry-After', result.retryAfter);
  if (result.status === 200) clearAuthCookies(request, response);
  return response;
}
