import { NextResponse } from 'next/server';
import { apiErrorBody, type ApiErrorArgs, type ApiErrorCode } from '@/backend/src/common/api-error-catalog';

/** Réponse d'échec d'une route d'authentification : code stable, texte dans la langue de la requête (#204). */
export function authFailure<C extends ApiErrorCode>(code: C, ...args: ApiErrorArgs<C>): NextResponse {
  const body = apiErrorBody(code, ...args);
  return NextResponse.json(body, { status: body.statusCode });
}
