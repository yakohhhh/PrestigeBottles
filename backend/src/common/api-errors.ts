import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { apiErrorBody, normalizeApiError, type ApiErrorArgs, type ApiErrorBody, type ApiErrorCode } from './api-error-catalog';

const EXCEPTIONS: Readonly<Record<number, new (body: ApiErrorBody) => HttpException>> = {
  400: BadRequestException,
  401: UnauthorizedException,
  403: ForbiddenException,
  404: NotFoundException,
  409: ConflictException,
  413: PayloadTooLargeException,
  503: ServiceUnavailableException,
};

/**
 * Exception Nest codée et traduite (#204) : `throw apiError('bouteille-introuvable')`.
 * Le type suit le statut (`NotFoundException`…) : `instanceof` fonctionne.
 */
export function apiError<C extends ApiErrorCode>(code: C, ...args: ApiErrorArgs<C>): HttpException {
  const body = apiErrorBody(code, ...args);
  const Exception = EXCEPTIONS[body.statusCode];
  return Exception ? new Exception(body) : new HttpException(body, body.statusCode);
}

/** Corps et statut à renvoyer pour toute erreur ; null si ce n'est pas une exception HTTP (→ 500, à journaliser). */
export function httpErrorBody(error: unknown): ApiErrorBody | null {
  // Détection par forme : Next peut charger deux copies de `@nestjs/common`.
  const http = error as { getStatus?: () => number; getResponse?: () => unknown } | null | undefined;
  if (typeof http?.getStatus !== 'function' || typeof http.getResponse !== 'function') return null;
  return normalizeApiError(http.getStatus(), http.getResponse());
}

/** Champs refusés par un DTO : leur nom suffit, les messages de class-validator ne sont pas traduits. */
export function validationError(errors: readonly { property: string }[]): HttpException {
  return apiError('donnees-invalides', { champs: errors.map((error) => error.property).join(', ') });
}
