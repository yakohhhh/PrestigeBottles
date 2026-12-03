// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticatedUser } from '../auth/constants';
import { UsersService } from '../auth/users.service';
import { InMemoryBottlesRepository } from '../bottles/bottles.repository';
import { BottlesService } from '../bottles/bottles.service';
import { InMemoryCartRepository } from '../cart/cart.repository';
import { CartService } from '../cart/cart.service';
import { InMemoryListingsRepository } from '../listings/listings.repository';
import { MarketplaceListing } from '../listings/listing.types';
import { ListingsService } from '../listings/listings.service';
import { InMemoryValuationHistoryRepository, ValuationHistoryService, ValuationVersion } from '../market/valuation-history.service';
import { InMemoryReportsRepository } from '../reports/reports.repository';
import { ReportsService } from '../reports/reports.service';
import { AccountService } from './account.service';

const PASSWORD = 'Password123!';

async function setup() {
  const users = new UsersService();
  const bottlesRepo = new InMemoryBottlesRepository();
  const historyRepo = new InMemoryValuationHistoryRepository();
  const reportsRepo = new InMemoryReportsRepository();
  const cartRepo = new InMemoryCartRepository();
  const listingsRepo = new InMemoryListingsRepository();
  const bottles = new BottlesService(bottlesRepo);
  const account = new AccountService(
    users, bottles, new ValuationHistoryService(historyRepo),
    new ReportsService(bottles, {} as never, reportsRepo),
    new CartService(cartRepo), new ListingsService(bottles, listingsRepo),
  );

  async function member(name: string, role: 'user' | 'admin' = 'user'): Promise<AuthenticatedUser> {
    const { id, email } = await users.create(`${name}@example.test`, PASSWORD, name, role, {
      adultDeclaredAt: '2026-12-01T00:00:00.000Z', marketingConsentAt: null,
    });
    const now = new Date().toISOString();
    const bottle = await bottlesRepo.insert({
      id: `bottle-${name}`, ownerId: id, nom: `Vin ${name}`, scanDecision: 'confirme', scanCorrected: true, addedAt: now,
    } as never);
    await historyRepo.insert({ bottleId: bottle.id, version: 1, basis: 'ventes-comparables' } as ValuationVersion, id);
    await reportsRepo.insert({ id: `report-${name}`, createdAt: now, requestedById: id, requestedByEmail: email, lines: [] } as never);
    await cartRepo.save(id, [{ slug: `panier-${name}`, quantite: 1 } as never], now);
    // Plus d'une page d'annonces : l'export doit toutes les lire.
    for (let i = 0; i < 101; i++) {
      await listingsRepo.insert({ id: `listing-${name}-${i}`, sellerId: id, title: name, images: [], status: 'vendue', createdAt: now, updatedAt: now } as unknown as MarketplaceListing);
    }
    return { id, email, name, role };
  }
  return { users, account, member };
}

beforeEach(() => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'PB_DISABLE_DATABASE']) vi.stubEnv(name, '');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('AccountService en mémoire (#262)', () => {
  it('exporte toutes les données du compte, sans mot de passe ni données d’un autre, même pour un administrateur', async () => {
    const { account, member } = await setup();
    const admin = await member('admin-export', 'admin');
    await member('autre');

    const data = await account.exportData(admin, '');
    expect(data.compte).toMatchObject({ id: admin.id, email: admin.email, role: 'admin', adultDeclaredAt: '2026-12-01T00:00:00.000Z' });
    expect(data.bouteilles).toMatchObject([{ id: 'bottle-admin-export', scanDecision: 'confirme', scanCorrected: true }]);
    expect(data.historiqueValorisations).toMatchObject([{ bottleId: 'bottle-admin-export', version: 1 }]);
    expect(data.rapports.map((report) => report.id)).toEqual(['report-admin-export']);
    expect(data.panier).toMatchObject([{ slug: 'panier-admin-export' }]);
    expect(data.annonces).toHaveLength(101);
    const json = JSON.stringify(data);
    expect(json).not.toContain('passwordHash');
    expect(json).not.toContain('autre');
  });

  it('refuse un mauvais mot de passe sans rien effacer', async () => {
    const { account, member } = await setup();
    const user = await member('prudent');
    await expect(account.deleteAccount(user, 'mauvais')).rejects.toBeInstanceOf(UnauthorizedException);
    const data = await account.exportData(user, '');
    expect([data.bouteilles, data.historiqueValorisations, data.rapports, data.panier].map((list) => list.length)).toEqual([1, 1, 1, 1]);
  });

  it('efface le compte et toutes ses données, sans toucher aux autres comptes', async () => {
    const { users, account, member } = await setup();
    const user = await member('partant');
    const other = await member('restant');
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    await account.deleteAccount(user, PASSWORD);

    expect(users.findByEmail(user.email)).toBeUndefined();
    await expect(account.exportData(user, '')).rejects.toBeInstanceOf(NotFoundException);
    // Compte recréé avec le même identifiant : les anciennes données ne doivent pas réapparaître.
    vi.spyOn(users, 'exportData').mockReturnValue({} as never);
    const left = await account.exportData(user, '');
    expect([left.bouteilles, left.historiqueValorisations, left.rapports, left.panier, left.annonces]).toEqual([[], [], [], [], []]);
    const kept = await account.exportData(other, '');
    expect([kept.bouteilles, kept.historiqueValorisations, kept.rapports, kept.panier, kept.annonces].map((list) => list.length)).toEqual([1, 1, 1, 1, 101]);

    expect(info).toHaveBeenCalledOnce();
    expect(Object.keys(JSON.parse(info.mock.calls[0][0] as string))).toEqual(['event', 'at']);
  });
});

