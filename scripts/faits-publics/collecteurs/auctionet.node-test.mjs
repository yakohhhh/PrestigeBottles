import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { collecter, dateHammered, extraireListe, extraireObjet, MAISONS, quantiteEtFormat, source, URL_FRAIS, urlListe } from './auctionet.mjs';
import { ErreurCollecte } from './commun.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const fixture = (nom) => readFileSync(join(ici, '__fixtures__/auctionet', nom), 'utf8');

const REFERENTIEL = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Valbuena 5º', country: 'ES', wineType: 'vin_rouge', aliases: ['Valbuena 5º', 'Valbuena 5', 'Vega Sicilia Valbuena', 'Vega Sicilia Valbuena 5'] },
  { producer: 'Château Mouton Rothschild', name: 'Château Mouton Rothschild', country: 'FR', wineType: 'vin_rouge', aliases: ['Mouton Rothschild'] },
  { producer: 'Petrus', name: 'Petrus', country: 'FR', wineType: 'vin_rouge', aliases: ['Château Petrus', 'Pétrus'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon', country: 'FR', wineType: 'champagne', aliases: ['Dom Perignon', 'Moët & Chandon Dom Pérignon'] },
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
const LISTE_VIDE = fixture('listing-arce-page-2.html').replace(/&quot;items&quot;:\[.*?\],&quot;hideItemTitles/, '&quot;items&quot;:[],&quot;hideItemTitles');
const routes = (url) => {
  if (url === URL_FRAIS) return fixture('help-buyer-fees.html');
  const liste = url.match(/company_id=(\d+)&is=ended&page=(\d+)$/);
  if (liste) return liste[1] === '491' && Number(liste[2]) <= 2 ? fixture(`listing-arce-page-${liste[2]}.html`) : LISTE_VIDE;
  const objet = url.match(/^https:\/\/auctionet\.com\/en\/(\d+)-/);
  if (objet) return fixture(`item-${objet[1]}.html`);
  return undefined;
};
const ctx = (http, extra = {}) => ({ depuis: '2023-11-23', jusqu: '2026-11-23', referentiel: REFERENTIEL, http, log: () => {}, ...extra });
/** Référentiel avec l'alias du titre traduit par la plateforme, tel qu'un relecteur l'ajouterait après validation. */
const AVEC_ALIAS_VALIDE = REFERENTIEL.map((vin) => (vin.name === 'Vega Sicilia Valbuena 5º' ? { ...vin, aliases: [...vin.aliases, 'Vega Sicilia Valbuena 5th Year'] } : vin));

test('source : fiche autorisée, maisons espagnoles, licence', () => {
  assert.equal(source.id, 'auctionet');
  assert.deepEqual(source.hotes, ['auctionet.com']);
  assert.deepEqual(MAISONS.map((m) => m.nom), ['Arce Auctions', 'Balclis', 'Barcelona Auctions']);
  assert.ok(MAISONS.every((m) => m.country === 'ES'));
  assert.equal(urlListe(491, 2), 'https://auctionet.com/en/search/170-wine-port-spirits?company_id=491&is=ended&page=2');
});

test('collecte : archive par maison, page d’objet « sold » en EUR, taux maximal publié signalé (a_valider)', async () => {
  const http = fauxHttp(routes);
  const r = await collecter(ctx(http, { referentiel: AVEC_ALIAS_VALIDE }));
  assert.equal(http.appels[0], URL_FRAIS, 'la page des frais est relue à chaque passage');
  assert.equal(http.appels[1], urlListe(491, 1));
  assert.ok(!http.appels.some((u) => /5568097/.test(u)), 'objet en DKK : montant converti par la plateforme, page non lue');
  assert.ok(http.appels.includes(urlListe(491, 2)), 'page 2 lue tant que des objets sont dans la fenêtre');
  assert.ok(!http.appels.includes(urlListe(491, 3)), 'page 2 entièrement antérieure à `depuis` : arrêt');
  assert.ok(http.appels.includes(urlListe(223, 1)) && http.appels.includes(urlListe(248, 1)), 'les trois maisons');
  assert.equal(r.lignes.length, 1);
  const l = r.lignes[0];
  assert.equal(l.wine_name, 'Vega Sicilia Valbuena 5º');
  assert.equal(l.producer, 'Vega Sicilia');
  assert.equal(l.vintage, '1977');
  assert.equal(l.lot_number, '4144511');
  assert.equal(l.price, 70);
  assert.equal(l.lot_quantity, 1);
  assert.equal(l.format, 'bouteille');
  assert.equal(l.currency, 'EUR');
  assert.equal(l.kind, 'enchere_marteau');
  assert.equal(l.buyer_premium_pct, 25);
  assert.equal(l.a_valider, true);
  assert.match(l.notes, /buyer_premium_basis: maximum_publie/);
  assert.match(l.notes, /taux maximal publié/);
  assert.match(l.notes, /taux exact de Arce Auctions non public/);
  assert.equal(l.observed_at, '2025-05-13', 'ends_at (UTC) de la page de l’objet');
  assert.equal(l.country, 'ES');
  assert.equal(l.venue, 'Arce Auctions (via Auctionet)');
  assert.match(l.url, /^https:\/\/auctionet\.com\/en\/4144511-/);
  assert.equal(l.license, source.license);
  assert.ok(l.evidence.split(' ').length <= 15, l.evidence);
  assert.match(l.evidence, /sold, highest bid 70 EUR/);
  assert.equal(l.external_ref, 'arce-auctions-via-auctionet:2025-05-13:lot-4144511:vega-sicilia-valbuena-5:1977:bouteille');
  // titres traduits par la plateforme : aucun rattachement deviné, lots espagnols hors référentiel
  assert.deepEqual(r.horsReferentiel.map((h) => h.lot_number).sort(), ['4142007', '4142009']);
  assert.ok(http.appels.some((u) => /4144806/.test(u)) && !r.horsReferentiel.some((h) => h.lot_number === '4144806'), '« VALBIUENA 3rd YEAR. 1982 harvest. » : ni « bottle » ni contenance dans le titre, format non publié → écarté');
  assert.match(r.notes.at(-1), /"format non publié":1/);
  const unique = r.horsReferentiel.find((h) => h.lot_number === '4142007');
  assert.match(unique.wine_name, /^VEGA-SICILY “UNIQUE”/);
  assert.equal(unique.price, 120);
  assert.equal(unique.vintage, '1982');
  assert.equal(unique.a_valider, true);
  assert.equal(unique.observed_at, '2025-04-14');
  assert.ok(r.notes.some((n) => /taux maximal publié/.test(n)));
  assert.match(r.notes.at(-1), /"devise convertie par la plateforme \(DKK\)":1/);
  assert.match(r.notes.at(-1), /"hors fenêtre":1/);
});

test('titre traduit « VALBUENA 5th YEAR » : sans alias validé, jamais rattaché à Valbuena 5º (« 3rd YEAR » serait un autre vin)', async () => {
  const r = await collecter(ctx(fauxHttp(routes)));
  assert.equal(r.lignes.length, 0);
  assert.deepEqual(r.horsReferentiel.map((h) => h.lot_number).sort(), ['4142007', '4142009', '4144511']);
  const valbuena = r.horsReferentiel.find((h) => h.lot_number === '4144511');
  assert.equal(valbuena.wine_name, 'VEGA-SICILIA VALBUENA 5th YEAR. 1977 vintage wine bottle.');
  assert.equal(valbuena.producer, '');
  assert.equal(valbuena.a_valider, true);
});

test('objet non vendu : pas de prix', async () => {
  const liste = fixture('listing-arce-page-1.html').replace(/&quot;items&quot;:\[.*?\],&quot;hideItemTitles/, (m) => m.replace(/4142007-vega-sicily-unique-wine-bottle-1982-vintage-numbered-16723/g, '1672991-claes-hakansson-romanee-conti'));
  const http = fauxHttp((url) => (url === urlListe(491, 1) ? liste : routes(url)));
  const r = await collecter(ctx(http, { depuis: '2025-04-14', jusqu: '2025-04-14' }));
  assert.ok(http.appels.some((u) => /1672991/.test(u)));
  assert.equal(r.lignes.length, 0);
  assert.ok(!r.horsReferentiel.some((h) => h.lot_number === '1672991'));
  assert.match(r.notes.at(-1), /"non vendu":1/);
  const objet = extraireObjet(fixture('item-1672991.html'));
  assert.equal(objet.item.state, 'unsold');
});

test('fenêtre : objets tous antérieurs à `depuis` → arrêt sans lire les objets', async () => {
  const http = fauxHttp(routes);
  const r = await collecter(ctx(http, { depuis: '2026-11-21' }));
  assert.deepEqual(r.lignes, []);
  assert.ok(!http.appels.some((u) => /\/en\/\d+-/.test(u)), 'aucune page d’objet');
  assert.ok(!http.appels.includes(urlListe(491, 2)));
});

test('plafond de requêtes : arrêt propre, collecte partielle notée', async () => {
  const http = fauxHttp(routes, { maxRequetes: 2 });
  const r = await collecter(ctx(http, { maxRequetes: 2 }));
  assert.equal(http.requetes, 2);
  assert.deepEqual(r.lignes, []);
  assert.ok(r.notes.some((n) => /plafond de 2 requêtes/.test(n)));
  const zero = fauxHttp(routes, { maxRequetes: 0 });
  const r0 = await collecter(ctx(zero, { maxRequetes: 0 }));
  assert.equal(zero.requetes, 0);
  assert.equal(r0.pagesLues, 0);
});

test('phrase des frais absente de la page d’aide → refus', async () => {
  const http = fauxHttp((url) => (url === URL_FRAIS ? fixture('help-buyer-fees.html').replace('max 25%', 'max 20%') : routes(url)));
  await assert.rejects(() => collecter(ctx(http)), /a changé/);
});

test('extraction : liste d’archive, dates « Hammered », page d’objet, quantité et format du titre', () => {
  const liste = extraireListe(fixture('listing-arce-page-1.html'));
  assert.equal(liste.items.length, 5);
  assert.equal(liste.suivante, true);
  const premier = liste.items.find((i) => i.id === 4142007);
  assert.equal(premier.titre, 'VEGA-SICILY “UNIQUE”. Wine bottle, 1982 vintage, numbered 16723.');
  assert.equal(premier.devise, 'EUR');
  assert.equal(premier.date, '2025-04-14');
  assert.equal(premier.url, 'https://auctionet.com/en/4142007-vega-sicily-unique-wine-bottle-1982-vintage-numbered-16723');
  assert.equal(extraireListe(fixture('listing-arce-page-2.html')).suivante, false);
  assert.equal(extraireListe(LISTE_VIDE).items.length, 0);
  assert.equal(dateHammered('Hammered 6 Aug 2019'), '2019-08-06');
  assert.equal(dateHammered('Ends in 2 days'), null);
  const objet = extraireObjet(fixture('item-4144511.html'));
  assert.equal(objet.maisonId, 491);
  assert.equal(objet.maisonNom, 'Arce Auctions');
  assert.equal(objet.item.state, 'sold');
  assert.equal(objet.item.original_currency, 'EUR');
  assert.equal(Math.max(...objet.item.bids.map((b) => b.amount)), 70);
  assert.ok(objet.item.bids.every((b) => b.bidder === undefined), 'fixture anonymisée');
  assert.throws(() => extraireObjet('<html></html>'), ErreurCollecte);
  assert.deepEqual(quantiteEtFormat('Four bottles of Grand Cru Chambertin, Château de Marsannay 1995, 75 cl.'), { quantite: 4, format: 'bouteille', contenancePubliee: true, volumeMl: 750 });
  assert.deepEqual(quantiteEtFormat('VEGA-SICILIA VALBUENA 5th YEAR. 1977 vintage wine bottle.'), { quantite: 1, format: 'bouteille', contenancePubliee: false, volumeMl: null });
  assert.equal(quantiteEtFormat('Château Petrus, Pomerol, Grand Vin — 1 bottle (75cl), France, 1993.').format, 'bouteille');
  assert.equal(quantiteEtFormat('Magnum Château Margaux 1990, 150 cl.').format, 'magnum');
  assert.equal(quantiteEtFormat('Whisky, 0.7L').format, null, '70 cl : hors formats du pipeline');
  assert.equal(quantiteEtFormat('Mixed lot of wines, 6 bottles').mixte, true);
  assert.equal(quantiteEtFormat('12 bottles of Château Bahans Haut-Brion 2003').quantite, 12);
});
