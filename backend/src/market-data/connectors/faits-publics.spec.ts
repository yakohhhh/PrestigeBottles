import { describe, expect, it, vi } from 'vitest';
import { REALIZED_KINDS } from '../contract';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION, type FaitPublic } from '../faits-publics.data';
import { parseTemplateJson } from '../import-template';
import { MarketIngestionService } from '../ingestion.service';
import { MarketSummaryService } from '../market-summary.service';
import { MarketSyncService } from '../market-sync.service';
import { WineMatcher } from '../matcher';
import { REFERENTIEL_WINES } from '../referentiel.data';
import { sourceDefinition } from '../registry';
import { MemoryMarketStore } from '../testing/memory-store';
import type { SyncContext } from '../types';
import { FAITS_PUBLICS_SOURCE_ID, FaitsPublicsConnector, fxSeriesWindows } from './faits-publics.connector';
import { FrankfurterClient, mapFrankfurterSeries } from './frankfurter.connector';

/** Lendemain de la version du jeu : aucune ligne n'est « dans le futur ». */
const NOW = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
const DAY = 86_400_000;

/** Devises publiées par la BCE (taux de référence) : conversion possible à la date de la vente. */
const ECB_CURRENCIES = new Set(['EUR', 'USD', 'GBP', 'CHF', 'HKD', 'SGD', 'JPY', 'AUD', 'CAD', 'CNY', 'SEK', 'NOK', 'DKK', 'NZD', 'KRW', 'ZAR']);
/** Premier jour des taux de référence de la BCE. */
const FIRST_ECB_DAY = '1999-01-04';
const FORMATS = new Set(['demi-bouteille', 'bouteille', 'magnum', 'double-magnum', 'jeroboam', 'rehoboam', 'mathusalem', 'imperiale']);
const ALLOWED_KEYS = new Set<string>([
  'wine_name', 'producer', 'vintage', 'wine_type', 'kind', 'price', 'currency', 'format', 'lot_quantity',
  'includes_buyer_premium', 'buyer_premium_pct', 'buyer_premium_basis', 'includes_vat', 'observed_at', 'country', 'venue', 'sale_name',
  'lot_number', 'url', 'external_ref', 'license', 'source_title', 'source_published_at', 'notes',
]);
/** Pages exclues par principe (CGU interdisant la réutilisation, prix agrégés, base participative). */
const FORBIDDEN_PAGES = [/(^|\.)vivino\.com$/, /(^|\.)cellartracker\.com$/];

/** Taux fictifs stables (1 EUR = x devise) servis par le Frankfurter simulé. */
const FAKE_RATES: Record<string, number> = {
  USD: 1.1, GBP: 0.85, CHF: 0.95, HKD: 8.6, SGD: 1.45, JPY: 160, AUD: 1.65, CAD: 1.5, CNY: 7.8, SEK: 11.4, NOK: 11.7, DKK: 7.46, NZD: 1.8, KRW: 1480, ZAR: 20,
};

/** Frankfurter simulé : séries `/{début}..{fin}` (jours ouvrés) ; toute requête date par date échoue (repli détecté). */
function fakeFrankfurter() {
  const series: string[] = [];
  const single: string[] = [];
  const fetchMock = vi.fn(async (url: string) => {
    const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
    if (!match) {
      single.push(url);
      return new Response('{"message":"indisponible"}', { status: 503 });
    }
    series.push(url);
    const [, start, end, symbols] = match;
    const rates: Record<string, Record<string, number>> = {};
    for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY) {
      const day = new Date(t);
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      rates[day.toISOString().slice(0, 10)] = Object.fromEntries(symbols.split(',').map((code) => [code, FAKE_RATES[code]]));
    }
    return new Response(JSON.stringify({ amount: 1, base: 'EUR', start_date: start, end_date: end, rates }), { status: 200 });
  });
  return { fetchMock, series, single };
}

