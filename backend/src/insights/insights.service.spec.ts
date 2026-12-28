import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { AnalyticsService } from '../analytics/analytics.service';
import { AlertsService } from '../alerts/alerts.service';
import { matchDecisionRecord } from '../market/match-status';
import { ReportsService } from '../reports/reports.service';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { InsightsService } from './insights.service';
import { matchReferentielWine } from '../market/authenticity';
import { connecteurAvecVentesFictives } from '../market-data/testing/faits-publics-fictifs';
import { createMarketDataServices } from '../market-data/create-services';
import { FAITS_PUBLICS_VERSION } from '../market-data/faits-publics.data';
import { MemoryObservationsSource } from '../market/sources/memory-observations.source';
import { normalizeWineName } from '../market/wine-name';

async function makeService() {
  const bottles = new BottlesService();
  await seedTestCellar(bottles);
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const history = new ValuationHistoryService();
  return { insights: new InsightsService(bottles, market, history), bottles, history };
}

describe('InsightsService (#69/#70/#73/#81)', () => {
  it('compose valorisation marché, confiance, authenticité et reco pour une bouteille saine', async () => {
    const { insights, bottles } = await makeService();
    const petrus = (await bottles.getAllBottles(TEST_OWNER_ID)).find((b) => b.nom === 'Petrus')!;

    const insight = await insights.getBottleInsight(petrus.id, TEST_OWNER_ID);

    expect(insight.valuation.status).toBe('valide');
    expect(insight.valuation.basis).toBe('ventes-comparables');
    expect(insight.valuation.estimatedMid).toBeGreaterThan(3000);
    expect(insight.valuation.sources.length).toBeGreaterThanOrEqual(3);
    expect(insight.confidence.score).toBeGreaterThan(0);
    expect(insight.authenticity.verdict).toBe('ok');
    // Aucune fenêtre de dégustation sourcée et aucune règle de marché déclenchée : pas de conseil inventé (#79).
    expect(insight.recommendation).toBeNull();
    // Liquidité et tendance des ventes (#258), la saisie de la cave de test (liquidite, tendance12m) n'y entre pas.
    expect(insight.valuation.liquidity.salesCount).toBe(insight.valuation.stats.comparablesCount);
    expect(insight.valuation.liquidity.score).not.toBe(petrus.liquidite);
    expect(insight.valuation.liquidity.explanation).toContain('sur 36 mois');
    expect(insight.valuation.trend12m.pct).toBeNull();
  });

  it('suspend la valorisation d\'une bouteille incohérente (#73)', async () => {
    const { insights, bottles } = await makeService();
    const fake = await bottles.createBottle({
      nom: 'Petrus',
      appellation: 'Pomerol',
      region: 'Bourgogne', // incohérent : Petrus est un Pomerol (Bordeaux)
      millesime: '2010',
      quantite: 1,
      valeurUnitaire: 3450,
      confiance: 90,
      liquidite: 80,
      tendance12m: 5,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(fake.id, TEST_OWNER_ID);

    expect(insight.authenticity.verdict).toBe('suspect');
    expect(insight.valuation.status).toBe('suspendue');
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.valuation.statusReason).toContain('suspendue');
    expect(insight.confidence.level).toBe('faible');
    expect(insight.confidence.reasonCodes).toHaveLength(insight.confidence.reasons.length);
    expect(insight.confidence.reasonCodes.at(-1)).toEqual({ code: 'bouteille.suspendue', params: {} });
  });

  it("n'affiche pas de confiance OCR pour une bouteille saisie à la main (#266)", async () => {
    const { insights, bottles } = await makeService();
    const base = {
      nom: 'Domaine Anonyme', appellation: 'Chinon', region: 'Loire' as const, millesime: '2019',
      quantite: 1, valeurUnitaire: 20, confiance: 80, liquidite: 40, tendance12m: 1,
    };
    const manual = await bottles.createBottle(base, TEST_OWNER_ID);
    const scanned = await bottles.createBottle({ ...base, scanEngine: 'tesseract', scanCorrected: false }, TEST_OWNER_ID);

    const manualReasons = (await insights.getBottleInsight(manual.id, TEST_OWNER_ID)).confidence.reasons.join(' ');
    const scannedReasons = (await insights.getBottleInsight(scanned.id, TEST_OWNER_ID)).confidence.reasons.join(' ');
    expect(manualReasons).not.toContain('OCR');
    expect(scannedReasons).toContain('confiance OCR 80%');
  });

  it('la confiance reflète l\'absence de comparables (#70)', async () => {
    const { insights, bottles } = await makeService();
    const unknown = await bottles.createBottle({
      nom: 'Domaine Anonyme',
      appellation: 'Chinon',
      region: 'Loire',
      millesime: '2019',
      quantite: 1,
      valeurUnitaire: 20,
      confiance: 60,
      liquidite: 40,
      tendance12m: 1,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(unknown.id, TEST_OWNER_ID);
    expect(insight.valuation.basis).toBe('donnees-insuffisantes');
    expect(insight.valuation.status).toBe('donnees-insuffisantes');
    expect(insight.valuation.estimatedLow).toBeNull();
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.valuation.estimatedHigh).toBeNull();
    expect(insight.valuation.statusReason).toContain('Données insuffisantes');
    expect(insight.confidence.level).toBe('faible');
    expect(insight.confidence.reasons.join(' ')).toContain('Aucune vente comparable');
  });

  it("sans cote de marché, la confiance ne s'appuie pas sur une confiance de saisie inconnue (0)", async () => {
    const { insights, bottles, history } = await makeService();
    const scanned = await bottles.createBottle({
      nom: 'Terres de Schistes',
      appellation: 'Saint-Joseph',
      region: 'Rhone',
      millesime: '2018',
      quantite: 1,
      valeurUnitaire: 0,
      confiance: 0,
      liquidite: 0,
      tendance12m: 0,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(scanned.id, TEST_OWNER_ID);
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.confidence.score).toBeLessThan(45);
    expect(insight.confidence.reasons.join(' ')).not.toContain('OCR');
    // Rien à archiver : aucune cote chiffrée.
    expect(await history.getHistory(scanned.id, TEST_OWNER_ID)).toHaveLength(0);
    // Pas de recommandation de vente fondée sur une plus-value inventée.
    expect(insight.recommendation?.reasons.join(' ') ?? '').not.toContain('Cote de marché');
  });

  it('produit la vue cave "actions recommandées" triée et chiffrée (#81)', async () => {
    const { insights, bottles } = await makeService();
    const all = await bottles.getAllBottles(TEST_OWNER_ID);

    const view = await insights.getCellarRecommendations(TEST_OWNER_ID);

    // Chaque bouteille a un conseil ou est comptée « sans conseil » (fenêtre inconnue, #79).
    expect(view.items.length + view.summary.sansRecommandation + view.summary.aVerifier).toBe(all.length);
    expect(view.items.every((i) => i.reasons.length > 0)).toBe(true);
    expect(view.items.every((i) => !('marketplacePath' in i))).toBe(true);

    // Tri : les actions "vendre" arrivent avant les "garder".
    const firstGarder = view.items.findIndex((i) => i.action === 'garder');
    const lastVendre = view.items.map((i) => i.action).lastIndexOf('vendre');
    if (firstGarder !== -1 && lastVendre !== -1) {
      expect(lastVendre).toBeLessThan(firstGarder);
    }

    const toSell = view.items.filter((i) => i.action === 'vendre' && i.horizon === 'ce-trimestre');
    const quoted = toSell.filter((i) => i.marketMidEur !== null);
    const expectedProceeds = quoted.length
      ? quoted.reduce((sum, i) => sum + i.marketMidEur! * i.quantite, 0)
      : null;
    expect(view.summary.vendre).toBe(toSell.length);
    expect(view.summary.produitVenteEstime).toBe(expectedProceeds);
    expect(view.summary.ventesSansCote).toBe(toSell.length - quoted.length);
  });

  it('synthèse « à vendre ce trimestre » limitée à son horizon : une vente « sous 12 mois » n\'y compte pas (#79)', async () => {
    const { insights, bottles } = await makeService();
    const petrus = (await bottles.getAllBottles(TEST_OWNER_ID)).find((b) => b.nom === 'Petrus')!;
    // Cote très au-dessus de la valeur déclarée, sans tendance : « vendre sous 12 mois » (prise de bénéfice).
    await bottles.updateBottle(petrus.id, { valeurUnitaire: 100 }, TEST_OWNER_ID);

    const view = await insights.getCellarRecommendations(TEST_OWNER_ID);
    const item = view.items.find((i) => i.bottleId === petrus.id)!;
    expect(item).toMatchObject({ action: 'vendre', horizon: '12-mois' });
    expect(view.items.filter((i) => i.action === 'vendre' && i.horizon === 'ce-trimestre')).toHaveLength(view.summary.vendre);
    expect(view.summary.vendre).toBe(0);
    expect(view.summary.produitVenteEstime).toBeNull();
  });

  it('bouteille suspecte : aucun conseil et comptée « à vérifier », même si ses ventes baissent (#73, #79)', async () => {
    const day = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const houses = ["Christie's", "Sotheby's", 'Bonhams', 'Artcurial'];
    const sales = Array.from({ length: 20 }, (_, i) => {
      const days = 10 + i * 30;
      const price = days <= 365 ? 900 : 1000;
      return {
        source: houses[i % 4], sourceId: 'test', kind: 'enchere_frais_inclus' as const, wine: 'petrus', millesime: '2031',
        priceEur: price, priceEur75cl: price, saleDate: day(days), format: 'bouteille' as const, venue: houses[i % 4],
      };
    });
    const bottles = new BottlesService();
    const market = new MarketValuationService([{ name: 'test', findComparables: async () => sales }]);
    const insights = new InsightsService(bottles, market, new ValuationHistoryService());
    const input = { nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux' as const, quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0 };
    // Millésime 2031, cas du ticket : impossible, donc suspecte.
    const suspect = await bottles.createBottle({ ...input, millesime: '2031' }, TEST_OWNER_ID);
    const sound = await bottles.createBottle({ ...input, millesime: '2010' }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(suspect.id, TEST_OWNER_ID);
    expect(insight.authenticity.verdict).toBe('suspect');
    expect(insight.recommendation).toBeNull();
    const view = await insights.getCellarRecommendations(TEST_OWNER_ID);
    expect(view.items.map((i) => [i.bottleId, i.action])).toEqual([[sound.id, 'vendre']]);
    expect(view.summary).toMatchObject({ vendre: 1, aVerifier: 1, sansRecommandation: 0 });
  });

  it('renvoie 404 pour une bouteille inconnue', async () => {
    const { insights } = await makeService();
    await expect(insights.getBottleInsight('missing', TEST_OWNER_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('jeu local sans référentiel : aucun millésime rapproché exposé (marketMatch null)', async () => {
    const { insights, bottles } = await makeService();
    const petrus = (await bottles.getAllBottles(TEST_OWNER_ID)).find((b) => b.nom === 'Petrus')!;
    expect((await insights.getBottleInsight(petrus.id, TEST_OWNER_ID)).marketMatch).toBeNull();
  });
});

describe('InsightsService : un seul appariement pour la cote et le marché (#220)', () => {
  const DAY = 86_400_000;
  const NOW = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
  // Horloge figée à NOW : InsightsService appelle le moteur sans `asOf` (horloge murale) ;
  // sans elle, les ventes fictives sortent de la fenêtre de 36 mois et le test casse à date fixe.
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const FAKE_RATES: Record<string, number> = {
    USD: 1.1, GBP: 0.85, CHF: 0.95, HKD: 8.6, SGD: 1.45, JPY: 160, AUD: 1.65, CAD: 1.5, CNY: 7.8, SEK: 11.4, NOK: 11.7, DKK: 7.46, NZD: 1.8, KRW: 1480, ZAR: 20,
  };
  /** Frankfurter simulé : séries `/{début}..{fin}` sur les jours ouvrés. */
  async function fakeFrankfurter(url: string): Promise<Response> {
    const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
    if (!match) return new Response('{"message":"indisponible"}', { status: 503 });
    const [, start, end, symbols] = match;
    const rates: Record<string, Record<string, number>> = {};
    for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY) {
      const day = new Date(t);
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      rates[day.toISOString().slice(0, 10)] = Object.fromEntries(symbols.split(',').map((code) => [code, FAKE_RATES[code]]));
    }
    return new Response(JSON.stringify({ amount: 1, base: 'EUR', start_date: start, end_date: end, rates }), { status: 200 });
  }

  /** Données de marché en mémoire (faits publics synchronisés) et moteur branché dessus, comme le backend embarqué. */
  async function setup() {
    const services = createMarketDataServices({
      databaseConfigured: () => false,
      connectors: [connecteurAvecVentesFictives()],
      fetch: fakeFrankfurter,
      sleep: async () => {},
      now: () => NOW,
    });
    await services.sync.runDue();
    const sources = [new MemoryObservationsSource(() => services, () => NOW.getTime())];
    const bottles = new BottlesService();
    const insights = new InsightsService(bottles, new MarketValuationService(sources), new ValuationHistoryService(), sources);
    const insightFor = async (nom: string, millesime: string) => {
      // Région cohérente (sinon l'authenticité suspend la cote) : celle du référentiel,
      // régions espagnoles comprises (#197) ; « Autre » pour un nom hors référentiel.
      const region = matchReferentielWine(nom)?.region ?? (/cristal|perignon/.test(normalizeWineName(nom)) ? 'Champagne' : 'Autre');
      const bottle = await bottles.createBottle(
        { nom, appellation: '', region, millesime, quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0 },
        TEST_OWNER_ID,
      );
      return insights.getBottleInsight(bottle.id, TEST_OWNER_ID);
    };
    return { services, insightFor, bottles, insights, sources };
  }

  it.each([
    ['Krug Grande Cuvee', 'NV'],
    ['Louis Roederer Cristal', '2012'],
    ['Louis Roederer Cristal Rosé', '2012'],
    ['Roederer Cristal Rose', '2012'],
    ['Vega Sicilia Único', '2009'],
    ['Flor de Pingus', '2019'],
    ['Vega Sicilia Unico Reserva Especial', '2009'],
    ['Louis Roederer Cristal Rosé', '2008'],
    ['Pingus', '2019'],
    ['Dom Pérignon P2', '2002'],
    ['Cristal', '2012'],
  ])('« %s %s » : la cote et la section marché portent sur le même vin', async (nom, millesime) => {
    const { services, insightFor } = await setup();
    const insight = await insightFor(nom, millesime);
    const match = insight.marketMatch;
    if (!match) {
      // Aucun vin retenu : aucune vente comparable, aucune section marché.
      expect(insight.valuation.comparablesUsed).toHaveLength(0);
      return;
    }
    const detail = await services.query.wineDetail(match.wineVintageId);
    expect(detail.wine.wineName).toBe(match.wineName);
    expect(detail.wine.vintage).toBe(millesime);
    // Mêmes ventes : la synthèse du millésime affiché et la cote du moteur coïncident
    // (la cave arrondit à l'euro, la fiche garde les centimes : même règle que cote-parity.spec).
    expect(insight.valuation.stats.comparablesCount).toBe(detail.wine.comparablesCount);
    if (match.status === 'a-confirmer') {
      // Rapprochement à confirmer (#254) : la cote du vin proposé n'est pas attribuée à la bouteille.
      expect(insight.valuation).toMatchObject({ status: 'rapprochement-a-confirmer', estimatedMid: null });
    } else {
      expect(insight.valuation.estimatedMid).toBe(detail.wine.estimateMid === null ? null : Math.round(detail.wine.estimateMid));
    }
  });

  it('#254 : les alertes suivent la même règle de rapprochement (pas de pic de valeur sur un vin à confirmer)', async () => {
    const { services, insightFor, bottles, sources } = await setup();
    const alerts = new AlertsService(bottles, new MarketValuationService(sources), sources);
    const pending = await insightFor('Roederer Cristal Rose', '2012');
    const match = pending.marketMatch!;
    expect(match).toMatchObject({ method: 'trigram', status: 'a-confirmer' });
    const detail = await services.query.wineDetail(match.wineVintageId);
    // Valeur déclarée nettement sous la cote du vin proposé : sans la règle, ce serait un « pic de valeur ».
    await bottles.updateBottle(pending.bottle.id, { valeurUnitaire: Math.round(detail.wine.estimateMid! / 2) }, TEST_OWNER_ID);
    const peaks = async () => (await alerts.getAlerts(TEST_OWNER_ID)).items.filter((a) => a.bottleId === pending.bottle.id && a.type === 'pic-de-valeur');
    expect(await peaks()).toEqual([]);
    // Le membre infirme le rapprochement : toujours aucune alerte fondée sur la cote de ce vin.
    await bottles.recordMarketMatchDecision(pending.bottle.id, matchDecisionRecord(match, 'infirmer'), TEST_OWNER_ID);
    expect(await peaks()).toEqual([]);
  });

  it('cas du ticket : vin voisin jamais retenu, alias reconnu, similarité « à confirmer »', async () => {
    const { insightFor } = await setup();
    for (const [nom, millesime] of [
      ['Flor de Pingus', '2019'],
      ['Vega Sicilia Unico Reserva Especial', '2009'],
      ['Louis Roederer Cristal Rosé', '2008'],
    ] as const) {
      const insight = await insightFor(nom, millesime);
      expect(insight.marketMatch).toBeNull();
      expect(insight.valuation.estimatedMid).toBeNull();
    }

    // Alias du référentiel (« Grand Siècle » → Laurent-Perrier Grand Siècle) : reconnu comme tel.
    const alias = await insightFor('Grand Siècle', 'NV');
    expect(alias.marketMatch).toMatchObject({ wineName: 'Laurent-Perrier Grand Siècle', vintage: 'NV', method: 'alias', status: 'certain' });
    // Nom exact sans accents : « Krug Grande Cuvee » est Krug Grande Cuvée (5 lots fictifs de 2 ventes,
    // plus 3 ventes réelles du relevé du 2026-11-23 : 5 ventes distinctes, donc une cote depuis #194).
    const krug = await insightFor('Krug Grande Cuvee', 'NV');
    expect(krug.marketMatch).toMatchObject({ wineName: 'Krug Grande Cuvée', vintage: 'NV', status: 'certain' });
    expect(krug.valuation.basis).toBe('ventes-comparables');
    expect(krug.valuation.stats.comparablesCount).toBe(5);

    const approx = await insightFor('Roederer Cristal Rose', '2012');
    expect(approx.marketMatch).toMatchObject({ wineName: 'Louis Roederer Cristal Rosé', method: 'trigram', status: 'a-confirmer' });

    expect((await insightFor('Cristal', '2012')).marketMatch).toBeNull();
  });

  it('#254 : un vin « à confirmer » ne compte nulle part ; la décision du membre est enregistrée', async () => {
    const { services, insightFor, bottles, insights, sources } = await setup();
    const analytics = new AnalyticsService(bottles, new MarketValuationService(sources), sources);
    const reports = new ReportsService(bottles, insights);
    const user = { id: TEST_OWNER_ID, email: 'membre@example.test', name: 'Membre', role: 'user' as const };

    const pending = await insightFor('Roederer Cristal Rose', '2012');
    const match = pending.marketMatch!;
    expect(match).toMatchObject({ method: 'trigram', status: 'a-confirmer' });
    const detail = await services.query.wineDetail(match.wineVintageId);
    expect(detail.wine.estimateMid).toBeGreaterThan(0);

    // À confirmer : ni cote, ni historique, ni valeur de marché, ni rapport au-delà du seuil.
    expect(pending.valuation).toMatchObject({ status: 'rapprochement-a-confirmer', estimatedMid: null });
    // Ni liquidité ni tendance du vin proposé tant qu'il n'est pas confirmé (#258).
    expect(pending.valuation.liquidity).toMatchObject({ score: null, explanation: 'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.' });
    expect(pending.valuation.trend12m).toMatchObject({ pct: null, explanation: 'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.' });
    expect(await insights.getValuationHistory(pending.bottle.id, TEST_OWNER_ID)).toEqual([]);
    let portfolio = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(portfolio.roi.marketValueEur).toBeNull();
    expect(portfolio.coverage).toMatchObject({ bottlesToConfirm: 1, referencesToConfirm: 1, bottlesWithMarketValue: 0, bottlesWithoutMarketValue: 0 });
    let report = await reports.createReport(user);
    expect(report.totalMarketValue).toBe(0);
    expect(report.lines[0]).toMatchObject({ valeurUnitaireMarche: null, basis: 'rapprochement-a-confirmer', matchStatus: 'a-confirmer' });
    const pendingRecos = await insights.getCellarRecommendations(TEST_OWNER_ID);
    expect(pendingRecos.items.every((i) => i.marketMidEur === null)).toBe(true);
    expect(pendingRecos.items.length + pendingRecos.summary.sansRecommandation).toBe(1);

    // Une page périmée ne confirme jamais un autre vin.
    await expect(
      insights.decideMarketMatch(pending.bottle.id, TEST_OWNER_ID, '00000000-0000-4000-8000-000000000000', 'confirmer'),
    ).rejects.toBeInstanceOf(ConflictException);

    // « C'est bien ce vin » : enregistré avec la bouteille, relu au rechargement.
    const confirmed = await insights.decideMarketMatch(pending.bottle.id, TEST_OWNER_ID, match.wineVintageId, 'confirmer');
    expect(confirmed.marketMatch?.status).toBe('confirme');
    expect(confirmed.valuation).toMatchObject({ status: 'valide', estimatedMid: detail.wine.estimateMid });
    // Confirmé : la liquidité de la fiche est celle de la page Marché (même calcul, mêmes ventes).
    expect(confirmed.valuation.liquidity.score).toBe(detail.wine.liquidityScore);
    expect((await analytics.getPortfolioAnalytics(TEST_OWNER_ID)).positions[0].liquidity.score).toBe(detail.wine.liquidityScore);
    expect(await bottles.getBottleById(pending.bottle.id, TEST_OWNER_ID)).toMatchObject({ scanDecision: 'confirmer', scanWineId: match.wineId });
    const reloaded = await insights.getBottleInsight(pending.bottle.id, TEST_OWNER_ID);
    expect(reloaded.marketMatch?.status).toBe('confirme');
    portfolio = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(portfolio.roi.marketValueEur).toBe(detail.wine.estimateMid);
    expect(portfolio.coverage.bottlesToConfirm).toBe(0);
    report = await reports.createReport(user);
    expect(report.totalMarketValue).toBe(detail.wine.estimateMid);
    expect(report.lines[0].matchStatus).toBe('confirme');

    // « Ce n'est pas ce vin » : la cote repart, la décision reste enregistrée.
    const rejected = await insights.decideMarketMatch(pending.bottle.id, TEST_OWNER_ID, match.wineVintageId, 'infirmer');
    expect(rejected.marketMatch?.status).toBe('infirme');
    expect(rejected.valuation.estimatedMid).toBeNull();
    expect(rejected.valuation.liquidity).toMatchObject({ score: null, explanation: 'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.' });
    expect((await insights.getBottleInsight(pending.bottle.id, TEST_OWNER_ID)).marketMatch?.status).toBe('infirme');
    expect((await analytics.getPortfolioAnalytics(TEST_OWNER_ID)).roi.marketValueEur).toBeNull();
  });

  it('#254 : un rapprochement certain ne se confirme pas', async () => {
    const { insightFor, insights } = await setup();
    const certain = await insightFor('Grand Siècle', 'NV');
    await expect(
      insights.decideMarketMatch(certain.bottle.id, TEST_OWNER_ID, certain.marketMatch!.wineVintageId, 'confirmer'),
    ).rejects.toThrow(/certain/);
  });
});
