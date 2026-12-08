import { proxyClientHeaders } from '@/backend/src/common/proxy-client-ip';
import { validateDto } from './validation';
import { limitEmbeddedRequest } from './embedded-rate-limit';
import { limitShared } from '@/backend/src/common/shared-rate-limit';
import { rateLimitKey } from '@/backend/src/common/client-key';
import { RegisterDto } from '@/backend/src/auth/dto/register.dto';
import { LoginDto } from '@/backend/src/auth/dto/login.dto';
import { ChangePasswordDto } from '@/backend/src/auth/dto/change-password.dto';
import { DeleteAccountDto } from '@/backend/src/account/dto/delete-account.dto';
/**
 * Pont serveur → backend pour les route handlers Next et les server
 * components : appels HTTP vers le backend NestJS (local ou BACKEND_INTERNAL_URL)
 * ou appels in-process quand le backend embarqué est actif (Vercel).
 * L'in-process évite un aller-retour HTTP vers soi-même et préserve l'IP
 * cliente de confiance pour le rate limiting.
 */
import { getServerApiBase } from '@/lib/auth/server';
import { verifySessionToken } from '@/lib/auth/session';
// NOTE : ne jamais importer statiquement embedded-backend ici — il charge le
// backend, qui valide AUTH_SECRET à l'import (casserait `next build`).
import { EMBEDDED_CONFIG_ERROR, isEmbeddedBackend } from '@/lib/server/embedded-mode';
import { ServiceUnavailableException } from '@nestjs/common';

export interface BridgeResult {
  status: number;
  data: Record<string, unknown>;
  retryAfter?: string;
}

interface NestLikeException {
  getStatus?: () => number;
  getResponse?: () => unknown;
}

function mapError(error: unknown): BridgeResult {
  const nestError = error as NestLikeException;
  if (typeof nestError?.getStatus === 'function' && typeof nestError?.getResponse === 'function') {
    const status = nestError.getStatus();
    const body = nestError.getResponse();
    const data =
      typeof body === 'string' ? { statusCode: status, message: body } : (body as Record<string, unknown>);
    const retryAfter = (data as { retryAfter?: unknown }).retryAfter;
    return { status, data, retryAfter: typeof retryAfter === 'number' ? String(retryAfter) : undefined };
  }
  console.error('[backend-bridge] unhandled error:', error);
  return { status: 500, data: { statusCode: 500, message: 'Internal server error' } };
}

