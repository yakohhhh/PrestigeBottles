import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { collecter, dateAnglaise, dateFrancaise, decomposerTitre, extraireArchive, extrairePageVente, extraireResultats, formatDuLibelle, rapprocherLibelle, source, URL_ARCHIVE, urlVente } from './baghera-wines.mjs';
import { ErreurCollecte } from './commun.mjs';
import { creerRapprochement } from './munich-wine-company.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const fixture = (nom) => readFileSync(join(ici, '__fixtures__/baghera-wines', nom), 'utf8');

const REFERENTIEL = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'R. López de Heredia Viña Tondonia', name: 'López de Heredia Viña Tondonia Gran Reserva', country: 'ES', wineType: 'vin_rouge', aliases: ['Viña Tondonia Gran Reserva', 'Vina Tondonia Gran Reserva'] },
  { producer: 'Château Ducru-Beaucaillou', name: 'Château Ducru-Beaucaillou', country: 'FR', wineType: 'vin_rouge', aliases: ['Ducru-Beaucaillou'] },
  { producer: 'Domaine de la Romanée-Conti', name: 'Domaine de la Romanée-Conti Romanée-Conti', country: 'FR', wineType: 'vin_rouge', aliases: ['Romanée-Conti', 'DRC Romanée-Conti'] },
];

function fauxHttp(routes, { maxRequetes = 400 } = {}) {
  const appels = [];
  const http = {
    appels,
    requetes: 0,
    async get(url) {
      if (http.requetes >= maxRequetes) throw new ErreurCollecte(`plafond de ${maxRequetes} requêtes atteint`);
      http.requetes += 1;
      appels.push(url);
      const texte = routes(url);
      if (texte === undefined) throw new ErreurCollecte(`route inconnue : ${url}`);
      return { status: 200, texte, url, enTetes: {} };
    },
    async json(url) {
      return JSON.parse((await http.get(url)).texte);
    },
    async pdfTexte(url) {
      return (await http.get(url)).texte;
    },
  };
  return http;
}
const PDF_113 = 'https://www.bagherawines.auction/assets/uploads/bilan/catalogues/113/Dear_Pebbles_DucruBeaucaillou_BagheraWines_Results.pdf';
const SANS_RESULTATS = '<html><body><div id="liste_lots"></div></body></html>';
const routes = (url) => {
  if (url === URL_ARCHIVE) return fixture('archive.html');
  if (url === urlVente(113)) return fixture('sale-113-page-1.html');
  if (/\/catalogue\/voir\/113\/[23]$/.test(url)) return fixture('sale-113-page-vide.html');
  if (url === PDF_113) return fixture('results-113.pdf.txt');
  if (/\/catalogue\/voir\/\d+$/.test(url)) return SANS_RESULTATS;
  return undefined;
};
const ctx = (http, extra = {}) => ({ depuis: '2024-01-01', jusqu: '2026-11-23', referentiel: REFERENTIEL, http, log: () => {}, ...extra });

test('source : fiche autorisée, hôte, licence', () => {
  assert.equal(source.id, 'baghera-wines');
  assert.deepEqual(source.hotes, ['bagherawines.auction']);
  assert.match(source.license, /sale results/);
  assert.equal(urlVente(113), 'https://www.bagherawines.auction/fr/catalogue/voir/113');
  assert.equal(urlVente(113, 2), 'https://www.bagherawines.auction/fr/catalogue/voir/113/2');
});

