import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrapemindsClient } from './connectors/grapeminds';
import { MarketController } from './market.controller';
import { createConnectors } from './connectors';
import { sourceDefinition } from './registry';
import { WineProfileService } from './wine-profile.service';

/** Clé factice : la vraie clé ne figure jamais dans les tests. */
const FAKE_KEY = 'gm-test-0123456789abcdef';
const NOW = new Date('2026-10-19T10:00:00Z');
const HEADERS = { 'Content-Type': 'application/json', 'X-Monthly-Limit': '250', 'X-Monthly-Remaining': '200' };

/** Fiche synthétique, même forme que `GET /wines/{id}` (textes courts inventés). */
const WINE = {
  data: {
    id: 101,
    lwin: '1012345',
    display_name: 'Domaine du Vallon, Saint-Joseph Terres de Schistes',
    color: 'red',
    type: 'wine',
    sub_type: 'still',
    residual_sugar: null,
    producer: { id: 9, name: 'du Vallon', title: 'Domaine', display_name: 'Domaine du Vallon' },
    region: { id: 3, name: 'Rhône', country: 'fr', language: 'fr' },
    grapes: [{ id: 1, name: 'Syrah' }],
    description: { text: 'Syrah de coteaux schisteux.', text_long: 'Version longue.', language: 'fr' },
    tasting_notes: [
      { text: 'Black fruit.', language: 'en' },
      { text: 'Fruits noirs, poivre.', language: 'fr' },
    ],
    pairing: { text: 'Agneau rôti.', text_long: 'Version longue.', language: 'fr' },
    flavor_profile: { sweetness: 1, acidity: 6, tannins: 7, alcohol: 6, body: 7, finish: 7 },
  },
};

const SEARCH = {
  data: [
    {
      id: 100,
      lwin: null,
      display_name: 'Domaine des Coteaux, Saint-Joseph Rouge',
      color: 'red',
      residual_sugar: null,
      producer_name: 'des Coteaux',
      producer_title: 'Domaine',
      producer_display_name: 'Domaine des Coteaux',
    },
    {
      id: 101,
      lwin: null,
      display_name: 'Domaine du Vallon, Saint-Joseph Terres de Schistes',
      color: 'red',
      residual_sugar: null,
      producer_name: 'du Vallon',
      producer_title: 'Domaine',
      producer_display_name: 'Domaine du Vallon',
    },
  ],
  meta: { query: 'Terres de Schistes', count: 2 },
};

const DRINK = { id: 5, wine_id: 101, lang: 'fr', from: 3, to: 12, statement: 'À ouvrir après quelques années.', young: null, ripe: null, storage: null };

function routes(overrides: Record<string, () => Response> = {}) {
  const table: Record<string, () => Response> = {
    '/wines/search': () => new Response(JSON.stringify(SEARCH), { headers: HEADERS }),
    '/wines/101': () => new Response(JSON.stringify(WINE), { headers: HEADERS }),
    '/wines/100': () => new Response(JSON.stringify({ data: { ...WINE.data, id: 100, display_name: 'Domaine des Coteaux, Saint-Joseph Rouge' } }), { headers: HEADERS }),
    '/drinking-periods/101': () => new Response(JSON.stringify(DRINK), { headers: HEADERS }),
    '/drinking-periods/100': () => new Response(JSON.stringify({ ...DRINK, wine_id: 100 }), { headers: HEADERS }),
    ...overrides,
  };
  return vi.fn(async (url: string) => {
    const path = new URL(url).pathname.replace('/public/v1', '');
    const handler = table[path];
    return handler ? handler() : new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: HEADERS });
  });
}

function service(fetch: ReturnType<typeof routes>) {
  return new WineProfileService(new GrapemindsClient({ fetch, sleep: async () => undefined, now: () => NOW.getTime() }), { now: () => NOW });
}

