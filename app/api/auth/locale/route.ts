import { NextRequest, NextResponse } from 'next/server';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { routeSupabase, sameOrigin } from '@/lib/supabase/auth-routes';
import { readJsonBody } from '@/lib/server/validation';
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/locale';
import { authFailure } from '@/lib/auth/failure';
import { localized } from '@/lib/server/request-lang';

/**
 * Langue choisie (#203) : cookie `pb_locale` et, pour un compte Supabase connecté,
 * `user_metadata.locale`, que lisent les modèles d'e-mails (supabase/templates).
 */
async function handle(request: NextRequest) {
  if (!sameOrigin(request)) return authFailure('origine-refusee');
  let locale: unknown;
  try {
    locale = (await readJsonBody(request)).locale;
  } catch {
    return authFailure('corps-invalide');
  }
  if (!isLocale(locale)) return authFailure('langue-non-prise-en-charge');

  const response = NextResponse.json({ locale });
  response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  if (!usesSupabaseAuth()) return response;
  const route = routeSupabase(request);
  try {
    const { data } = await route.client.auth.getUser();
    if (data.user && data.user.user_metadata?.locale !== locale) await route.client.auth.updateUser({ data: { locale } });
  } catch {
    // Le cookie suffit à l'interface ; les e-mails garderont l'ancienne langue.
    console.warn('[auth] locale not saved to the account');
  }
  return route.finish(response);
}

export const POST = localized(handle);