describe('AccountService avec Supabase (#262)', () => {
  const user: AuthenticatedUser = { id: 'b5f39536-891f-4eb6-8102-a8f68be3f7d0', email: 'member@example.test', name: 'Membre', role: 'user' };
  const authUser = {
    id: user.id, aud: 'authenticated', email: user.email, created_at: '2026-01-01T00:00:00Z', app_metadata: {},
    user_metadata: { name: 'Membre', adultDeclaredAt: '2026-01-01T00:00:00Z' }, identities: [],
  };
  const fetchMock = vi.fn();
  let passwordValid: boolean;
  let deletionStatus: number;

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.example.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_test');
    passwordValid = true;
    deletionStatus = 200;
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname === '/auth/v1/token') {
        return passwordValid
          ? Response.json({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: authUser })
          : Response.json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid' }, { status: 400 });
      }
      if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
      if (url.pathname === '/auth/v1/user') return Response.json(authUser);
      // Le SDK relit le compte (GET) avant de le supprimer (DELETE).
      if (url.pathname === `/auth/v1/admin/users/${user.id}`) {
        return init?.method === 'DELETE' ? Response.json({}, { status: deletionStatus }) : Response.json(authUser);
      }
      if (url.pathname.startsWith('/rest/v1/')) {
        const table = url.pathname.split('/').pop()!;
        return Response.json(table === 'watchlist' ? [{ user_id: user.id, wine_vintage_id: 'vin-suivi' }] : []);
      }
      throw new Error(`Requête inattendue : ${url.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  const deletions = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');

  it('vérifie le mot de passe puis supprime définitivement le compte avec la clé serveur', async () => {
    const { account } = await setup();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    await account.deleteAccount(user, PASSWORD);
    expect(deletions()).toHaveLength(1);
    const [, init] = deletions()[0];
    expect(new Headers(init.headers).get('apikey')).toBe('sb_secret_test');
    // Une suppression « douce » garderait la ligne auth.users : aucune cascade.
    expect(JSON.parse(init.body)).toEqual({ should_soft_delete: false });
  });

  it('ne supprime rien si le mot de passe est faux ou si la clé serveur manque', async () => {
    const { account } = await setup();
    passwordValid = false;
    await expect(account.deleteAccount(user, 'mauvais')).rejects.toMatchObject({ status: 401 });
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    passwordValid = true;
    await expect(account.deleteAccount(user, PASSWORD)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(deletions()).toHaveLength(0);
  });

  it('signale l’échec de Supabase sans annoncer de suppression', async () => {
    const { account } = await setup();
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    deletionStatus = 500;
    await expect(account.deleteAccount(user, PASSWORD)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(deletions()).toHaveLength(1);
    expect(info).not.toHaveBeenCalled();
  });

  it('exporte aussi les tables sans service, toujours filtrées par propriétaire', async () => {
    const { account } = await setup();
    const data = await account.exportData(user, 'jeton');
    expect(data).toMatchObject({
      compte: { email: user.email, informations: { adultDeclaredAt: '2026-01-01T00:00:00Z' } },
      vinsSuivis: [{ wine_vintage_id: 'vin-suivi' }],
    });
    const reads = fetchMock.mock.calls.map(([input]) => new URL(String(input))).filter((url) => url.pathname.startsWith('/rest/v1/'));
    expect(reads.map((url) => url.pathname.split('/').pop()).sort()).toEqual(['price_alerts', 'profiles', 'watchlist']);
    for (const url of reads) expect([...url.searchParams.values()]).toContain(`eq.${user.id}`);
  });
});

describe('schéma : effacement en cascade (#262)', () => {
  it('chaque référence à auth.users supprime ses lignes, et l’export couvre chaque table', () => {
    const folder = resolve(__dirname, '../../../supabase/migrations');
    const sql = readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()
      .map((name) => readFileSync(join(folder, name), 'utf8')).join('\n');
    const references = sql.match(/references auth\.users[^\n]*/g) ?? [];
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) expect(reference).toContain('on delete cascade');

    const tables = [...sql.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)]
      .filter(([, , body]) => body.includes('references auth.users')).map(([, name]) => name).sort();
    // Nouvelle table personnelle : l'ajouter à AccountService.exportData, puis ici.
    expect(tables).toEqual([
      'bottle_valuation_versions', 'carts', 'cellar_bottles', 'marketplace_listings',
      'price_alerts', 'profiles', 'valuation_reports', 'watchlist',
    ]);
  });
});
