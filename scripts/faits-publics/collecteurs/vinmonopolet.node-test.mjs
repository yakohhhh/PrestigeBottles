import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ErreurCollecte } from './commun.mjs';
import { collecter, decomposerNom, producteursOrdonnes, source, urlRecherche } from './vinmonopolet.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const fixture = (nom) => readFileSync(join(ici, '__fixtures__/vinmonopolet', nom), 'utf8');

const REFERENTIEL = [
  { producer: 'Château Latour', name: 'Château Latour', country: 'FR', wineType: 'vin_rouge', aliases: ['Latour'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Valbuena 5º', country: 'ES', wineType: 'vin_rouge', aliases: ['Valbuena 5º', 'Valbuena 5', 'Vega Sicilia Valbuena', 'Vega Sicilia Valbuena 5'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único Reserva Especial', country: 'ES', wineType: 'vin_rouge', aliases: ['Unico Reserva Especial', 'Vega Sicilia Unico Reserva Especial'], nvAllowed: true },
  { producer: 'Bodegas y Viñedos Alión', name: 'Alión', country: 'ES', wineType: 'vin_rouge', aliases: ['Alion', 'Bodegas Alion'] },
  { producer: 'La Rioja Alta', name: 'La Rioja Alta Gran Reserva 890', country: 'ES', wineType: 'vin_rouge', aliases: ['Gran Reserva 890', 'La Rioja Alta 890'] },
  { producer: 'La Rioja Alta', name: 'La Rioja Alta Gran Reserva 904', country: 'ES', wineType: 'vin_rouge', aliases: ['Gran Reserva 904', 'La Rioja Alta 904'] },
  { producer: 'Bodegas Aalto', name: 'Aalto PS', country: 'ES', wineType: 'vin_rouge', aliases: ['Aalto Pagos Seleccionados', 'Aalto P.S.'] },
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
const VIDE = JSON.stringify({ pagination: { currentPage: 0, pageSize: 24, totalPages: 0, totalResults: 0 }, products: [] });
const requete = (url) => decodeURIComponent(new URL(url).searchParams.get('q'));
const routes = (url) => {
  if (!url.startsWith('https://www.vinmonopolet.no/vmpws/v2/vmp/products/search?')) return undefined;
  const q = requete(url);
  if (q === 'Vega Sicilia') return fixture('search-vega-sicilia.json');
  if (q === 'La Rioja Alta') return fixture('search-la-rioja-alta.json');
  return VIDE;
};
const ctx = (http, extra = {}) => ({ depuis: '2023-11-23', jusqu: '2026-11-23', referentiel: REFERENTIEL, http, log: () => {}, ...extra });

test('source : fiche autorisée (monopole), hôte, licence', () => {
  assert.equal(source.id, 'vinmonopolet');
  assert.equal(source.nature, 'monopole');
  assert.deepEqual(source.hotes, ['vinmonopolet.no']);
  assert.equal(urlRecherche('La Rioja Alta', 1), 'https://www.vinmonopolet.no/vmpws/v2/vmp/products/search?q=La%20Rioja%20Alta&searchType=product&fields=FULL&pageSize=24&currentPage=1');
});

test('collecte : une recherche par producteur (espagnols d’abord), prix TTC du jour, produits actifs seulement', async () => {
  const http = fauxHttp(routes);
  const r = await collecter(ctx(http));
  assert.deepEqual(http.appels.map(requete), ['Vega Sicilia', 'Bodegas y Viñedos Alión', 'La Rioja Alta', 'Bodegas Aalto', 'Château Latour'], 'espagnols avant Latour, chaque producteur une fois');
  assert.equal(r.pagesLues, 5);
  const codes = r.lignes.map((l) => l.lot_number);
  assert.deepEqual(codes, ['4348701', '20946101', '20946201', '19703001', '16451605', '17473101', '7686001', '19703101', '15913501', '17473201', '4317805', '5030101', '563301']);
  const valbuena = r.lignes[0];
  assert.equal(valbuena.wine_name, 'Vega Sicilia Valbuena 5º');
  assert.equal(valbuena.producer, 'Vega Sicilia');
  assert.equal(valbuena.vintage, '2021');
  assert.equal(valbuena.price, 1699.9);
  assert.equal(valbuena.currency, 'NOK');
  assert.equal(valbuena.kind, 'prix_marchand');
  assert.equal(valbuena.includes_vat, true);
  assert.equal(valbuena.format, 'bouteille');
  assert.equal(valbuena.lot_quantity, 1);
  assert.equal(valbuena.observed_at, '2026-11-23', 'jour du relevé');
  assert.equal(valbuena.country, 'NO');
  assert.equal(valbuena.venue, 'Vinmonopolet');
  assert.equal(valbuena.url, 'https://www.vinmonopolet.no/Land/Spania/Castilla-y-Le%C3%B3n/Ribera-del-Duero/Vega-Sicilia-Valbuena-5%C2%B0-2021/p/4348701');
  assert.equal(valbuena.license, source.license);
  assert.equal(valbuena.source_title, 'Vega Sicilia Valbuena 5° 2021 - Vinmonopolet');
  assert.equal(valbuena.evidence, 'Vega Sicilia Valbuena 5° 2021 Kr 1 699,90 75 cl');
  assert.match(valbuena.notes, /Bestillingsutvalget/);
  assert.match(valbuena.notes, /Kan bestilles til alle butikker/);
  assert.equal(valbuena.external_ref, 'vinmonopolet:2026-11-23:lot-4348701:vega-sicilia-valbuena-5:2021:bouteille');
  assert.equal(r.lignes.find((l) => l.lot_number === '20946101').wine_name, 'Vega Sicilia Único', '« Vega-Sicilia Unico 2016 »');
  assert.equal(r.lignes.find((l) => l.lot_number === '20946201').vintage, 'NV', 'Reserva Especial : sans millésime, autorisé par le référentiel');
  assert.equal(r.lignes.filter((l) => l.wine_name === 'Vega Sicilia Único Reserva Especial').length, 4);
  assert.equal(new Set(r.lignes.map((l) => l.external_ref)).size, r.lignes.length, 'external_ref distincts grâce au numéro de produit');
  assert.equal(r.lignes.find((l) => l.lot_number === '16451605').format, 'magnum', '150 cl');
  assert.equal(r.lignes.find((l) => l.lot_number === '563301').wine_name, 'La Rioja Alta Gran Reserva 904', '« Rioja Alta Gran Reserva 904 » : alias exact en fin de nom, mots sautés = producteur');
  assert.equal(r.lignes.find((l) => l.lot_number === '4317805').format, 'magnum');
  assert.ok(!codes.includes('15752405'), 'Alión « utsolgt » (épuisé) : pas un prix du jour');
  assert.ok(!codes.includes('5259001'), 'Unico 2004 « utgatt » (retiré)');
  assert.ok(!codes.includes('299201'), 'Viña Alberdi 250 NOK : sous le seuil');
  assert.ok(!codes.includes('20106101'), '100 cl : hors formats du pipeline');
  assert.deepEqual(r.horsReferentiel.map((h) => h.wine_name), ['Macán Rioja', 'Macán Rioja', 'Viña Ardanza Reserva'], 'espagnols non rattachés, sans millésime deviné');
  assert.equal(r.horsReferentiel[0].appellation_publiee, 'Rioja');
  assert.equal(r.horsReferentiel[0].vintage, '2021');
  assert.equal(r.horsReferentiel[0].producer, '');
  assert.ok(r.notes.some((n) => /Visit-time: 0000-0500/.test(n)));
  assert.match(r.notes.at(-1), /"produit épuisé ou retiré":2/);
});

test('pagination : toutes les pages d’un producteur (pageSize plafonné à 24 par le serveur)', async () => {
  const page = (n, total, produits) => JSON.stringify({ pagination: { currentPage: n, pageSize: 24, totalPages: total, totalResults: 30 }, products: produits });
  const produit = (code, name) => ({ code, name, url: `/p/${code}`, status: 'aktiv', buyable: true, expired: false, price: { value: 2000, formattedValue: 'Kr 2 000,00' }, volume: { value: 75, formattedValue: '75 cl' }, main_country: { code: 'spania', name: 'Spania' } });
  const http = fauxHttp((url) => {
    if (requete(url) !== 'Vega Sicilia') return VIDE;
    return new URL(url).searchParams.get('currentPage') === '0' ? page(0, 2, [produit('1', 'Vega Sicilia Unico 2010')]) : page(1, 2, [produit('2', 'Vega Sicilia Unico 2011'), produit('1', 'Vega Sicilia Unico 2010')]);
  });
  const r = await collecter(ctx(http));
  assert.deepEqual(http.appels.slice(0, 2).map((u) => new URL(u).searchParams.get('currentPage')), ['0', '1']);
  assert.deepEqual(r.lignes.map((l) => `${l.lot_number}:${l.vintage}`), ['1:2010', '2:2011'], 'un produit vu deux fois n’est compté qu’une fois');
});

test('plafond de requêtes : arrêt avant dépassement, producteurs restants notés', async () => {
  const http = fauxHttp(routes, { maxRequetes: 1 });
  const r = await collecter(ctx(http, { maxRequetes: 1 }));
  assert.equal(http.requetes, 1);
  assert.equal(r.lignes.length, 10, 'la première recherche (Vega Sicilia) est exploitée');
  assert.ok(r.notes.some((n) => /plafond de 1 requêtes atteint/.test(n)));
  const zero = fauxHttp(routes, { maxRequetes: 0 });
  assert.equal((await collecter(ctx(zero, { maxRequetes: 0 }))).pagesLues, 0);
});

test('jour du relevé invalide → refus', async () => {
  await assert.rejects(() => collecter(ctx(fauxHttp(routes), { jusqu: 'hier' })), ErreurCollecte);
});

test('noms du site : millésime final, abréviation « Bod. » ; producteurs espagnols d’abord', () => {
  assert.deepEqual(decomposerNom('Vega Sicilia Valbuena 5° 2021'), { libelle: 'Vega Sicilia Valbuena 5°', vintage: '2021' });
  assert.deepEqual(decomposerNom('Bod. Aalto PS 2023'), { libelle: 'Aalto PS', vintage: '2023' });
  assert.deepEqual(decomposerNom('Vega-Sicilia Unico Reserva Especial'), { libelle: 'Vega-Sicilia Unico Reserva Especial', vintage: null });
  assert.deepEqual(decomposerNom('La Roja Alta'), { libelle: 'La Roja Alta', vintage: null });
  assert.deepEqual(producteursOrdonnes(REFERENTIEL), ['Vega Sicilia', 'Bodegas y Viñedos Alión', 'La Rioja Alta', 'Bodegas Aalto', 'Château Latour']);
});
