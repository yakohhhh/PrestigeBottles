import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ErreurCollecte } from './commun.mjs';
import {
  analyserPageLot,
  analyserPageVente,
  collecter,
  creerDetecteurIndices,
  dernierePage,
  estVenteDeVins,
  fraisPublies,
  lieuDeVente,
  source,
  ventesDeListe,
  villeDeLaVente,
} from './lyon-encheres.mjs';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'lyon-encheres');
const fixture = (nom) => readFileSync(resolve(FIXTURES, nom), 'utf8');

/** Extrait du référentiel (noms et alias copiés de referentiel.data.ts). */
const referentiel = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'E. Guigal', name: 'Guigal Côte-Rôtie La Mouline', appellation: 'Côte-Rôtie', wineType: 'vin_rouge', country: 'FR', aliases: ['Guigal La Mouline', 'La Mouline'] },
  { producer: 'E. Guigal', name: 'Guigal Côte-Rôtie La Landonne', appellation: 'Côte-Rôtie', wineType: 'vin_rouge', country: 'FR', aliases: ['Guigal La Landonne', 'La Landonne'] },
  { producer: 'E. Guigal', name: 'Guigal Côte-Rôtie La Turque', appellation: 'Côte-Rôtie', wineType: 'vin_rouge', country: 'FR', aliases: ['Guigal La Turque', 'La Turque'] },
  { producer: 'Château Mouton Rothschild', name: 'Château Mouton Rothschild', appellation: 'Pauillac', wineType: 'vin_rouge', country: 'FR', aliases: ['Mouton Rothschild'] },
  { producer: 'Château Smith Haut Lafitte', name: 'Château Smith Haut Lafitte', appellation: 'Pessac-Léognan', wineType: 'vin_rouge', country: 'FR', aliases: ['Smith Haut Lafitte'] },
  { producer: 'Salon', name: 'Salon Blanc de Blancs Le Mesnil', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Salon Le Mesnil', 'Champagne Salon'] },
  { producer: 'Perrier-Jouët', name: 'Perrier-Jouët Belle Époque', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Belle Epoque'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Perignon'] },
];

function httpSimule({ encadre = '' } = {}) {
  const demandees = [];
  const page = (nom, url) => ({ status: 200, texte: nom.startsWith('auction-') ? fixture(nom) + encadre : fixture(nom), url, enTetes: {} });
  const absente = (url) => ({ status: 404, texte: '', url, enTetes: {} });
  return {
    demandees,
    async get(url) {
      demandees.push(url);
      const u = new URL(url);
      if (u.hostname !== 'www.lyon-encheres.fr') return absente(url);
      const r = u.searchParams.get('r') ?? '1';
      if (u.pathname === '/fr/resultats/resultats_ventes/') return ['1', '2'].includes(r) ? page(`resultats-r${r}.html`, url) : absente(url);
      const vente = u.pathname.match(/^\/fr\/auction-(\d+)-[a-z0-9_]+$/);
      if (vente && vente[1] === '3864' && ['1', '2'].includes(r)) return page(`auction-3864-r${r}.html`, url);
      if (vente && vente[1] === '4001' && r === '1') return page('auction-4001-r1.html', url);
      const lot = u.pathname.match(/^\/fr\/lot-(\d+)-(\d+)-/);
      if (lot && ['744319', '744336'].includes(lot[2])) return page(`lot-${lot[1]}-${lot[2]}.html`, url);
      return absente(url);
    },
  };
}
const ctxDe = (http, extra = {}) => ({ depuis: '2023-12-01', jusqu: '2026-09-30', referentiel, http, log: () => {}, ...extra });

test('source : fiche lyon-encheres, hôte, licence', () => {
  assert.equal(source.id, 'lyon-encheres');
  assert.deepEqual(source.hotes, ['lyon-encheres.fr']);
  assert.match(source.license, /Lyon Enchères/);
});

