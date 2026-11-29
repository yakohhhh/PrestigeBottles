// @vitest-environment node
/**
 * Rafraîchissement d'une session Bearer de l'application mobile : POST
 * /api/auth/refresh (Nest et backend embarqué). Le navigateur n'en a pas
 * besoin : ses cookies Supabase sont renouvelés par proxy.ts.
 */
import { NextRequest } from 'next/server';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as embedded } from '@/app/api/embedded/[...path]/route';
import { AuthService } from '@/backend/src/auth/auth.service';
import { UsersService } from '@/backend/src/auth/users.service';
import { RefreshSessionDto } from '@/backend/src/auth/dto/refresh-session.dto';

const supabaseUrl = 'https://auth.example.test';
const user = {
  id: 'b5f39536-891f-4eb6-8102-a8f68be3f7d0', aud: 'authenticated', role: 'authenticated', email: 'member@example.test',
  email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: { name: 'Membre' },
  created_at: '2026-01-01T00:00:00Z',
};
const fetchMock = vi.fn();

function service() {
  return new AuthService(new UsersService(), new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '1h' } }));
}

function embeddedRefresh(body: unknown) {
  const request = new NextRequest('http://localhost:3000/api/embedded/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return embedded(request, { params: Promise.resolve({ path: ['auth', 'refresh'] }) });
}

beforeEach(() => {
  (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('RefreshSessionDto', () => {
  it('exige un jeton non vide et borné', async () => {
    expect(await validate(plainToInstance(RefreshSessionDto, { refreshToken: 'abc' }))).toHaveLength(0);
    expect(await validate(plainToInstance(RefreshSessionDto, { refreshToken: '' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(RefreshSessionDto, {}))).not.toHaveLength(0);
    expect(await validate(plainToInstance(RefreshSessionDto, { refreshToken: 'x'.repeat(5000) }))).not.toHaveLength(0);
  });
});

describe('AuthService.refresh', () => {
  it('sans Supabase (JWT local de 7 jours), demande une reconnexion', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    await expect(service().refresh('anything')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('avec Supabase', () => {
    beforeEach(() => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', supabaseUrl);
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    });

    it('échange le jeton de rafraîchissement contre une nouvelle session', async () => {
      fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
        const url = new URL(String(input));
        expect(url.pathname).toBe('/auth/v1/token');
        expect(url.searchParams.get('grant_type')).toBe('refresh_token');
        expect(JSON.parse(String(init?.body))).toEqual({ refresh_token: 'refresh-old' });
        return Response.json({ access_token: 'access-new', refresh_token: 'refresh-new', token_type: 'bearer', expires_in: 3600, expires_at: 1900000000, user });
      });
      const result = await service().refresh('refresh-old');
      expect(result).toEqual({
        accessToken: 'access-new',
        refreshToken: 'refresh-new',
        expiresAt: 1900000000,
        user: { id: user.id, email: user.email, name: 'Membre', role: 'user' },
      });
    });

    it('un jeton révoqué ou expiré donne 401, sans détail du fournisseur', async () => {
      fetchMock.mockImplementation(async () => Response.json({ code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, { status: 400 }));
      const error = await service().refresh('revoked').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as Error).message).toBe('Session expirée : reconnectez-vous');
    });

    it('une limite de débit de Supabase reste un 429, pas une déconnexion', async () => {
      // Les 5xx sont réessayés par supabase-js avec attente : le 429 couvre le cas « pas un 401 ».
      fetchMock.mockImplementation(async () => Response.json({ msg: 'rate limited' }, { status: 429 }));
      const error = (await service().refresh('refresh-old').catch((e: unknown) => e)) as { getStatus?: () => number };
      expect(error.getStatus?.()).toBe(429);
    });

    it('route embarquée : valide le corps puis renvoie la nouvelle session', async () => {
      fetchMock.mockImplementation(async () => Response.json({ access_token: 'access-new', refresh_token: 'refresh-new', token_type: 'bearer', expires_in: 3600, expires_at: 1900000000, user }));
      vi.stubEnv('EMBEDDED_BACKEND', '1');
      const invalid = await embeddedRefresh({});
      expect(invalid.status).toBe(400);
      const response = await embeddedRefresh({ refreshToken: 'refresh-old' });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.accessToken).toBe('access-new');
      expect(body.refreshToken).toBe('refresh-new');
    });
  });
});