async function httpRequest(
  path: string,
  init: { method: string; body?: unknown; token?: string; clientIp?: string },
): Promise<BridgeResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.clientIp) Object.assign(headers, proxyClientHeaders(init.clientIp, init.method, new URL(getServerApiBase() + path).pathname));

  let response: Response;
  try {
    response = await fetch(`${getServerApiBase()}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
    });
  } catch (error) {
    console.error('[backend-bridge] backend unreachable:', error);
    return { status: 503, data: { ...EMBEDDED_CONFIG_ERROR } };
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    status: response.status,
    data,
    retryAfter: response.headers.get('retry-after') ?? undefined,
  };
}

async function embedded() {
  try {
    const { getEmbeddedBackend } = await import('@/lib/server/embedded-backend');
    return getEmbeddedBackend();
  } catch (error) {
    // Même réponse que /backend-api/* pour les erreurs de chargement ET de construction.
    console.error('[backend-bridge] embedded backend init failed:', error);
    throw new ServiceUnavailableException({ ...EMBEDDED_CONFIG_ERROR });
  }
}

export async function bridgeLogin(email: string, password: string, clientIp: string): Promise<BridgeResult> {
  if (!isEmbeddedBackend()) {
    return httpRequest('/auth/login', { method: 'POST', body: { email, password }, clientIp });
  }
  try {
    limitEmbeddedRequest(clientIp, 'auth/login');
    await limitShared('auth/login', rateLimitKey(clientIp));
    await validateDto(LoginDto, { email, password });
    const backend = await embedded();
    return { status: 200, data: (await backend.auth.login(email, password, clientIp)) as never };
  } catch (error) {
    return mapError(error);
  }
}

export async function bridgeRegister(
  email: string,
  password: string,
  name: string,
  // Valeurs du client non fiables : validées par RegisterDto (ici ou côté Nest).
  choices: { adultDeclaration?: unknown; marketingConsent?: unknown },
  clientIp: string,
): Promise<BridgeResult> {
  const { adultDeclaration, marketingConsent } = choices;
  if (!isEmbeddedBackend()) {
    return httpRequest('/auth/register', { method: 'POST', body: { email, password, name, adultDeclaration, marketingConsent }, clientIp });
  }
  if (typeof password !== 'string' || password.length < 8 || !name?.trim()) {
    return { status: 400, data: { statusCode: 400, message: 'email, password (8+ caractères) et name sont requis' } };
  }
  try {
    limitEmbeddedRequest(clientIp, 'auth/register');
    const dto = await validateDto(RegisterDto, { email, password, name, adultDeclaration, marketingConsent });
    const backend = await embedded();
    return { status: 201, data: (await backend.auth.register(email, password, name, dto)) as never };
  } catch (error) {
    return mapError(error);
  }
}

export async function bridgeUpdateProfile(token: string, name: string, clientIp: string): Promise<BridgeResult> {
  if (!isEmbeddedBackend()) {
    // IP signée : sans elle, Nest compterait tous les visiteurs comme le serveur Next.
    return httpRequest('/auth/profile', { method: 'PATCH', body: { name }, token, clientIp });
  }
  const user = await verifySessionToken(token);
  if (!user) return { status: 401, data: { statusCode: 401, message: 'Token invalide ou expiré' } };
  if (!name?.trim() || name.length > 100) {
    return { status: 400, data: { statusCode: 400, message: 'name est requis (1-100 caractères)' } };
  }
  try {
    limitEmbeddedRequest(clientIp, 'auth/profile');
    const backend = await embedded();
    backend.users.updateName(user.id, name);
    return { status: 200, data: backend.auth.issueForUser(user.id) as never };
  } catch (error) {
    return mapError(error);
  }
}

export async function bridgeChangePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
  clientIp: string,
): Promise<BridgeResult> {
  if (!isEmbeddedBackend()) {
    return httpRequest('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
      token,
      clientIp,
    });
  }
  const user = await verifySessionToken(token);
  if (!user) return { status: 401, data: { statusCode: 401, message: 'Token invalide ou expiré' } };
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return { status: 400, data: { statusCode: 400, message: 'newPassword doit faire 8+ caractères' } };
  }
  try {
    limitEmbeddedRequest(clientIp, 'auth/change-password');
    await validateDto(ChangePasswordDto, { currentPassword, newPassword });
    const backend = await embedded();
    await backend.users.changePassword(user.id, currentPassword, newPassword);
    return { status: 200, data: { ok: true } };
  } catch (error) {
    return mapError(error);
  }
}

export async function bridgeDeleteAccount(token: string, password: string, clientIp: string): Promise<BridgeResult> {
  if (!isEmbeddedBackend()) {
    return httpRequest('/account/delete', { method: 'POST', body: { password }, token, clientIp });
  }
  try {
    limitEmbeddedRequest(clientIp, 'account/delete');
    const user = await verifySessionToken(token);
    if (!user) return { status: 401, data: { statusCode: 401, message: 'Token invalide ou expiré' } };
    await validateDto(DeleteAccountDto, { password });
    const backend = await embedded();
    await backend.account.deleteAccount(user, password);
    return { status: 200, data: { ok: true } };
  } catch (error) {
    return mapError(error);
  }
}

export async function bridgeAdminStats(token: string, clientIp: string): Promise<BridgeResult> {
  if (!isEmbeddedBackend()) {
    return httpRequest('/admin/stats', { method: 'GET', token, clientIp });
  }
  const user = await verifySessionToken(token);
  if (!user) return { status: 401, data: { statusCode: 401, message: 'Token invalide ou expiré' } };
  if (user.role !== 'admin') return { status: 403, data: { statusCode: 403, message: 'Accès réservé' } };
  try {
    const backend = await embedded();
    return { status: 200, data: (await backend.admin.getStats()) as never };
  } catch (error) {
    return mapError(error);
  }
}