test('ventesDeListe : titres, dates (entités HTML), descriptifs ; filtre vins / arts de la table', () => {
  const r1 = ventesDeListe(fixture('resultats-r1.html'));
  assert.equal(r1.length, 3);
  assert.deepEqual(r1[1], {
    url: 'https://www.lyon-encheres.fr/fr/auction-4001-vente_arts_table_argenterie_vins_spiritueux',
    titre: 'VENTE ARTS DE LA TABLE & ARGENTERIE, VINS & SPIRITUEUX',
    date: '2026-10-07',
    descriptif: r1[1].descriptif,
  });
  assert.match(r1[1].descriptif, /^Vente arts de la table/);
  const r2 = ventesDeListe(fixture('resultats-r2.html'));
  const vins = r2.find((v) => v.url.endsWith('/fr/auction-3864-vente_vins_classique'));
  assert.deepEqual([vins.titre, vins.date], ['VENTE VINS - CLASSIQUE', '2023-12-05']);
  assert.ok(r2.some((v) => v.date === '2023-11-30'));
  assert.equal(estVenteDeVins('VENTE VINS - CLASSIQUE'), true);
  assert.equal(estVenteDeVins('ARTS DE LA TABLE - CORBAS'), true);
  assert.equal(estVenteDeVins('VENTE CHRONO CORBAS', 'VENTE CLASSIQUE CORBAS - CHONO LIVE'), false);
  assert.equal(estVenteDeVins('Vente livres anciens & modernes'), false);
  assert.equal(lieuDeVente('VENTE VINS - CLASSIQUE'), 'Lyon Enchères (Hôtel des Ventes de Lyon), Lyon');
  assert.equal(lieuDeVente('ARTS DE LA TABLE - CORBAS'), 'Lyon Enchères (Hôtel des Ventes de Lyon), Corbas');
});

test('villeDeLaVente : ville de la salle lue dans l\'encadré d\'adresse de la page de la vente (#332)', () => {
  // Vente 3932 (18/06/2025) : titre sans lieu, tenue à l'Annexe de Corbas d'après sa page.
  const html = fixture('auction-3932-encadre.html');
  assert.equal(analyserPageVente(html).titre, 'ARTS DE LA TABLE & VINS');
  assert.equal(villeDeLaVente(html), 'Corbas');
  assert.equal(lieuDeVente('ARTS DE LA TABLE & VINS', '', villeDeLaVente(html)), 'Lyon Enchères (Hôtel des Ventes de Lyon), Corbas');
  // Encadré « Contact » des autres pages (bureaux du quai Jules Courmont) : pas une salle de vente.
  assert.equal(villeDeLaVente('<div id="aside"><div><h1>Contact</h1><b>BUREAUX & SHOWROOM</b><br />4, quai Jules Courmont<br />69002 Lyon<br />Tél : 04</div></div>'), null);
  assert.equal(villeDeLaVente(fixture('resultats-r1.html')), null);
  assert.equal(villeDeLaVente('<div id="aside"><div><b>Salle</b><br />1, rue X<br />69007 LYON 7E<br />Téléphone : 04</div></div>'), 'Lyon', 'arrondissement non gardé');
  assert.equal(villeDeLaVente('<div id="aside"><div><b>Salle</b><br />2, rue Y<br />69100 VILLEURBANNE<br />Téléphone : 04</div></div>'), 'Villeurbanne');
});

test('analyserPageVente : titre, date, frais, pagination, lots adjugés ou non, descriptions tronquées', () => {
  const page = analyserPageVente(fixture('auction-3864-r1.html'));
  assert.equal(page.titre, 'VENTE VINS - CLASSIQUE');
  assert.equal(page.date, '2023-12-05');
  assert.deepEqual(page.frais, { volontaire: 25.2, judiciaire: null });
  assert.equal(page.pages, 2);
  assert.equal(page.lots.length, 7);
  const lot17 = page.lots.find((l) => l.numero === '17');
  assert.deepEqual([lot17.adjuge, lot17.tronquee, lot17.estimation], [{ montant: 1300, texte: 'Adjugé : 1 300 €' }, false, '1 200 € à 1 800 €']);
  assert.match(lot17.description, /^6 B R COTE ROTIE, LA MOULINE, 1997, E\.Guigal\./);
  assert.equal(lot17.href, '/fr/lot-3864-744319-17_6_b_r_cote_rotie_mouline_1997_e.guiga');
  const lot16 = page.lots.find((l) => l.numero === '16');
  assert.equal(lot16.adjuge, null, 'invendu : pas d’« Adjugé »');
  const lot34 = page.lots.find((l) => l.numero === '34');
  assert.equal(lot34.tronquee, true);
  assert.equal(lot34.adjuge.montant, 1550);
  assert.equal(dernierePage(fixture('auction-3864-r2.html')), 2);
  assert.equal(dernierePage('<html></html>'), 1);
  assert.deepEqual(fraisPublies(fixture('auction-4001-r1.html')), { volontaire: 27, judiciaire: null });
  assert.deepEqual(fraisPublies("Frais de vente : 25,2% TTC en sus de l'adjudication. Les lots précédés d'un astérisque sont présentés avec des frais judiciaires de 14,28% TTC"), { volontaire: 25.2, judiciaire: 14.28 });
  const p4001 = analyserPageVente(fixture('auction-4001-r1.html'));
  assert.equal(p4001.date, '2026-10-07');
  assert.equal(p4001.pages, 4);
  assert.equal(p4001.lots.find((l) => l.numero === '6,1').adjuge.montant, 570);
  assert.equal(p4001.lots.find((l) => l.numero === '6').adjuge.montant, 120);
});

