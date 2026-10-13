import { HttpException } from '@nestjs/common';
import { isAxiosError } from 'axios';

/**
 * Catégories d'erreur exposées dans `pb_errors_total{type}`. Volontairement
 * peu nombreuses : chacune doit orienter vers une cause différente.
 */
export type ErrorType =
  | 'validation' // 400/422 : entrée invalide (DTO, fichier)
  | 'auth' // 401/403 : token absent/invalide, identifiants incorrects
  | 'not_found' // 404
  | 'payload_too_large' // 413
  | 'rate_limit' // 429 : throttling ou compte verrouillé
  | 'client' // autre 4xx
  | 'upstream' // dépendance externe KO (Ollama, API marché…) ou 502/503/504
  | 'internal'; // bug / exception non prévue

const NETWORK_ERROR_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN']);

function classifyStatus(status: number): ErrorType {
  if (status === 400 || status === 422) return 'validation';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  if (status === 413) return 'payload_too_large';
  if (status === 429) return 'rate_limit';
  if (status === 502 || status === 503 || status === 504) return 'upstream';
  if (status >= 400 && status < 500) return 'client';
  return 'internal';
}

export function classifyError(exception: unknown): ErrorType {
  if (exception instanceof HttpException) return classifyStatus(exception.getStatus());
  if (isAxiosError(exception)) return 'upstream';
  if (exception instanceof Error) {
    const code = (exception as NodeJS.ErrnoException).code;
    if (code && NETWORK_ERROR_CODES.has(code)) return 'upstream';
    if (exception.name === 'AbortError' || exception.name === 'TimeoutError') return 'upstream';
  }
  return 'internal';
}