test('collecte : ventes en salle de la fenêtre, PDF de résultats, devise de l’en-tête, 12 lots au plus par vin × millésime', async () => {
  const http = fauxHttp(routes);
  const r = await collecter(ctx(http));
  assert.deepEqual(http.appels, [URL_ARCHIVE, urlVente(180), urlVente(153), urlVente(113), urlVente(113, 2), PDF_113], 'archive, ventes en salle du plus récent au plus ancien, pages de lots jusqu’à une page vide, PDF ; ni charité, ni Wine o’clock, ni vente antérieure à `depuis`');
  assert.equal(r.pagesLues, 6);
  assert.equal(r.lignes.length, 13, '12 lots de 2003 (plafond) + 1 lot de 2004');
  assert.deepEqual(r.lignes.map((l) => l.lot_number), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '14']);
  const l1 = r.lignes[0];
  assert.equal(l1.wine_name, 'Château Ducru-Beaucaillou');
  assert.equal(l1.producer, 'Château Ducru-Beaucaillou');
  assert.equal(l1.vintage, '2003');
  assert.equal(l1.price, 284.67, "3'416.00 ÷ 12 bouteilles");
  assert.equal(l1.lot_quantity, 12);
  assert.equal(l1.format, 'bouteille');
  assert.equal(l1.currency, 'EUR', 'devise lue dans l’en-tête « RESULT (EUR) », pas CHF');
  assert.equal(l1.kind, 'enchere_frais_inclus');
  assert.equal(l1.buyer_premium_pct, 22);
  assert.equal(l1.observed_at, '2024-06-23');
  assert.equal(l1.country, 'FR', 'lieu publié dans l’en-tête du PDF');
  assert.equal(l1.venue, 'Baghera/wines, Genève');
  assert.equal(l1.sale_name, 'Dear pebbles');
  assert.equal(l1.url, PDF_113);
  assert.equal(l1.license, source.license);
  assert.ok(l1.evidence.split(' ').length <= 15, l1.evidence);
  assert.match(l1.evidence, /^1 Château Ducru-Beaucaillou - 2003 3'416\.00/);
  assert.match(l1.evidence, /hammer price plus buyer’s premium/);
  assert.match(l1.notes, /marteau déduit 2800\.00 EUR/);
  assert.match(l1.notes, /Bouteilles: 12/);
  assert.equal(l1.external_ref, 'baghera-wines-geneve:2024-06-23:lot-1:chateau-ducru-beaucaillou:2003:bouteille');
  const l11 = r.lignes.find((l) => l.lot_number === '11');
  assert.equal(l11.format, 'magnum');
  assert.equal(l11.lot_quantity, 6);
  assert.equal(l11.price, 528.67);
  assert.equal(r.lignes.find((l) => l.lot_number === '14').vintage, '2004');
  assert.equal(new Set(r.lignes.map((l) => l.external_ref)).size, 13);
  assert.deepEqual(r.horsReferentiel, []);
  assert.ok(r.notes.some((n) => /Vente de Charité : écartée/.test(n)));
  assert.ok(r.notes.some((n) => /Kipling#14 .* pas de PDF/.test(n)));
  assert.match(r.notes.at(-1), /"au-delà de 12 lots par vente et vin × millésime":1/);
  assert.match(r.notes.at(-1), /"Wine o’clock \(pas de résultats par lot\)":1/);
});

test('plafond de requêtes : une vente n’est jamais relevée à moitié', async () => {
  let http = fauxHttp(routes, { maxRequetes: 3 });
  let r = await collecter(ctx(http, { maxRequetes: 3 }));
  assert.equal(http.requetes, 3);
  assert.deepEqual(r.lignes, []);
  assert.ok(r.notes.some((n) => /plafond de 3 requêtes atteint avant Dear pebbles/.test(n)));
  http = fauxHttp(routes, { maxRequetes: 5 });
  r = await collecter(ctx(http, { maxRequetes: 5 }));
  assert.equal(http.requetes, 5);
  assert.deepEqual(r.lignes, [], 'pages de lots incomplètes : vente écartée plutôt que partielle');
  assert.ok(r.notes.some((n) => /plafond de 5 requêtes atteint pendant Dear pebbles/.test(n)));
  const zero = fauxHttp(routes, { maxRequetes: 0 });
  assert.equal((await collecter(ctx(zero, { maxRequetes: 0 }))).pagesLues, 0);
});

test('PDF sans la phrase des frais, ou daté autrement que l’archive → vente écartée, rien deviné', async () => {
  let http = fauxHttp((url) => (url === PDF_113 ? fixture('results-113.pdf.txt').replace(/Sale totals are hammer price plus buyer’s premium[^\n]*/, '') : routes(url)));
  let r = await collecter(ctx(http));
  assert.deepEqual(r.lignes, []);
  assert.ok(r.notes.some((n) => /ne dit pas que le résultat inclut la commission/.test(n)));
  http = fauxHttp((url) => (url === PDF_113 ? fixture('results-113.pdf.txt').replace(/June 23, 2024/g, 'June 24, 2024') : routes(url)));
  r = await collecter(ctx(http));
  assert.deepEqual(r.lignes, []);
  assert.ok(r.notes.some((n) => /date du PDF 2024-06-24 différente/.test(n)));
});

test('extraction : archive, page de vente, formats, texte du PDF', () => {
  const ventes = extraireArchive(fixture('archive.html'));
  assert.deepEqual(
    ventes.map((v) => [v.id, v.type, v.date]),
    [
      ['180', 'salle', '2026-07-07'],
      ['175', 'salle', '2026-05-10'],
      ['171', 'vac', '2026-03-24'],
      ['153', 'salle', '2025-09-26'],
      ['113', 'salle', '2024-06-23'],
      ['106', 'salle', '2023-12-15'],
    ],
  );
  assert.equal(ventes[1].titre, 'Kipling#16 “Heartbeat” - Vente de Charité');
  assert.equal(dateFrancaise('15 décembre 2023'), '2023-12-15');
  assert.equal(dateFrancaise('1 août 2025'), '2025-08-01');
  assert.equal(dateFrancaise('hier'), null);
  assert.equal(dateAnglaise('September 26, 2025'), '2025-09-26');
  const page = extrairePageVente(fixture('sale-113-page-1.html'), '113');
  assert.equal(page.pdf, PDF_113);
  assert.equal(page.pages, 3);
  assert.equal(page.lots.length, 14);
  assert.deepEqual(page.lots[0], { numero: '1', titre: 'Château Ducru-Beaucaillou - 2003', format: 'bouteille', quantite: 12, formatPublie: 'Bouteilles:' });
  assert.deepEqual(page.lots[10].format, 'magnum');
  assert.equal(page.lots[12].format, 'double-magnum');
  assert.equal(extrairePageVente(fixture('sale-113-page-vide.html'), '113').lots.length, 0);
  assert.equal(formatDuLibelle('Bouteilles:'), 'bouteille');
  assert.equal(formatDuLibelle('Bouteille(S):'), 'bouteille');
  assert.equal(formatDuLibelle('Magnum(S):'), 'magnum');
  assert.equal(formatDuLibelle('Demie-Bouteille(S):'), 'demi-bouteille');
  assert.equal(formatDuLibelle('Demi-Bouteille(S):'), 'demi-bouteille');
  assert.equal(formatDuLibelle('Double-Magnum(S):'), 'double-magnum');
  assert.equal(formatDuLibelle('Impériale(S):'), 'imperiale');
  assert.equal(formatDuLibelle('Mathusalem(S):'), 'mathusalem');
  assert.equal(formatDuLibelle('Jéroboam(S):'), null, 'contenance non publiée');
  assert.equal(formatDuLibelle('Magnum(S) Et Bouteille(S):'), null, 'formats mêlés');
  const pdf = extraireResultats(fixture('results-153.pdf.txt'));
  assert.equal(pdf.devise, 'CHF');
  assert.equal(pdf.date, '2025-09-26');
  assert.equal(pdf.lieu, 'LIVESTREAMED ONLINE AUCTION, FROM GENEVA');
  assert.equal(pdf.fraisInclus, true);
  assert.deepEqual(pdf.resultats.get('1'), { description: 'Domaine Ramonet, Chassagne-Montrachet - 2011', resultat: 439.2 });
  assert.deepEqual(pdf.resultats.get('6'), { description: 'Vincent Dancer, Chevalier-Montrachet - 2017', resultat: 1830 });
  const pdf113 = extraireResultats(fixture('results-113.pdf.txt'));
  assert.equal(pdf113.devise, 'EUR');
  assert.equal(pdf113.resultats.get('1').resultat, 3416);
});

test('titres « Producteur, Vin - Millésime » : décomposition et rapprochement exact (espagnols des Wine o’clock compris)', () => {
  assert.deepEqual(decomposerTitre('Bodegas Vega Sicilia, Unico - 1953'), { libelle: 'Bodegas Vega Sicilia, Unico', vintage: '1953', brut: '1953' });
  assert.deepEqual(decomposerTitre('Vega Sicilia, Unico (Released 1984) - 1960').vintage, '1960');
  assert.equal(decomposerTitre("R. López de Heredia, Viña Tondonia 6° año - believed to be late 50's").vintage, null);
  const rapprocher = creerRapprochement(REFERENTIEL);
  assert.equal(rapprocherLibelle(rapprocher, 'Bodegas Vega Sicilia, Unico').name, 'Vega Sicilia Único');
  assert.equal(rapprocherLibelle(rapprocher, 'Vega Sicilia, Unico').name, 'Vega Sicilia Único');
  assert.equal(rapprocherLibelle(rapprocher, 'R. López de Heredia, Viña Tondonia Gran Reserva').name, 'López de Heredia Viña Tondonia Gran Reserva');
  assert.equal(rapprocherLibelle(rapprocher, 'Château Ducru-Beaucaillou').name, 'Château Ducru-Beaucaillou');
  assert.equal(rapprocherLibelle(rapprocher, 'Domaine Ramonet, Chassagne-Montrachet'), null);
  assert.equal(rapprocherLibelle(rapprocher, 'CVNE, Viña Real Gran Reserva'), null, 'espagnol hors référentiel');
});