test('collecter : le lieu vient de l\'encadré de la page de la vente, pas du titre (#332)', async () => {
  const encadre = fixture('auction-3932-encadre.html').match(/<div id="aside">.*?<\/div><\/div>/s)[0];
  const { lignes } = await collecter(ctxDe(httpSimule({ encadre })));
  const mouline97 = lignes.find((l) => l.lot_number === '17');
  assert.equal(mouline97.sale_name, 'VENTE VINS - CLASSIQUE', 'titre sans lieu');
  assert.equal(mouline97.venue, 'Lyon Enchères (Hôtel des Ventes de Lyon), Corbas');
  assert.ok(lignes.every((l) => l.venue.endsWith(', Corbas')));
});

test('analyserPageLot : description complète et prix recoupé', () => {
  const lot = analyserPageLot(fixture('lot-3864-744336.html'));
  assert.equal(lot.description, "6 B R COTE ROTIE, LA LANDONNE, 1995, E.Guigal. Caisse bois d'origine, manque le couvercle Étiquettes légèrement tachées, usées et une étiquette légèrement déchirée", 'paragraphe complet, pas l’en-tête abrégé « légèrement... »');
  assert.equal(analyserPageLot(fixture('lot-3864-744319.html')).adjuge.montant, 1300);
  assert.deepEqual(lot.adjuge, { montant: 1550, texte: 'Adjugé : 1 550 €' });
  assert.deepEqual(analyserPageLot('<html></html>'), { description: '', adjuge: null });
});

test('creerDetecteurIndices : indice du référentiel dans une description tronquée', () => {
  const aIndice = creerDetecteurIndices(referentiel);
  assert.equal(aIndice('6 B R COTE ROTIE, LA LANDONNE, 1995, E.Guigal. Caisse bois d\'origine, manque le couvercle Étiquettes légèrement...'), true);
  assert.equal(aIndice('2 B comprenant : 1 bouteille de Pouilly Fuissé Terres secrétes 2018 ;1 bouteille de Mercurey...'), false);
  assert.equal(aIndice('1 bouteille Alter Ego du château Palmer Margaux 2019.'), false);
});

