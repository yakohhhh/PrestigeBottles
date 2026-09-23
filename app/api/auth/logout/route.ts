import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth/session';

function clearSession(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return response;
}

export async function POST() {
  return clearSession(NextResponse.json({ ok: true }));
}

