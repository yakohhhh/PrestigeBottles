import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GrapemindsClient, type GrapemindsSearchItem } from './grapeminds';
import { matchTokens, pickGrapemindsMatch, PROBABLE_THRESHOLD } from './grapeminds-match';
import { wineNameTokens } from '../../market/wine-name';
import { REFERENTIEL_WINES } from '../referentiel.data';

/** Clé factice : la vraie clé ne figure jamais dans les tests. */
const FAKE_KEY = 'gm-test-0123456789abcdef';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

const QUOTA_HEADERS = { 'X-Monthly-Limit': '250', 'X-Monthly-Used': '10', 'X-Monthly-Remaining': '240' };

/** Résultat de recherche synthétique, même forme que `GET /wines/search`. */
function item(id: number, displayName: string, producer: string, color = 'red'): GrapemindsSearchItem {
  return {
    id,
    lwin: null,
    display_name: displayName,
    color,
    residual_sugar: null,
    producer_name: producer,
    producer_title: null,
    producer_display_name: producer,
  };
}

describe('GrapemindsClient', () => {
  beforeEach(() => {
    vi.stubEnv('GRAPEMINDS_API_KEY', FAKE_KEY);
    vi.stubEnv('GRAPEMINDS_API_URL', 'https://grapeminds.test/public/v1');
  });
  afterEach(() => vi.unstubAllEnvs());

  it("n'appelle rien sans clé (statut non-configure)", async () => {
    vi.stubEnv('GRAPEMINDS_API_KEY', '');
    const fetch = vi.fn();
    const client = new GrapemindsClient({ fetch });
    expect(client.configured()).toBe(false);
    expect((await client.search('Chateau Margaux')).status).toBe('non-configure');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('envoie la clé en Bearer, Accept JSON et Accept-Language fr, puis lit le quota', async () => {
    const fetch = vi.fn(async () => jsonResponse({ data: [item(1, 'Krug, Grande Cuvée', 'Krug', 'white')], meta: { count: 1 } }, 200, QUOTA_HEADERS));
    const client = new GrapemindsClient({ fetch });
    const result = await client.search('Krug Grande Cuvée', 10);

    expect(result.status).toBe('ok');
    expect(result.data).toHaveLength(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://grapeminds.test/public/v1/wines/search?q=Krug+Grande+Cuv%C3%A9e&limit=10');
    expect(url).not.toContain(FAKE_KEY);
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${FAKE_KEY}`, Accept: 'application/json', 'Accept-Language': 'fr' });
    expect(client.quota()).toEqual({ monthlyLimit: 250, monthlyRemaining: 240 });
  });

  it('sert le cache mémoire sans nouvel appel (clé chemin + langue)', async () => {
    const fetch = vi.fn(async () => jsonResponse({ data: { id: 7, display_name: 'X, Y', color: 'red' } }, 200, QUOTA_HEADERS));
    const client = new GrapemindsClient({ fetch });
    const first = await client.wine(7);
    const second = await client.wine(7);
    expect(first.status).toBe('ok');
    expect(second).toMatchObject({ status: 'ok', cached: true });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(client.callsMade).toBe(1);
  });

  it("expire le cache après le TTL et borne le nombre d'entrées", async () => {
    vi.stubEnv('GRAPEMINDS_CACHE_TTL_MS', '1000');
    vi.stubEnv('GRAPEMINDS_CACHE_MAX_ENTRIES', '2');
    let now = 1_000_000;
    const fetch = vi.fn(async (url: string) => jsonResponse({ data: { id: Number(url.split('/').pop()), display_name: 'X, Y' } }));
    const client = new GrapemindsClient({ fetch, now: () => now });
    await client.wine(1);
    await client.wine(2);
    await client.wine(3); // évince 1
    await client.wine(1);
    expect(fetch).toHaveBeenCalledTimes(4);
    now += 2000;
    await client.wine(1);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('fiche sans texte français : gardée 15 min seulement (traduction générée à la demande)', async () => {
    let now = 1_000_000;
    const fetch = vi.fn(async () => jsonResponse({ data: { id: 8, display_name: 'X, Y', description: { text: 'Elegant.', language: 'en' } } }));
    const client = new GrapemindsClient({ fetch, now: () => now });
    await client.wine(8);
    now += 10 * 60 * 1000;
    await client.wine(8);
    expect(fetch).toHaveBeenCalledTimes(1);
    now += 6 * 60 * 1000;
    await client.wine(8);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refuse d\'appeler quand le quota restant atteint GRAPEMINDS_MIN_REMAINING', async () => {
    const fetch = vi.fn(async () => jsonResponse({ data: [] }, 200, { 'X-Monthly-Limit': '250', 'X-Monthly-Remaining': '5' }));
    const client = new GrapemindsClient({ fetch });
    await client.search('Chateau Margaux');
    const blocked = await client.search('Krug Grande Cuvée');
    expect(blocked.status).toBe('quota-epuise');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('429 : une seule nouvelle tentative si Retry-After ≤ 2 s, aucune au-delà', async () => {
    const sleep = vi.fn(async () => undefined);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'Too Many Attempts.', retry_after: 1 }, 429, { 'Retry-After': '1' }))
      .mockResolvedValueOnce(jsonResponse({ data: [] }, 200, QUOTA_HEADERS));
    const client = new GrapemindsClient({ fetch, sleep });
    expect((await client.search('Chateau Margaux')).status).toBe('ok');
    expect(sleep).toHaveBeenCalledWith(1000);
    expect(fetch).toHaveBeenCalledTimes(2);

    const slow = vi.fn(async () => jsonResponse({ message: 'Too Many Attempts.', retry_after: 40 }, 429, { 'Retry-After': '40' }));
    const limited = new GrapemindsClient({ fetch: slow, sleep });
    const result = await limited.search('Chateau Margaux');
    expect(result.status).toBe('indisponible');
    expect(result.message).toMatch(/40 s/);
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it('429 avec quota mensuel à zéro : quota-epuise', async () => {
    const fetch = vi.fn(async () => jsonResponse({ message: 'Too Many Attempts.' }, 429, { 'Retry-After': '1', 'X-Monthly-Remaining': '0' }));
    const client = new GrapemindsClient({ fetch, sleep: async () => undefined });
    expect((await client.search('Chateau Margaux')).status).toBe('quota-epuise');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('401 → non-autorise, réseau → indisponible, sans jamais exposer la clé', async () => {
    const unauthorized = new GrapemindsClient({ fetch: async () => jsonResponse({ message: `bad token ${FAKE_KEY}` }, 401) });
    const denied = await unauthorized.search('Chateau Margaux');
    expect(denied.status).toBe('non-autorise');
    expect(JSON.stringify(denied)).not.toContain(FAKE_KEY);

    const offline = new GrapemindsClient({
      fetch: async () => {
        throw new Error(`connect ECONNREFUSED Authorization: Bearer ${FAKE_KEY}`);
      },
    });
    const down = await offline.wine(1);
    expect(down.status).toBe('indisponible');
    expect(JSON.stringify(down)).not.toContain(FAKE_KEY);
    expect(down.message).toMatch(/erreur réseau/);
  });

  it('404 « generating » : contenu en génération, jamais mis en cache', async () => {
    const fetch = vi.fn(async () => jsonResponse({ error: 'Drinking period is being generated', generating: true }, 404));
    const client = new GrapemindsClient({ fetch });
    const first = await client.drinkingPeriod(42);
    expect(first).toMatchObject({ status: 'introuvable', generating: true });
    await client.drinkingPeriod(42);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toContain('/drinking-periods/42?lang=fr');
  });

  it("refuse une recherche de moins de 3 caractères sans appel", async () => {
    const fetch = vi.fn();
    const client = new GrapemindsClient({ fetch });
    expect((await client.search('ab')).status).toBe('introuvable');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('pickGrapemindsMatch', () => {
  // Ordre réel renvoyé par grapeminds pour « Chateau Margaux » (libellés seulement).
  const MARGAUX_RESULTS = [
    item(1, 'Michel Reybier, Pavillon Rouge du Château Margaux', 'Michel Reybier'),
    item(2, 'Pavillon Leoville Poyferre, Pavillon Blanc de Château Margaux', 'Pavillon Leoville Poyferre', 'white'),
    item(3, 'Chateau Margaux, Pavillon Blanc', 'Chateau Margaux', 'white'),
    item(4, 'Chateau Margaux, Chateau Rauzan-Gassies', 'Chateau Margaux'),
    item(5, 'Château Labegorce Margaux, Château Labegorce Margaux', 'Château Labegorce Margaux'),
  ];

  it('normalise accents, tirets et virgules', () => {
    expect(matchTokens('Château Rauzan-Gassies, Saint-Joseph')).toEqual(['chateau', 'rauzan', 'gassies', 'saint', 'joseph']);
  });

  it("ne prend jamais le premier résultat : sans le grand vin, « Château Margaux » reste incertain", () => {
    const match = pickGrapemindsMatch({ name: 'Château Margaux' }, MARGAUX_RESULTS);
    expect(match.best?.id).not.toBe(1);
    expect(match.confidence).toBe('incertain');
    expect(match.candidates).toHaveLength(5);
    // Pavillon Rouge / Blanc : mots distinctifs absents de la demande → derniers.
    expect(match.candidates.slice(-3).map((c) => c.item.id).sort()).toEqual([1, 2, 3]);
  });

  it('retrouve le grand vin quand il figure parmi les résultats, même classé entre parenthèses', () => {
    // Libellés relevés avec `limit=10` : le grand vin n'arrive qu'en 9e position.
    const results = [
      ...MARGAUX_RESULTS,
      item(7, 'Chateau Margaux, Chateau Marsau', 'Chateau Margaux'),
      item(8, 'Château Labegorce Margaux, Château Labégorce', 'Château Labegorce Margaux'),
      item(6, 'Chateau Margaux, Château Margaux (Premier Grand Cru Classé)', 'Chateau Margaux'),
    ];
    const match = pickGrapemindsMatch({ name: 'Château Margaux' }, results);
    expect(match.best?.id).toBe(6);
    expect(match.confidence).toBe('probable');
    expect(match.score).toBeGreaterThanOrEqual(PROBABLE_THRESHOLD);
  });

  it('distingue Pavillon Rouge et Pavillon Blanc', () => {
    expect(pickGrapemindsMatch({ name: 'Pavillon Rouge du Château Margaux' }, MARGAUX_RESULTS)).toMatchObject({
      best: { id: 1 },
      confidence: 'probable',
    });
    // Le producteur départage les deux « Pavillon Blanc ».
    expect(pickGrapemindsMatch({ name: 'Pavillon Blanc', producer: 'Château Margaux' }, MARGAUX_RESULTS)).toMatchObject({
      best: { id: 3 },
      confidence: 'probable',
    });
  });

  it('rapproche Rauzan-Gassies malgré un producteur erroné', () => {
    const match = pickGrapemindsMatch({ name: 'Château Rauzan-Gassies' }, MARGAUX_RESULTS);
    expect(match.best?.id).toBe(4);
    expect(match.confidence).toBe('probable');
  });

  it("utilise l'appellation pour une cuvée (Terres de Schistes, Saint-Joseph)", () => {
    const results = [
      item(10, 'Domaine des Coteaux, Saint-Joseph Rouge', 'Domaine des Coteaux'),
      item(11, 'Domaine du Vallon, Saint-Joseph Terres de Schistes', 'Domaine du Vallon'),
      item(12, 'Vignobles Durand, Terres de Granit', 'Vignobles Durand'),
    ];
    const match = pickGrapemindsMatch({ name: 'Terres de Schistes', appellation: 'Saint-Joseph' }, results);
    expect(match).toMatchObject({ best: { id: 11 }, confidence: 'probable' });
    expect(match.candidates[0].item.id).toBe(11);
  });

  it('Krug Grande Cuvée : ni le rosé ni le Clos du Mesnil', () => {
    const results = [
      item(20, 'Krug, Rosé', 'Krug', 'rose'),
      item(21, 'Krug, Clos du Mesnil', 'Krug', 'white'),
      item(22, 'Krug, Grande Cuvée', 'Krug', 'white'),
      item(23, 'Krug, Grande Cuvée 170ème Édition', 'Krug', 'white'),
    ];
    const match = pickGrapemindsMatch({ name: 'Krug Grande Cuvée' }, results);
    expect(match).toMatchObject({ best: { id: 22 }, confidence: 'probable' });
    expect(match.candidates.slice(-2).map((c) => c.item.id).sort()).toEqual([20, 21]);
  });

  it('aucun candidat ou aucun assez proche : pas de vin retenu', () => {
    expect(pickGrapemindsMatch({ name: 'Krug Grande Cuvée' }, [])).toEqual({ best: null, score: 0, confidence: 'incertain', candidates: [] });
    const unrelated = pickGrapemindsMatch({ name: 'Krug Grande Cuvée' }, [item(30, 'Domaine Leflaive, Puligny-Montrachet', 'Domaine Leflaive', 'white')]);
    expect(unrelated.best).toBeNull();
    expect(unrelated.candidates).toHaveLength(1);
  });
});

describe('pickGrapemindsMatch : vins espagnols et cuvées voisines (#220)', () => {
  // Libellés au format grapeminds « Producteur, Cuvée » (aucune donnée réelle reprise).
  const UNICO = item(40, 'Vega Sicilia, Único', 'Vega Sicilia');
  const UNICO_RE = item(41, 'Vega Sicilia, Único Reserva Especial', 'Vega Sicilia');
  const VALBUENA = item(42, 'Vega Sicilia, Valbuena 5°', 'Vega Sicilia');
  const PINGUS = item(43, 'Dominio de Pingus, Pingus', 'Dominio de Pingus');
  const FLOR = item(44, 'Dominio de Pingus, Flor de Pingus', 'Dominio de Pingus');
  const CRISTAL = item(45, 'Louis Roederer, Cristal', 'Louis Roederer', 'white');
  const CRISTAL_ROSE = item(46, 'Louis Roederer, Cristal Rosé', 'Louis Roederer', 'rose');
  const DP = item(47, 'Moët & Chandon, Dom Pérignon', 'Moët & Chandon', 'white');
  const DP_P2 = item(48, 'Moët & Chandon, Dom Pérignon P2', 'Moët & Chandon', 'white');
  const RIOJA_890 = item(49, 'La Rioja Alta, Gran Reserva 890', 'La Rioja Alta');
  const RIOJA_904 = item(50, 'La Rioja Alta, Gran Reserva 904', 'La Rioja Alta');

  it.each([
    ['Vega Sicilia Único Reserva Especial', [UNICO, VALBUENA]],
    ['Flor de Pingus', [PINGUS]],
    ['Pingus', [FLOR]],
    ['Vega Sicilia Único', [UNICO_RE]],
    ['Louis Roederer Cristal Rosé', [CRISTAL]],
    ['Louis Roederer Cristal', [CRISTAL_ROSE]],
    ['Dom Pérignon P2', [DP]],
    ['La Rioja Alta Gran Reserva 904', [RIOJA_890]],
  ] as const)('« %s » sans son vin parmi les résultats : jamais le voisin « probable »', (name, results) => {
    const match = pickGrapemindsMatch({ name }, results);
    expect(match.confidence).toBe('incertain');
  });

  it.each([
    ['Vega Sicilia Único Reserva Especial', [UNICO, UNICO_RE, VALBUENA], 41],
    ['Vega Sicilia Único', [UNICO_RE, UNICO, VALBUENA], 40],
    ['Flor de Pingus', [PINGUS, FLOR], 44],
    ['Pingus', [FLOR, PINGUS], 43],
    ['Louis Roederer Cristal Rosé', [CRISTAL, CRISTAL_ROSE], 46],
    ['Louis Roederer Cristal', [CRISTAL_ROSE, CRISTAL], 45],
    ['Dom Pérignon P2', [DP, DP_P2], 48],
    ['La Rioja Alta Gran Reserva 904', [RIOJA_890, RIOJA_904], 50],
  ] as const)('« %s » parmi ses voisins : le bon vin, « probable »', (name, results, id) => {
    expect(pickGrapemindsMatch({ name }, results)).toMatchObject({ best: { id }, confidence: 'probable' });
  });

  it('mots de propriété espagnols génériques : « Bodegas », « Viña », « Finca » ne font pas le vin', () => {
    expect(matchTokens('Bodegas Vega Sicilia, Viña Tondonia')).toEqual(['bodegas', 'vega', 'sicilia', 'vina', 'tondonia']);
    const results = [
      item(60, 'R. López de Heredia, Viña Tondonia Reserva', 'R. López de Heredia'),
      item(61, 'R. López de Heredia, Viña Tondonia Gran Reserva', 'R. López de Heredia'),
      item(62, 'R. López de Heredia, Viña Bosconia Gran Reserva', 'R. López de Heredia'),
    ];
    expect(pickGrapemindsMatch({ name: 'Viña Tondonia Gran Reserva' }, results)).toMatchObject({ best: { id: 61 }, confidence: 'probable' });
    expect(pickGrapemindsMatch({ name: 'Viña Tondonia Reserva' }, results)).toMatchObject({ best: { id: 60 }, confidence: 'probable' });
    // Sans la Gran Reserva parmi les résultats, la Reserva n'est pas « probable ».
    expect(pickGrapemindsMatch({ name: 'Viña Tondonia Gran Reserva' }, [results[0], results[2]]).confidence).toBe('incertain');
  });
});

describe('pickGrapemindsMatch : vins voisins du référentiel', () => {
  /** Couples réels du référentiel : le nom du premier contient tous les mots du second. */
  const NEIGHBOURS = REFERENTIEL_WINES.flatMap((longer) =>
    REFERENTIEL_WINES.filter((shorter) => {
      if (shorter === longer) return false;
      const big = new Set(wineNameTokens(longer.name));
      const small = wineNameTokens(shorter.name);
      return small.length < big.size && small.every((token) => big.has(token));
    }).map((shorter) => [longer, shorter] as const),
  );
  const asItem = (wine: (typeof REFERENTIEL_WINES)[number], id: number) => item(id, `${wine.producer}, ${wine.name}`, wine.producer);

  it.each(NEIGHBOURS.map(([longer, shorter]) => [longer.name, shorter.name, longer, shorter] as const))(
    '« %s » / « %s » : jamais l\'un « probable » pour l\'autre',
    (_longer, _shorter, longer, shorter) => {
      expect(pickGrapemindsMatch({ name: longer.name }, [asItem(shorter, 1)]).confidence).toBe('incertain');
      expect(pickGrapemindsMatch({ name: shorter.name }, [asItem(longer, 2)]).confidence).toBe('incertain');
      expect(pickGrapemindsMatch({ name: longer.name }, [asItem(shorter, 1), asItem(longer, 2)]).best?.id).toBe(2);
      expect(pickGrapemindsMatch({ name: shorter.name }, [asItem(longer, 2), asItem(shorter, 1)]).best?.id).toBe(1);
    },
  );
});

describe('GrapemindsClient : langue de l\'utilisateur', () => {
  beforeEach(() => {
    vi.stubEnv('GRAPEMINDS_API_KEY', FAKE_KEY);
    vi.stubEnv('GRAPEMINDS_API_URL', 'https://grapeminds.test/public/v1');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('transmet la langue en Accept-Language et dans la fenêtre de dégustation, avec un cache par langue', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes('/drinking-periods/')
        ? jsonResponse({ id: 1, wine_id: 7, lang: 'es', from: 2, to: 10, statement: null })
        : jsonResponse({ data: { id: 7, display_name: 'Vega Sicilia, Único', description: { text: 'Tinto.', language: 'es' } } }),
    );
    const client = new GrapemindsClient({ fetch });
    await client.wine(7, 'es');
    await client.drinkingPeriod(7, 'es');
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][1].headers).toMatchObject({ 'Accept-Language': 'es' });
    expect(calls[1][0]).toContain('/drinking-periods/7?lang=es');

    // Même fiche en français : autre entrée de cache, nouvel appel.
    await client.wine(7, 'es');
    expect(fetch).toHaveBeenCalledTimes(2);
    await client.wine(7, 'fr');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(calls[2][1].headers).toMatchObject({ 'Accept-Language': 'fr' });
  });

  it('langue invalide : repli sur le français, jamais injectée dans l\'URL', async () => {
    const fetch = vi.fn(async () => jsonResponse({ id: 1, wine_id: 7, lang: 'fr', from: 2, to: 10, statement: null }));
    const client = new GrapemindsClient({ fetch });
    await client.drinkingPeriod(7, 'es&x=1');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/drinking-periods/7?lang=fr');
    expect(init.headers).toMatchObject({ 'Accept-Language': 'fr' });
  });
});
