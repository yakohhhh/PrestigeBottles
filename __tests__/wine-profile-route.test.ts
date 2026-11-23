// @vitest-environment node
import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GET as handle } from '@/app/api/embedded/[...path]/route';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';
import { toWineProfileRequest, WineProfileQueryDto } from '@/backend/src/market-data/dto/wine-profile.dto';
import type { WineProfile } from '@/backend/src/market-data/contract';

const holder = globalThis as typeof globalThis & { __pbMarketData?: unknown };
const profile = vi.fn();

beforeEach(() => {
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  vi.stubEnv('BACKEND_ORIGIN', '');
  vi.stubEnv('BACKEND_INTERNAL_URL', '');
  // Services factices (mode « aucun » : pas de synchronisation automatique, aucun appel grapeminds).
  holder.__pbMarketData = { mode: 'aucun', sync: { runDue: vi.fn() }, profile: { profile } };
  profile.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete holder.__pbMarketData;
});

async function token(id: string) {
  return new SignJWT({ email: id + '@example.test', name: id, role: 'user' })
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime('1h')
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
}

async function request(query: string, user?: string) {
  const headers = new Headers();
  if (user) headers.set('authorization', 'Bearer ' + (await token(user)));
  return handle(new NextRequest('http://localhost/api/embedded/market/wine-profile' + query, { headers }), {
    params: Promise.resolve({ path: ['market', 'wine-profile'] }),
  });
}

describe('GET /market/wine-profile (backend embarqué)', () => {
  it('exige une session : 401 sans appel à grapeminds', async () => {
    const response = await request('?name=Krug&vintage=NV');
    expect(response.status).toBe(401);
    expect(profile).not.toHaveBeenCalled();
  });

  it('valide les paramètres puis transmet la demande (id → grapemindsId)', async () => {
    profile.mockResolvedValue({ source: 'grapeminds', status: 'ok' } as Partial<WineProfile>);
    const response = await request('?name=Terres%20de%20Schistes&vintage=2018&appellation=Saint-Joseph&id=42', 'wine-profile-user-1');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(profile).toHaveBeenCalledWith({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph', grapemindsId: 42, lang: 'fr' });

    expect((await request('?name=Krug&vintage=15', 'wine-profile-user-2')).status).toBe(400);
    expect((await request('?name=Krug&vintage=NV&id=-3', 'wine-profile-user-3')).status).toBe(400);
    expect((await request('?name=Krug&vintage=NV&bogus=1', 'wine-profile-user-4')).status).toBe(400);
  });

  it("transmet la langue de l'utilisateur (es, en…) et refuse une langue inconnue", async () => {
    profile.mockResolvedValue({ source: 'grapeminds', status: 'ok' } as Partial<WineProfile>);
    const response = await request('?name=Vega%20Sicilia%20%C3%9Anico&vintage=2009&lang=es', 'wine-profile-user-5');
    expect(response.status).toBe(200);
    expect(profile).toHaveBeenCalledWith({ name: 'Vega Sicilia Único', vintage: '2009', lang: 'es' });
    expect((await request('?name=Krug&vintage=NV&lang=xx', 'wine-profile-user-6')).status).toBe(400);
    expect((await request('?name=Krug&vintage=NV&lang=es%26x%3D1', 'wine-profile-user-7')).status).toBe(400);
  });

  it('limite à 10 consultations par minute et par client', () => {
    for (let i = 0; i < 10; i++) limitEmbeddedRequest('wine-profile-limit', 'market/wine-profile', 5_000);
    expect(() => limitEmbeddedRequest('wine-profile-limit', 'market/wine-profile', 5_000)).toThrow();
    expect(() => limitEmbeddedRequest('wine-profile-limit', 'market/wine-profile', 66_000)).not.toThrow();
  });
});

describe('WineProfileQueryDto', () => {
  async function check(input: Record<string, unknown>) {
    const dto = plainToInstance(WineProfileQueryDto, input);
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    return { dto, errors: errors.map((error) => error.property) };
  }

  it('accepte millésime ou NV, refuse noms vides ou trop longs et id invalides', async () => {
    expect((await check({ name: 'Krug Grande Cuvée', vintage: 'NV' })).errors).toEqual([]);
    expect((await check({ name: '', vintage: '2015' })).errors).toEqual(['name']);
    expect((await check({ name: 'a'.repeat(201), vintage: '2015' })).errors).toEqual(['name']);
    expect((await check({ name: 'Krug', vintage: '2015', id: '0' })).errors).toEqual(['id']);
    expect((await check({ name: 'Krug', vintage: '2015', id: 'abc' })).errors).toEqual(['id']);
    const { dto } = await check({ name: ' Krug ', vintage: '2015', producer: ' ', id: '7' });
    expect(toWineProfileRequest(dto)).toEqual({ name: 'Krug', vintage: '2015', grapemindsId: 7, lang: 'fr' });
    expect((await check({ name: 'Krug', vintage: '2015', lang: 'en' })).errors).toEqual([]);
    expect((await check({ name: 'Krug', vintage: '2015', lang: 'klingon' })).errors).toEqual(['lang']);
  });
});
