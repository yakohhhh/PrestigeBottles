/**
 * Parcours complet de l'application mobile contre le VRAI backend : compte,
 * scan d'une étiquette par le vrai OCR (Tesseract), référentiel réel, prix
 * publics réels (connecteur faits-publics), cote issue des ventes comparables,
 * ajout en cave, analyses, rapport.
 *
 * Prérequis : backend démarré en mode local (sans Supabase), par exemple
 *   AUTH_SECRET=$(openssl rand -hex 32) PB_DISABLE_DATABASE=1 \
 *   TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0 npm run dev:backend
 * puis, dans mobile/ : E2E_API_BASE=http://127.0.0.1:3001/api npm run test:e2e
 * (ou http://127.0.0.1:3000/backend-api pour passer par le site, comme l'app).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { createApiClient, type ApiClient } from '../../src/api/client';
import { ApiError } from '../../src/api/errors';
import { createSessionStore } from '../../src/session/store';
import { memorySessionStorage } from '../../src/session/memory-storage';
import { buildBottleInput, displayedValuation, initialDraftFrom, quotedRange } from '../../src/features/scan/logic';
import { cellarTotals } from '../../src/features/portfolio';
import type { ScanImage } from '../../src/api/types';

const BASE = process.env.E2E_API_BASE ?? 'http://127.0.0.1:3001/api';
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? 'admin@prestigebottles.fr', password: process.env.E2E_ADMIN_PASSWORD ?? 'Admin123!' };
// sharp du dépôt (racine) : rend les étiquettes de test en JPEG.
type Sharp = (input: Buffer) => { jpeg(options: { quality: number }): { toFile(file: string): Promise<unknown> } };
// eslint-disable-next-line @typescript-eslint/no-require-imports -- module natif du dépôt racine
const sharp = require(path.resolve(__dirname, '../../../node_modules/sharp')) as Sharp;

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-mobile-e2e-'));

async function label(name: string, lines: string[]): Promise<ScanImage> {
  const lh = 90;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const text = lines
    .map((l, i) => `<text x="50%" y="${(i + 1) * lh}" font-family="Georgia, serif" font-size="${i === 0 ? 58 : 44}" text-anchor="middle" fill="#2b1d16">${esc(l)}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${lh * (lines.length + 1)}"><rect width="100%" height="100%" fill="#f4ecd8"/>${text}</svg>`;
  const file = path.join(workDir, `${name}.jpg`);
  await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toFile(file);
  return { uri: pathToFileURL(file).href, mimeType: 'image/jpeg', name: `${name}.jpg` };
}

function session() {
  const ref: { store?: ReturnType<typeof createSessionStore> } = {};
  const client: ApiClient = createApiClient({
    baseUrl: BASE,
    auth: {
      getAccessToken: () => ref.store!.getState().accessToken,
      refresh: () => ref.store!.getState().refreshSession(),
      onUnauthorized: () => ref.store!.getState().expire(),
    },
  });
  const store = createSessionStore({ api: () => client, storage: memorySessionStorage() });
  ref.store = store;
  return { client, store };
}

const member = session();
const admin = session();
const email = `mobile-e2e-${Date.now()}@exemple.fr`;

beforeAll(async () => {
  const health = await fetch(`${BASE}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`Backend injoignable sur ${BASE} : démarrez-le (voir l'en-tête de ce fichier).`);
  await admin.store.getState().signIn(ADMIN.email, ADMIN.password);
  // Prix publics réels (enchères et bourses publiées, sourcées).
  const runs = await admin.client.request<{ sourceId: string; status: string }[]>('/market/sync', { method: 'POST', json: { sourceId: 'faits-publics' }, timeoutMs: 180_000 });
  expect(runs.find((r) => r.sourceId === 'faits-publics')?.status).toMatch(/succes|partiel/);
});

afterAll(() => fs.rmSync(workDir, { recursive: true, force: true }));

describe('compte', () => {
  it('inscription puis session Bearer valide', async () => {
    const { requiresEmailConfirmation } = await member.store.getState().signUp({
      email,
      password: 'Password123!',
      name: 'Testeur Mobile',
      adultDeclaration: true,
    });
    expect(requiresEmailConfirmation).toBe(false);
    expect(member.store.getState().status).toBe('signedIn');
    await expect(member.client.me()).resolves.toMatchObject({ email, name: 'Testeur Mobile', role: 'user' });
    await expect(member.client.listBottles()).resolves.toEqual([]);
  });

  it('identifiants faux : message du serveur', async () => {
    const other = session();
    await expect(other.store.getState().signIn(email, 'mauvais-mot-de-passe')).rejects.toThrow('Email ou mot de passe incorrect');
  });

  it('jeton invalide : 401 et session close', async () => {
    const other = session();
    await other.store.getState().setUser({ id: 'x', email: 'x@x.fr', name: 'X', role: 'user' }, 'jeton-invalide');
    // setUser n'ouvre la session que si elle existe : on force un jeton invalide.
    other.store.setState({ status: 'signedIn', accessToken: 'jeton-invalide', user: { id: 'x', email: 'x@x.fr', name: 'X', role: 'user' } });
    await expect(other.client.listBottles()).rejects.toMatchObject({ status: 401 });
    expect(other.store.getState()).toMatchObject({ status: 'signedOut', notice: 'Votre session a expiré : reconnectez-vous.' });
  });

  it('rafraîchissement sans Supabase (JWT local de 7 jours) : 401, reconnexion demandée', async () => {
    await expect(member.client.refresh('quelconque')).rejects.toMatchObject({ status: 401 });
  });
});

describe('scan réel et cave', () => {
  let bottleId: string;

  it("lit une étiquette « Château Margaux 2015 » et l'identifie dans le référentiel", async () => {
    const result = await member.client.scanLabel(await label('margaux', ['CHÂTEAU MARGAUX', 'PREMIER GRAND CRU CLASSÉ', 'MARGAUX', 'APPELLATION MARGAUX CONTRÔLÉE', '2015']));
    expect(result.scanData.engine).toBe('tesseract');
    expect(result.scanData.decision?.outcome).toBe('confirmer');
    expect(result.scanData.wineId).toBe('chateau-margaux');
    expect(result.scanData.detectedVintage).toBe(2015);
    expect(result.scanData.detectedRegion).toBe('Bordeaux');
    // Sans ventes comparables suffisantes : aucun montant, une raison.
    const shown = displayedValuation(result, result.scanData.wineId ?? null, '2015', null);
    if (result.valuation.basis === 'donnees-insuffisantes') {
      expect(quotedRange(shown.valuation)).toBeNull();
      expect(result.valuation.insufficientReason).toBeTruthy();
    }

    const draft = initialDraftFrom(result);
    const bottle = await member.client.createBottle(
      buildBottleInput({ result, draft, initialDraft: draft, quantite: 6, declaredValue: 380, selectedWineId: result.scanData.wineId ?? null, selectedCandidate: null }),
    );
    bottleId = bottle.id;
    expect(bottle).toMatchObject({ nom: 'Château Margaux', millesime: '2015', quantite: 6, valeurUnitaire: 380, scanDecision: 'confirmer', scanWineId: 'chateau-margaux', scanCorrected: false });
  });

  it('cote chiffrée dès 3 ventes comparables conclues (import admin documenté)', async () => {
    const today = new Date();
    const day = (offset: number) => new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
    const rows = [620, 655, 690, 710].map((price, index) => ({
      wine_name: 'Château Margaux',
      producer: 'Château Margaux',
      vintage: '2015',
      region: 'Bordeaux',
      wine_type: 'vin_rouge',
      kind: 'enchere_frais_inclus',
      price,
      currency: 'EUR',
      format: 'bouteille',
      lot_quantity: 1,
      includes_buyer_premium: true,
      observed_at: day(30 + index * 20),
      country: 'FR',
      venue: `Maison de ventes test ${index + 1}`,
      lot_number: `E2E-${index + 1}`,
      external_ref: `mobile-e2e-margaux-2015-${Date.now()}-${index}`,
      license: 'test e2e',
    }));
    const imported = await admin.client.request<{ status: string; errors: unknown[] }>('/market/import', {
      method: 'POST',
      json: { sourceId: 'import-manuel', format: 'json', content: JSON.stringify(rows) },
    });
    expect(imported.errors).toEqual([]);

    const quote = await member.client.scanQuote('chateau-margaux', '2015', null);
    expect(quote.basis).toBe('ventes-comparables');
    expect(quote.comparablesCount).toBeGreaterThanOrEqual(3);
    expect(quote.estimatedMid).toBeGreaterThan(600);
    expect(quote.estimatedMid).toBeLessThan(720);

    const insight = await member.client.bottleInsight(bottleId);
    expect(insight.bottle.id).toBe(bottleId);
    expect(insight.marketMatch).toMatchObject({ wineName: 'Château Margaux', vintage: '2015', status: 'certain' });
    expect(insight.valuation.basis).toBe('ventes-comparables');
    expect(insight.valuation.estimatedMid).toBe(quote.estimatedMid);
    expect(insight.valuation.comparablesUsed.length).toBeGreaterThanOrEqual(3);
  });

  it('cuvée choisie sur un vin réel aux prix publics rares : données insuffisantes, jamais un chiffre inventé', async () => {
    const quote = await member.client.scanQuote('petrus', '2006', null);
    expect(quote.basis).toBe('donnees-insuffisantes');
    expect(quote.estimatedMid).toBeNull();
    expect(quote.insufficientReason).toMatch(/insuffisantes/i);
  });

  it('étiquette illisible : le scan s’abstient, la fiche est à saisir', async () => {
    const result = await member.client.scanLabel(await label('vide', ['~ ~ ~']));
    expect(result.scanData.decision?.outcome).toBe("s'abstenir");
    expect(initialDraftFrom(result)).toEqual({ nom: '', appellation: '', millesime: '' });
  });

  it('fichier qui n’est pas une image : refus en français', async () => {
    const file = path.join(workDir, 'texte.jpg');
    fs.writeFileSync(file, 'pas une image');
    const error = await member.client.scanLabel({ uri: pathToFileURL(file).href, mimeType: 'image/jpeg', name: 'texte.jpg' }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.message).not.toMatch(/validation failed/i);
  });

  it('cave, analyses, alertes, recommandations et rapport reflètent la bouteille', async () => {
    const bottles = await member.client.listBottles();
    expect(bottles.map((b) => b.id)).toEqual([bottleId]);
    expect(cellarTotals(bottles)).toMatchObject({ bottles: 6, references: 1, value: 2280 });

    const analytics = await member.client.portfolioAnalytics();
    expect(analytics.roi.caveValueEur).toBe(2280);
    expect(analytics.roi.marketValueEur).toBeGreaterThan(3600);
    expect(analytics.coverage.bottlesWithMarketValue).toBe(6);
    expect(analytics.roi.latentGainEur).toBeGreaterThan(0);

    await expect(member.client.alerts()).resolves.toHaveProperty('items');
    const recommendations = await member.client.recommendations();
    expect(recommendations.items[0]).toMatchObject({ bottleId, nom: 'Château Margaux' });

    const report = await member.client.createReport();
    expect(report.lines).toHaveLength(1);
    expect(report.totalMarketValue).toBeGreaterThan(3600);
    await expect(member.client.reports()).resolves.toHaveLength(1);
    expect((await member.client.valuationHistory(bottleId)).length).toBeGreaterThanOrEqual(1);
  });

  it('modifie puis retire la bouteille', async () => {
    const updated = await member.client.updateBottle(bottleId, { quantite: 4, valeurUnitaire: 395.5 });
    expect(updated).toMatchObject({ quantite: 4, valeurUnitaire: 395.5 });
    await member.client.deleteBottle(bottleId);
    await expect(member.client.listBottles()).resolves.toEqual([]);
    await expect(member.client.getBottle(bottleId)).rejects.toMatchObject({ status: 404 });
  });
});

describe('marché public', () => {
  it('vue d’ensemble, recherche et fiche d’un vin du référentiel', async () => {
    const overview = await member.client.marketOverview();
    expect(overview.totals.vintages).toBeGreaterThan(0);
    const wines = await member.client.marketWines({ search: 'margaux', pageSize: 5, eligibleOnly: false });
    const margaux = wines.items.find((w) => w.wineSlug === 'chateau-margaux' && w.vintage === '2015');
    expect(margaux).toBeDefined();
    const detail = await member.client.marketWine(margaux!.wineVintageId);
    expect(detail.sales.length).toBeGreaterThanOrEqual(3);
  });
});