test('collecter : prix marteau avec taux publié, page du lot lue quand la liste tronque, fenêtre et filtres', async () => {
  const http = httpSimule();
  const resultat = await collecter(ctxDe(http));
  assert.deepEqual(http.demandees, [
    'https://www.lyon-encheres.fr/fr/resultats/resultats_ventes/',
    'https://www.lyon-encheres.fr/fr/resultats/resultats_ventes/?r=2',
    'https://www.lyon-encheres.fr/fr/auction-3864-vente_vins_classique',
    'https://www.lyon-encheres.fr/fr/auction-3864-vente_vins_classique?r=2',
    'https://www.lyon-encheres.fr/fr/lot-3864-744303-1_cote_rotie_caisse_panache_trilogie_201',
    'https://www.lyon-encheres.fr/fr/lot-3864-744336-34_6_b_r_cote_rotie_landonne_1995_e.guig',
  ], 'la vente du 2026-10-07 est après jusqu, la liste s’arrête sous depuis (30/11/2023), seuls les lots tronqués avec indice font lire leur page');
  assert.equal(resultat.pagesLues, 5, 'la page du lot 1 n’existe pas dans la simulation (404)');
  const { lignes, horsReferentiel, notes } = resultat;

  const mouline97 = lignes.find((l) => l.lot_number === '17');
  assert.deepEqual(mouline97, {
    wine_name: 'Guigal Côte-Rôtie La Mouline',
    producer: 'E. Guigal',
    vintage: '1997',
    kind: 'enchere_marteau',
    price: 216.67,
    currency: 'EUR',
    format: 'bouteille',
    lot_quantity: 6,
    includes_buyer_premium: false,
    buyer_premium_pct: 25.2,
    observed_at: '2023-12-05',
    country: 'FR',
    venue: 'Lyon Enchères (Hôtel des Ventes de Lyon), Lyon',
    sale_name: 'VENTE VINS - CLASSIQUE',
    lot_number: '17',
    url: 'https://www.lyon-encheres.fr/fr/auction-3864-vente_vins_classique',
    license: source.license,
    source_title: 'VENTE VINS - CLASSIQUE – Mardi 05 Décembre 2023 – Résultats (Lyon Enchères)',
    source_published_at: '2023-12-05',
    evidence: 'Adjugé : 1 300 € — 6 B R COTE ROTIE, LA MOULINE, 1997, E.Guigal.',
    notes: mouline97.notes,
    external_ref: 'lyon-encheres-hotel-des-ventes-de-lyon-lyon:2023-12-05:lot-3864-17:guigal-cote-rotie-la-mouline:1997:bouteille',
  });
  assert.match(mouline97.notes, /1 300 ÷ 6 = 216,67 €/);
  assert.match(mouline97.notes, /frais de vente : 25,2 %/);

  const landonne95 = lignes.find((l) => l.lot_number === '34');
  assert.equal(landonne95.wine_name, 'Guigal Côte-Rôtie La Landonne');
  assert.equal(landonne95.price, 258.33, '1 550 € ÷ 6');
  assert.equal(landonne95.url, 'https://www.lyon-encheres.fr/fr/lot-3864-744336-34_6_b_r_cote_rotie_landonne_1995_e.guig', 'URL de la page effectivement lue');
  assert.match(landonne95.notes, /Description complète lue sur la page publique du lot/);
  assert.match(landonne95.evidence, /^Adjugé : 1 550 € — 6 B R COTE ROTIE, LA LANDONNE, 1995/);

  assert.deepEqual(lignes.filter((l) => l.wine_name === 'Guigal Côte-Rôtie La Mouline').map((l) => [l.lot_number, l.price]).sort(), [['17', 216.67], ['19', 330], ['71', 150]]);
  assert.ok(!lignes.some((l) => l.lot_number === '16'), 'invendu');
  assert.ok(!lignes.some((l) => l.lot_number === '1'), 'lot mixte « caisse panachée », page du lot absente');
  const turque95 = lignes.find((l) => l.lot_number === '52');
  assert.equal(turque95.wine_name, 'Guigal Côte-Rôtie La Turque', '« COTE ROTIE LA TURQUE » sans virgule : appellation du vin accolée à son nom');
  assert.equal(turque95.price, 175, '350 € ÷ 2');
  assert.ok(!lignes.some((l) => l.lot_number === '126'), 'Mouton Cadet n’est pas Mouton Rothschild');
  assert.ok(!lignes.some((l) => l.lot_number === '149'), '« CHAMPAGNE. Dom Perignon. Vintage 2003. 1 bt. » : quantité en fin de description, refusée');
  assert.equal(horsReferentiel.length, 0, 'aucune cuvée espagnole dans cette vente');

  for (const l of lignes) {
    assert.ok(l.evidence.split(/\s+/).length <= 15, l.evidence);
    assert.match(l.evidence, /^Adjugé : [\d ]+€ — /);
    assert.equal(l.kind, 'enchere_marteau');
    assert.equal(l.buyer_premium_pct, 25.2);
    assert.equal(l.observed_at, '2023-12-05');
  }
  assert.ok(notes.some((n) => /écarté : page du lot non lue 1/.test(n)), notes.join('\n'));
  assert.ok(notes.some((n) => /pages de lots lues 1/.test(n)));
  assert.ok(notes.some((n) => /non vendu ou résultat non publié 2/.test(n)));
  assert.ok(notes.some((n) => /1 page\(s\) non lue\(s\)/.test(n)));
});

test('collecter : plafond de requêtes et refus des pages illisibles', async () => {
  const http = httpSimule();
  const limite = await collecter(ctxDe(http, { maxRequetes: 3 }));
  assert.equal(http.demandees.length, 3);
  assert.ok(limite.notes.some((n) => /Plafond de 3 requêtes atteint/.test(n)));
  assert.ok(limite.lignes.some((l) => l.lot_number === '17'), 'la première page de la vente est exploitée');
  assert.ok(!limite.lignes.some((l) => l.lot_number === '34'), 'page du lot non lue : pas de ligne devinée depuis la description tronquée');

  const vide = { async get(url) { return { status: 200, texte: '<html><body>maintenance</body></html>', url, enTetes: {} }; } };
  await assert.rejects(collecter(ctxDe(vide)), ErreurCollecte);
  await assert.rejects(collecter(ctxDe(vide, { jusqu: 'demain' })), ErreurCollecte);
});
