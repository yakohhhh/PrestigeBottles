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
import { isEmbeddedBackend } from '@/lib/server/embedded-mode';
import { apiErrorBody, type ApiErrorArgs, type ApiErrorCode } from '@/backend/src/common/api-error-catalog';
import { apiError, httpErrorBody } from '@/backend/src/common/api-errors';
import { LANG_HEADER, lang } from '@/backend/src/common/lang';

export interface BridgeResult {
  status: number;
  data: Record<string, unknown>;
  retryAfter?: string;
}

function mapError(error: unknown): BridgeResult {
  const data = httpErrorBody(error);
  if (data) {
    return { status: data.statusCode, data: { ...data }, retryAfter: data.retryAfter === undefined ? undefined : String(data.retryAfter) };
  }
  console.error('[backend-bridge] unhandled error:', error);
  return failure('erreur-interne');
}

/** Échec codé, dans la langue de la requête (#204). */
function failure<C extends ApiErrorCode>(code: C, ...args: ApiErrorArgs<C>): BridgeResult {
  const body = apiErrorBody(code, ...args);
  return { status: body.statusCode, data: { ...body } };
}

async function httpRequest(
  path: string,
  init: { method: string; body?: unknown; token?: string; clientIp?: string },
): Promise<BridgeResult> {
  // Le backend répond dans la langue de l'interface, comme par `/backend-api` (#204).
  const headers: Record<string, string> = { 'Content-Type': 'application/json', [LANG_HEADER]: lang() };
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
    return failure('service-indisponible');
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
    throw apiError('service-indisponible');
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
    return failure('champs-requis', { champs: 'email, password (8+), name' });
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
  if (!user) return failure('token-invalide');
  if (!name?.trim() || name.length > 100) {
    return failure('champs-requis', { champs: 'name (1-100)' });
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
  if (!user) return failure('token-invalide');
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return failure('champs-requis', { champs: 'newPassword (8+)' });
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
    if (!user) return failure('token-invalide');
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
  if (!user) return failure('token-invalide');
  if (user.role !== 'admin') return failure('acces-reserve');
  try {
    const backend = await embedded();
    return { status: 200, data: (await backend.admin.getStats()) as never };
  } catch (error) {
    return mapError(error);
  }
}