describe('WineProfileService', () => {
  beforeEach(() => {
    vi.stubEnv('GRAPEMINDS_API_KEY', FAKE_KEY);
    vi.stubEnv('GRAPEMINDS_API_URL', 'https://grapeminds.test/public/v1');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('recherche, rapproche puis assemble la fiche (3 appels, fenêtre en années civiles)', async () => {
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph' });

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(profile).toMatchObject({
      source: 'grapeminds',
      status: 'ok',
      message: null,
      match: { id: 101, producer: 'Domaine du Vallon', region: 'Rhône', country: 'fr', color: 'red', lwin: '1012345', confidence: 'probable' },
      grapes: ['Syrah'],
      description: 'Syrah de coteaux schisteux.',
      tastingNotes: 'Fruits noirs, poivre.',
      contentLanguage: 'fr',
      pairings: ['Agneau rôti.'],
      flavorProfile: { sweetness: 1, acidity: 6, tannins: 7, alcohol: 6, body: 7, finish: 7 },
      drinkWindow: { fromYear: 2021, toYear: 2030, statement: 'À ouvrir après quelques années.', generating: false },
      drinkWindowNote: null,
      quota: { monthlyLimit: 250, monthlyRemaining: 200 },
      attribution: { label: 'Données grapeminds', url: 'https://grapeminds.eu' },
      fetchedAt: NOW.toISOString(),
    });
    expect(profile.candidates.map((c) => c.id)).toEqual([101, 100]);
  });

  it('vin choisi (id) : pas de recherche, confiance « choisi »', async () => {
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: '2018', grapemindsId: 100 });
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/public/v1/wines/100', '/public/v1/drinking-periods/100']);
    expect(profile.match).toMatchObject({ id: 100, confidence: 'choisi' });
    expect(profile.candidates).toEqual([]);
  });

  it("langue de l'utilisateur : en-têtes, fenêtre et textes dans cette langue (sinon français)", async () => {
    const spanish = {
      data: {
        ...WINE.data,
        tasting_notes: [
          { text: 'Fruits noirs, poivre.', language: 'fr' },
          { text: 'Fruta negra, pimienta.', language: 'es' },
        ],
      },
    };
    const fetch = routes({ '/wines/101': () => new Response(JSON.stringify(spanish), { headers: HEADERS }) });
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph', lang: 'es' });
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls.every(([, init]) => (init.headers as Record<string, string>)['Accept-Language'] === 'es')).toBe(true);
    expect(calls.map(([url]) => url).find((url) => url.includes('/drinking-periods/'))).toContain('lang=es');
    expect(profile.tastingNotes).toBe('Fruta negra, pimienta.');
    // Description publiée seulement en français : signalée comme non traduite.
    expect(profile.contentLanguage).toBe('fr');

    const french = await service(routes()).profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph' });
    expect(french.tastingNotes).toBe('Fruits noirs, poivre.');
  });

  it('Único Reserva Especial : la fiche d\'Único n\'est jamais présentée comme sûre', async () => {
    const unico = {
      data: [{ ...SEARCH.data[0], id: 200, display_name: 'Vega Sicilia, Único', producer_name: 'Vega Sicilia', producer_title: null, producer_display_name: 'Vega Sicilia' }],
    };
    const fetch = routes({
      '/wines/search': () => new Response(JSON.stringify(unico), { headers: HEADERS }),
      '/wines/200': () => new Response(JSON.stringify({ data: { ...WINE.data, id: 200, display_name: 'Vega Sicilia, Único' } }), { headers: HEADERS }),
      '/drinking-periods/200': () => new Response(JSON.stringify({ ...DRINK, wine_id: 200 }), { headers: HEADERS }),
    });
    const profile = await service(fetch).profile({ name: 'Vega Sicilia Único Reserva Especial', vintage: '2009', lang: 'es' });
    expect(profile.match?.confidence).not.toBe('probable');
    if (profile.match) expect(profile.message).toMatch(/à confirmer/);
  });

  it('non millésimé : aucune fenêtre ni appel drinking-periods, avec explication', async () => {
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: 'NV', appellation: 'Saint-Joseph' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(profile.drinkWindow).toBeNull();
    expect(profile.drinkWindowNote).toMatch(/non millésimé/);
  });

  it('fenêtre en cours de génération : generating = true, statut global ok', async () => {
    const fetch = routes({
      '/drinking-periods/101': () => new Response(JSON.stringify({ error: 'Generating', generating: true }), { status: 404, headers: HEADERS }),
    });
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph' });
    expect(profile.status).toBe('ok');
    expect(profile.drinkWindow).toEqual({ fromYear: null, toYear: null, statement: null, generating: true });
    expect(profile.drinkWindowNote).toMatch(/30 s/);
  });

  it('rapprochement trop faible : introuvable, candidats proposés, aucune fiche chargée', async () => {
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Cornas Les Chaillots', vintage: '2018' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(profile.status).toBe('introuvable');
    expect(profile.match).toBeNull();
    expect(profile.candidates).toHaveLength(2);
    expect(profile.message).toMatch(/choisissez/);
  });

  it('rapprochement incertain : fiche chargée avec avertissement', async () => {
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Saint-Joseph', vintage: '2018' });
    expect(profile.match?.confidence).toBe('incertain');
    expect(profile.message).toMatch(/à confirmer/);
  });

  it('sans clé : non-configure sans aucun appel', async () => {
    vi.stubEnv('GRAPEMINDS_API_KEY', '');
    const fetch = routes();
    const profile = await service(fetch).profile({ name: 'Terres de Schistes', vintage: '2018' });
    expect(profile.status).toBe('non-configure');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('propage quota-epuise et non-autorise', async () => {
    const exhausted = routes({
      '/wines/search': () => new Response(JSON.stringify({ message: 'Too Many Attempts.' }), { status: 429, headers: { ...HEADERS, 'X-Monthly-Remaining': '0', 'Retry-After': '3600' } }),
    });
    expect((await service(exhausted).profile({ name: 'Terres de Schistes', vintage: '2018' })).status).toBe('quota-epuise');

    const denied = routes({ '/wines/search': () => new Response('{}', { status: 401, headers: HEADERS }) });
    const profile = await service(denied).profile({ name: 'Terres de Schistes', vintage: '2018' });
    expect(profile.status).toBe('non-autorise');
    expect(JSON.stringify(profile)).not.toContain(FAKE_KEY);
  });

  it('une deuxième consultation identique est servie par le cache (aucun appel)', async () => {
    const fetch = routes();
    const profiles = service(fetch);
    await profiles.profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph' });
    await profiles.profile({ name: 'Terres de Schistes', vintage: '2018', appellation: 'Saint-Joseph' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});

describe('grapeminds : consultation à la demande uniquement', () => {
  it('route Nest protégée par session et limitée à 10 appels / minute', () => {
    const handler = MarketController.prototype.wineProfile;
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(JwtAuthGuard);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(10);
  });

  it('source déclarée au registre mais jamais synchronisée (aucun connecteur)', () => {
    expect(sourceDefinition('grapeminds')).toMatchObject({ kind: 'referentiel', access: 'cle_api', requiredEnv: ['GRAPEMINDS_API_KEY'], produces: [] });
    expect(createConnectors().map((connector) => connector.id)).not.toContain('grapeminds');
  });
});