function context(fetchImpl: SyncContext['fetch']): SyncContext {
  return {
    deadline: Date.now() + 60_000,
    fetch: fetchImpl,
    sleep: async () => {},
    now: () => NOW,
    trackedWines: async () => [],
    latestFxRates: async () => ({}),
    lastSyncAt: null,
  };
}

const referentielWine = (row: FaitPublic) => REFERENTIEL_WINES.find((wine) => wine.name === row.wine_name && wine.producer === row.producer);

describe('jeu de données « faits publics »', () => {
  it('contient des lignes, toutes complètes, datées, sourcées et dans le périmètre de la source', () => {
    const source = sourceDefinition(FAITS_PUBLICS_SOURCE_ID);
    expect(source).toBeDefined();
    expect(FAITS_PUBLICS.length).toBeGreaterThan(0);
    const problems: string[] = [];
    for (const [index, row] of FAITS_PUBLICS.entries()) {
      const at = `ligne ${index + 1} (${row.external_ref})`;
      const extra = Object.keys(row).filter((key) => !ALLOWED_KEYS.has(key));
      if (extra.length) problems.push(`${at} : champs non prévus ${extra.join(', ')}`);
      if (!row.wine_name?.trim() || !row.producer?.trim()) problems.push(`${at} : vin ou producteur manquant`);
      if (!/^(\d{4}|NV)$/.test(row.vintage)) problems.push(`${at} : millésime ${row.vintage}`);
      if (!source!.produces.includes(row.kind)) problems.push(`${at} : nature ${row.kind}`);
      if (!(Number.isFinite(row.price) && row.price > 0)) problems.push(`${at} : prix ${row.price}`);
      if (!ECB_CURRENCIES.has(row.currency)) problems.push(`${at} : devise ${row.currency} sans taux BCE`);
      if (!FORMATS.has(row.format)) problems.push(`${at} : format ${row.format}`);
      if (!(Number.isInteger(row.lot_quantity) && row.lot_quantity >= 1 && row.lot_quantity <= 10_000)) problems.push(`${at} : lot ${row.lot_quantity}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.observed_at) || row.observed_at < FIRST_ECB_DAY || row.observed_at > FAITS_PUBLICS_VERSION) {
        problems.push(`${at} : date ${row.observed_at}`);
      }
      if (row.vintage !== 'NV' && Number(row.vintage) > Number(row.observed_at.slice(0, 4))) problems.push(`${at} : millésime postérieur à la vente`);
      if (row.country !== undefined && !/^[A-Z]{2}$/.test(row.country)) problems.push(`${at} : pays ${row.country}`);
      if (!row.venue?.trim()) problems.push(`${at} : lieu manquant`);
      if (!row.license?.trim() || !row.source_title?.trim()) problems.push(`${at} : licence ou titre de la source manquant`);
      let host = '';
      try {
        const url = new URL(row.url);
        host = url.hostname;
        if (url.protocol !== 'https:') problems.push(`${at} : URL non https`);
      } catch {
        problems.push(`${at} : URL invalide`);
      }
      if (FORBIDDEN_PAGES.some((pattern) => pattern.test(host))) problems.push(`${at} : source exclue ${host}`);
      if (/wine-searcher\.com$/.test(host) && !new URL(row.url).pathname.startsWith('/m/')) problems.push(`${at} : page de prix Wine-Searcher`);
      const auction = row.kind === 'enchere_frais_inclus' || row.kind === 'enchere_marteau';
      if (auction && row.includes_buyer_premium !== (row.kind === 'enchere_frais_inclus')) problems.push(`${at} : frais acheteur incohérents`);
      // Frais lus sur la page ou déduits : toujours dit pour une enchère, jamais pour une autre nature.
      if (auction !== (row.buyer_premium_basis === 'publie' || row.buyer_premium_basis === 'deduit')) problems.push(`${at} : origine des frais acheteur`);
      if (row.buyer_premium_pct !== undefined && (!auction || row.buyer_premium_pct < 0 || row.buyer_premium_pct > 60)) {
        problems.push(`${at} : taux de frais acheteur ${row.buyer_premium_pct}`);
      }
      if (row.kind === 'transaction_bourse' && row.includes_vat !== false) problems.push(`${at} : transaction de bourse sans TVA déclarée (in bond = HT)`);
      if (row.kind === 'prix_marchand' && row.includes_vat !== true) problems.push(`${at} : prix public sans TVA déclarée (TTC)`);
    }
    expect(problems).toEqual([]);
  });

  it('a une référence stable unique par ligne (clé de déduplication) et aucun doublon de fait', () => {
    const refs = FAITS_PUBLICS.map((row) => row.external_ref);
    expect(refs.every((ref) => ref.trim().length > 0 && ref.length <= 200)).toBe(true);
    expect(new Set(refs).size).toBe(refs.length);
    const facts = FAITS_PUBLICS.map((row) => [row.wine_name, row.vintage, row.kind, row.venue, row.observed_at, row.lot_number ?? '', row.format, row.price].join('|'));
    expect(facts.length - new Set(facts).size).toBe(0);
  });

  it('Lyon Enchères : lieu de la salle publié sur la page de la vente, référence de déduplication inchangée (#332)', () => {
    // Ventes 3905 et 3932 tenues à l'Annexe de Corbas (encadré d'adresse de leur page), relevées « Lyon »
    // avant #332. Seul le libellé du lieu est corrigé : l'`external_ref` reste celle du relevé, clé de déduplication.
    const rows = FAITS_PUBLICS.filter((row) => /lyon-encheres\.fr\/fr\/(auction|lot)-(3905|3932)-/.test(row.url));
    expect(rows).toHaveLength(11);
    for (const row of rows) expect(row.venue).toMatch(/, Corbas$/);
    const collecteur = rows.filter((row) => row.venue === 'Lyon Enchères (Hôtel des Ventes de Lyon), Corbas');
    expect(collecteur).toHaveLength(8);
    for (const row of collecteur) expect(row.external_ref.startsWith('lyon-encheres-hotel-des-ventes-de-lyon-lyon:')).toBe(true);
  });

  it('désigne exactement un vin du référentiel, de même type, sans appariement approché', async () => {
    const store = MemoryMarketStore.withReferentiel();
    const matcher = new WineMatcher(await store.loadWineIndex(), async () => []);
    const problems: string[] = [];
    for (const row of FAITS_PUBLICS) {
      const wine = referentielWine(row);
      if (!wine) {
        problems.push(`${row.external_ref} : ${row.producer} / ${row.wine_name} absent du référentiel`);
        continue;
      }
      if (wine.wineType !== row.wine_type) problems.push(`${row.external_ref} : type ${row.wine_type} ≠ ${wine.wineType}`);
      const match = await matcher.match({ wineName: row.wine_name, producer: row.producer }, { fuzzy: false });
      if (!match || matcher.entry(match.wineId)?.name !== row.wine_name) problems.push(`${row.external_ref} : appariement exact impossible`);
    }
    expect(problems).toEqual([]);
  });

  it('passe le gabarit d\'import sans aucun refus (mêmes contrôles qu\'un import administrateur)', () => {
    const parsed = parseTemplateJson(FAITS_PUBLICS as unknown, { allowedKinds: sourceDefinition(FAITS_PUBLICS_SOURCE_ID)!.produces, now: NOW });
    expect(parsed.errors).toEqual([]);
    expect(parsed.observations).toHaveLength(FAITS_PUBLICS.length);
  });
});

describe('taux BCE en série', () => {
  it('une plage par année civile, de 7 jours avant la première date à la dernière, devises de l\'année', () => {
    expect(
      fxSeriesWindows([
        { currency: 'USD', observedAt: '2024-11-14T00:00:00.000Z' },
        { currency: 'HKD', observedAt: '2024-01-03T00:00:00.000Z' },
        { currency: 'EUR', observedAt: '2023-06-01T00:00:00.000Z' },
        { currency: 'gbp', observedAt: '2025-03-10T00:00:00.000Z' },
        { currency: 'USD', observedAt: 'pas une date' },
      ]),
    ).toEqual([
      { start: '2023-12-27', end: '2024-11-14', symbols: ['HKD', 'USD'] },
      { start: '2025-03-03', end: '2025-03-10', symbols: ['GBP'] },
    ]);
  });

  it('lit la réponse Frankfurter « début..fin » jour par jour', () => {
    expect(
      mapFrankfurterSeries({ base: 'EUR', rates: { '2024-01-02': { USD: 1.0956, GBP: 0.86 }, '2024-01-03': { USD: 1.0919, XX: -1 } } }),
    ).toEqual([
      { currency: 'USD', date: '2024-01-02', ratePerEur: 1.0956, source: 'BCE via Frankfurter' },
      { currency: 'GBP', date: '2024-01-02', ratePerEur: 0.86, source: 'BCE via Frankfurter' },
      { currency: 'USD', date: '2024-01-03', ratePerEur: 1.0919, source: 'BCE via Frankfurter' },
    ]);
    expect(mapFrankfurterSeries({ base: 'USD', rates: { '2024-01-02': { EUR: 0.9 } } })).toEqual([]);
  });

  it('le client demande la plage en une seule requête', async () => {
    const { fetchMock, series } = fakeFrankfurter();
    const rates = await new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }).series('2024-01-01', '2024-01-07', ['USD']);
    expect(series).toEqual(['https://api.frankfurter.dev/v1/2024-01-01..2024-01-07?base=EUR&symbols=USD']);
    expect(rates.map((r) => r.date)).toEqual(['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05']);
  });
});

describe('connecteur faits-publics', () => {
  it('toujours configuré, phase « prix »', () => {
    const connector = new FaitsPublicsConnector();
    expect([connector.id, connector.phase, connector.isConfigured(), connector.missingConfiguration()]).toEqual(['faits-publics', 'prix', true, []]);
  });

  it('rend chaque ligne avec sa TVA déclarée, sa page source et les taux BCE de toutes les dates (une requête par année)', async () => {
    const { fetchMock, series, single } = fakeFrankfurter();
    const output = await new FaitsPublicsConnector().fetch(context(fetchMock));
    expect(output.itemsFetched).toBe(FAITS_PUBLICS.length);
    expect(output.rejected).toEqual([]);
    expect(output.warnings).toBeUndefined();
    expect(output.observations).toHaveLength(FAITS_PUBLICS.length);
    expect(series).toHaveLength(fxSeriesWindows(output.observations!).length);
    expect(single).toEqual([]);

    for (const observation of output.observations!) {
      const row = FAITS_PUBLICS[observation.line! - 1];
      expect(observation.includesVat ?? undefined).toBe(row.includes_vat);
      expect(observation.raw).toMatchObject({
        jeu_de_donnees: FAITS_PUBLICS_VERSION,
        source_title: row.source_title,
        frais_acheteur: row.buyer_premium_basis ?? null,
      });
      expect(observation.url).toBe(row.url);
      if (row.currency === 'EUR') continue;
      // Un taux publié dans les 7 jours précédant (ou le jour de) la vente.
      const day = row.observed_at;
      const covered = output.fxRates!.some(
        (rate) => rate.currency === row.currency && rate.date <= day && Date.parse(day) - Date.parse(rate.date) <= 7 * DAY,
      );
      expect([row.external_ref, covered]).toEqual([row.external_ref, true]);
    }
  });

  it('Frankfurter indisponible : les lignes sont rendues avec un avertissement (repli date par date à l\'ingestion)', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 400 }));
    const output = await new FaitsPublicsConnector().fetch(context(fetchMock));
    expect(output.observations).toHaveLength(FAITS_PUBLICS.length);
    expect(output.fxRates).toEqual([]);
    expect(output.warnings?.length).toBe(fxSeriesWindows(output.observations!).length);
    expect(output.warnings?.[0]).toMatch(/^Taux BCE \d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2} indisponibles, repli date par date/);
  });

  it('vérifie la légalité à la date de synchronisation : fiches relues par une personne (#263) valables 12 mois, puis refusées (revue de #225)', async () => {
    const { fetchMock } = fakeFrankfurter();
    // Au lendemain de la fin provisoire, le jeu passe encore : toutes ses sources ont été relues le 2026-11-27.
    const afterProvisional = await new FaitsPublicsConnector().fetch({ ...context(fetchMock), now: () => new Date('2027-01-01T12:00:00Z') });
    expect(afterProvisional.rejected).toEqual([]);
    expect(afterProvisional.dataset?.externalRefs).toHaveLength(FAITS_PUBLICS.length);
    const lastDay = await new FaitsPublicsConnector().fetch({ ...context(fetchMock), now: () => new Date('2027-11-26T12:00:00Z') });
    expect(lastDay.rejected).toEqual([]);

    const after = await new FaitsPublicsConnector().fetch({ ...context(fetchMock), now: () => new Date('2027-11-27T12:00:00Z') });
    expect(after.observations).toEqual([]);
    expect(after.rejected).toHaveLength(FAITS_PUBLICS.length);
    expect(after.rejected?.every((item) => item.reason === 'source_sans_fiche_valide' && item.detail?.includes('plus de 12 mois'))).toBe(true);
    // Hors du jeu déclaré : les observations déjà écrites seront exclues.
    expect(after.dataset).toEqual({ externalRefs: [], version: FAITS_PUBLICS_VERSION });
  });

  it('une ligne hors gabarit est refusée avec son numéro, les autres passent', async () => {
    const [first] = FAITS_PUBLICS;
    const rows: FaitPublic[] = [first, { ...first, external_ref: `${first.external_ref}|test`, url: 'http://exemple.org/page' }];
    const { fetchMock } = fakeFrankfurter();
    const output = await new FaitsPublicsConnector(rows, 'test').fetch(context(fetchMock));
    expect(output.observations).toHaveLength(1);
    expect(output.rejected).toEqual([{ reason: 'ligne_invalide', detail: 'url doit commencer par https://', line: 2 }]);
  });
});

describe('synchronisation complète (stockage en mémoire, référentiel de départ)', () => {
  function setup() {
    const store = MemoryMarketStore.withReferentiel();
    const { fetchMock, series, single } = fakeFrankfurter();
    const sync = new MarketSyncService(
      store,
      [new FaitsPublicsConnector()],
      new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} })),
      new MarketSummaryService(store),
      { fetch: fetchMock, sleep: async () => {}, now: () => NOW, databaseConfigured: () => true },
    );
    return { store, sync, series, single };
  }

  it('écrit toutes les lignes (aucun refus), traçables jusqu\'à leur page source, puis rejoue sans doublon', async () => {
    const { store, sync, single } = setup();
    const [first] = await sync.runDue();
    expect(first).toMatchObject({ sourceId: 'faits-publics', status: 'succes', itemsFetched: FAITS_PUBLICS.length, itemsInserted: FAITS_PUBLICS.length, itemsRejected: 0 });
    expect(single).toEqual([]); // tous les taux venaient des séries

    const stored = store.observations.filter((o) => o.source_id === 'faits-publics');
    expect(stored).toHaveLength(FAITS_PUBLICS.length);
    for (const observation of stored) {
      expect(observation.url).toMatch(/^https:\/\//);
      expect(observation.license.length).toBeGreaterThan(0);
      expect(observation.dedup_key.startsWith('faits-publics:')).toBe(true);
      expect(observation.price_eur_75cl).toBeGreaterThanOrEqual(50);
    }
    expect(store.sources.find((s) => s.id === 'faits-publics')).toMatchObject({ lastStatus: 'succes', observationsCount: FAITS_PUBLICS.length });

    // Même jeu : chaque ligne est reconnue à l'identique (empreinte), aucune n'est réécrite.
    const [replay] = await sync.run('faits-publics');
    expect(replay).toMatchObject({ status: 'succes', itemsInserted: 0, itemsUpdated: 0, itemsRejected: 0 });
    expect(replay.steps.find((step) => step.name === 'stockage')!.details).toMatchObject({ inchangees: FAITS_PUBLICS.length });
    expect(store.observations.filter((o) => o.source_id === 'faits-publics')).toHaveLength(FAITS_PUBLICS.length);
  });

  it('à l’échéance des fiches (12 mois après la relecture du 2026-11-27, #263), toutes les observations sont exclues et les cotes recalculées', async () => {
    const store = MemoryMarketStore.withReferentiel();
    const { fetchMock } = fakeFrankfurter();
    let now = NOW;
    const sync = new MarketSyncService(
      store,
      [new FaitsPublicsConnector()],
      new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} })),
      new MarketSummaryService(store),
      { fetch: fetchMock, sleep: async () => {}, now: () => now, databaseConfigured: () => true },
    );
    await sync.run('faits-publics');
    const own = () => store.observations.filter((o) => o.source_id === 'faits-publics');
    expect(own().every((o) => !o.excluded)).toBe(true);

    now = new Date('2027-11-27T12:00:00Z');
    const [run] = await sync.run('faits-publics');
    expect(run).toMatchObject({ itemsFetched: FAITS_PUBLICS.length, itemsInserted: 0, itemsRejected: FAITS_PUBLICS.length });
    expect(run.rejectionReasons).toEqual({ source_sans_fiche_valide: FAITS_PUBLICS.length });
    expect(own().every((o) => o.excluded && o.exclusion_reason?.startsWith('retirée du jeu de données'))).toBe(true);
    expect([...store.summaries.values()].filter((summary) => summary.basis === 'ventes-comparables')).toEqual([]);
  });

  it('une cote n\'est publiée qu\'avec au moins 3 lots de 3 ventes distinctes en 36 mois ; les prix publics restent un contexte', async () => {
    const { store, sync } = setup();
    await sync.runDue();
    const realized = new Set<string>(REALIZED_KINDS);
    const byVintage = new Map<string, { lots: number; sales: Set<string>; retail: number }>();
    for (const observation of store.observations) {
      const entry = byVintage.get(observation.wine_vintage_id) ?? { lots: 0, sales: new Set<string>(), retail: 0 };
      const age = NOW.getTime() - Date.parse(observation.observed_at);
      // Prix in bond (bourse, hors droits et TVA) : pas dans la cote (#199).
      const inBond = observation.kind === 'transaction_bourse' && observation.includes_vat === false;
      if (realized.has(observation.kind) && !inBond && age <= 3 * 365 * DAY) {
        entry.lots += 1;
        // Vente distincte, recomptée ici sans le code de production : maison (début du lieu publié),
        // jour, vacation sans parenthèses ; une bourse = place + jour.
        const house = (observation.venue ?? '').split(/,|\(| – /)[0].replace(/ (Hong Kong|New York|London|Londres|Paris|Los Angeles)$/, '').trim().toLowerCase();
        const vacation = observation.kind === 'transaction_bourse' ? '' : (observation.sale_name ?? '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
        entry.sales.add(`${house}|${observation.observed_at.slice(0, 10)}|${vacation}`);
      }
      if (observation.kind === 'prix_marchand' && age <= 90 * DAY) entry.retail += 1;
      byVintage.set(observation.wine_vintage_id, entry);
    }
    expect(byVintage.size).toBeGreaterThan(0);
    for (const [vintageId, counts] of byVintage) {
      const summary = store.summaries.get(vintageId);
      expect(summary).toBeDefined();
      const quoted = counts.lots >= 3 && counts.sales.size >= 3;
      expect([vintageId, summary!.basis]).toEqual([vintageId, quoted ? 'ventes-comparables' : 'donnees-insuffisantes']);
      expect([vintageId, summary!.comparables_count]).toEqual([vintageId, counts.sales.size]);
      expect(summary!.retail_offers_count).toBe(counts.retail);
    }
  });
});
