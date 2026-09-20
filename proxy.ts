import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth/session';

/**
 * Protection des routes (issues #23 / #32) :
 * - /dashboard/* et /admin/* exigent une session valide ;
 * - /admin/* exige en plus le rôle `admin` ;
 * - /login et /register redirigent vers le dashboard si déjà connecté.
 */
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);

  const isAuthPage = pathname === '/login' || pathname === '/register';
  if (isAuthPage) {
    if (session) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname + search);
    const response = NextResponse.redirect(loginUrl);
    if (token) {
      // Cookie invalide ou expiré : on le purge.
      response.cookies.delete(SESSION_COOKIE);
    }
    return response;
  }

  if (pathname.startsWith('/admin') && session.role !== 'admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*', '/login', '/register'],
};
