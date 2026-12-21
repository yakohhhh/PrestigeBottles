import { NextRequest, NextResponse } from 'next/server';
import { getServerApiBase } from '@/lib/auth/server';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { isEmbeddedBackend } from '@/lib/server/embedded-mode';
import { proxyClientHeaders } from '@/backend/src/common/proxy-client-ip';
import { readBoundedBody } from '@/lib/server/validation';
import { requestAccessToken } from '@/lib/supabase/server';
import { LANG_HEADER, withLang } from '@/backend/src/common/lang';
import { requestLocale } from '@/lib/server/request-lang';
import { apiErrorBody } from '@/backend/src/common/api-error-catalog';
import type { Locale } from '@/i18n/locale';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function failure(code: 'introuvable' | 'trop-volumineux' | 'backend-indisponible', locale: Locale) {
  const body = apiErrorBody(code, {}, { lang: locale });
  return NextResponse.json(body, { status: body.statusCode });
}

type Context = { params: Promise<{ path: string[] }> };
// Textes générés et erreurs du serveur dans la langue de l'interface (#203, #204).
async function handle(request: NextRequest, context: Context) {
  const locale = requestLocale(request);
  if (isEmbeddedBackend()) {
    const embedded = await import('@/app/api/embedded/[...path]/route');
    return withLang(locale, () => embedded.GET(request, context));
  }
  const { path } = await context.params;
  // `new URL` résoudrait `api/../metrics` en `/metrics` : seules les routes /api/* sont relayées.
  if (path.some((segment) => segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\'))) {
    return failure('introuvable', locale);
  }
  const url = new URL(getServerApiBase() + '/' + path.map(encodeURIComponent).join('/'));
  url.search = request.nextUrl.search;
  const headers = new Headers(proxyClientHeaders(getTrustedClientIp(request), request.method, url.pathname));
  for (const name of ['content-type', 'authorization', 'cookie', 'accept']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const clientAuthorization = request.headers.get('authorization');
  const token = await requestAccessToken(request);
  if (token) headers.set('authorization', `Bearer ${token}`);
  // Jeton tiré des cookies : le backend ne doit pas le renvoyer au navigateur.
  if (token && !clientAuthorization) headers.set('x-pb-session-source', 'cookie');
  headers.set(LANG_HEADER, locale);
  // The upstream only needs the access token, never the browser's refresh token.
  headers.delete('cookie');
  try {
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : Buffer.from(await readBoundedBody(request, 10 * 1024 * 1024 + 65536));
    const upstream = await fetch(url, { method: request.method, headers, body, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(55000) });
    const responseHeaders = new Headers(upstream.headers);
    for (const name of ['connection', 'transfer-encoding', 'content-encoding', 'content-length']) responseHeaders.delete(name);
    responseHeaders.set('Cache-Control', 'private, no-store');
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    const tooLarge = error instanceof Error && 'getStatus' in error && (error as { getStatus(): number }).getStatus() === 413;
    return failure(tooLarge ? 'trop-volumineux' : 'backend-indisponible', locale);
  }
}
export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
