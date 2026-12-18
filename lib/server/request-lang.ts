import type { NextRequest } from 'next/server';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import { withLang } from '@/backend/src/common/lang';

/** Langue de l'interface pour une requête : cookie `pb_locale`, sinon Accept-Language, sinon l'espagnol. */
export function requestLocale(request: Pick<NextRequest, 'cookies' | 'headers'>) {
  return resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get('accept-language'));
}

/** Route Next dont les erreurs et les textes sont dans la langue de la requête (#204). */
export function localized<Args extends unknown[], R>(handler: (request: NextRequest, ...args: Args) => R) {
  return (request: NextRequest, ...args: Args): R => withLang(requestLocale(request), () => handler(request, ...args));
}
