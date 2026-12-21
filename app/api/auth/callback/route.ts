import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { routeSupabase } from '@/lib/supabase/auth-routes';
import { requestLocale } from '@/lib/server/request-lang';
import { isLocale } from '@/i18n/locale';
import { RESET_PASSWORD_PATH, safeCallbackUrl } from '@/lib/safe-callback-url';

export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get('next') ?? undefined;
  // Lien de réinitialisation (#24) : seule destination admise ici que
  // safeCallbackUrl refuse ailleurs.
  const recovery = requested === RESET_PASSWORD_PATH;
  const next = recovery ? RESET_PASSWORD_PATH : safeCallbackUrl(requested);
  const failure = new URL(recovery ? '/forgot-password' : '/login', request.url);
  if (recovery) {
    // Lien expiré, déjà utilisé ou ouvert dans un autre navigateur : on propose
    // directement d'en demander un nouveau.
    failure.searchParams.set('error', 'link_invalid');
  } else {
    failure.searchParams.set('error', 'confirmation_failed');
    failure.searchParams.set('callbackUrl', next);
  }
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
      const { data, error } = await route.client.auth.exchangeCodeForSession(code);
      if (!error) {
        // Compte Google ou antérieur à #203 : la langue de ses e-mails suit celle du navigateur.
        if (data.user && !isLocale(data.user.user_metadata?.locale)) {
          await route.client.auth.updateUser({ data: { locale: requestLocale(request) } }).catch(() => undefined);
        }
        return finish(NextResponse.redirect(new URL(next, request.url)));
      }
    }
  } catch { /* Never echo provider errors or authorization codes in the URL. */ }
  return finish(NextResponse.redirect(failure));
}
