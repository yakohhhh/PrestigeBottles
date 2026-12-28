import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ErreurCollecte, indexerReferentiel } from './commun.mjs';
import {
  LIEU,
  analyserDescriptionFr,
  appellationsParVin,
  analyserPageVente,
  collecter,
  couleurCompatible,
  dateDepuisJourEtMois,
  dateFrancaise,
  estVenteCaritative,
  estVenteDeVins,
  fraisPublies,
  rapprocherFr,
  source,
  ventesDeListe,
  vinsNommesParAppellation,
} from './avignon-encheres.mjs';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'avignon-encheres');
const fixture = (nom) => readFileSync(resolve(FIXTURES, nom), 'utf8');

/** Extrait du référentiel (noms et alias copiés de referentiel.data.ts). */
const referentiel = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Château Margaux', name: 'Château Margaux', appellation: 'Margaux', wineType: 'vin_rouge', country: 'FR', aliases: [] },
  { producer: 'Château Margaux', name: 'Pavillon Rouge du Château Margaux', appellation: 'Margaux', wineType: 'vin_rouge', country: 'FR', aliases: ['Pavillon Rouge'] },
  { producer: 'Château Palmer', name: 'Château Palmer', appellation: 'Margaux', wineType: 'vin_rouge', country: 'FR', aliases: ['Palmer'] },
  { producer: 'Château Cheval Blanc', name: 'Château Cheval Blanc', appellation: 'Saint-Émilion Grand Cru', wineType: 'vin_rouge', country: 'FR', aliases: ['Cheval Blanc'] },
  { producer: 'Château Rayas', name: 'Château Rayas Châteauneuf-du-Pape', appellation: 'Châteauneuf-du-Pape', wineType: 'vin_rouge', country: 'FR', aliases: ['Rayas'] },
  { producer: 'Domaine de la Grange des Pères', name: 'Domaine de la Grange des Pères Rouge', appellation: null, wineType: 'vin_rouge', country: 'FR', aliases: ['Grange des Pères'] },
  { producer: 'Tenuta San Guido', name: 'Sassicaia', appellation: 'Bolgheri Sassicaia', wineType: 'vin_rouge', country: 'IT', aliases: ['Tenuta San Guido Sassicaia'] },
  { producer: 'Taittinger', name: 'Taittinger Comtes de Champagne Blanc de Blancs', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Comtes de Champagne'] },
  { producer: 'Ruinart', name: 'Dom Ruinart Blanc de Blancs', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Ruinart'] },
  { producer: 'Louis Roederer', name: 'Louis Roederer Cristal', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Cristal', 'Roederer Cristal'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Perignon'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon Rosé', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Perignon Rose'] },
];
const index = indexerReferentiel(referentiel);
const nomsAppellation = vinsNommesParAppellation(referentiel);

function httpSimule() {
  const demandees = [];
  const page = (nom, url) => ({ status: 200, texte: fixture(nom), url, enTetes: {} });
  const absente = (url) => ({ status: 404, texte: '', url, enTetes: {} });
  return {
    demandees,
    async get(url) {
      demandees.push(url);
      const u = new URL(url);
      if (u.hostname !== 'www.avignon-encheres.com') return absente(url);
      if (u.pathname === '/resultats/') return page('resultats-p1.html', url);
      const liste = u.pathname.match(/^\/resultats\/page\/(\d+)\/$/);
      if (liste) return ['2', '3'].includes(liste[1]) ? page(`resultats-p${liste[1]}.html`, url) : absente(url);
      const vente = u.pathname.match(/^\/ventes\/(grands-vins-alcools-9|vins-et-spiritueux-2|grands-vins-alcools-8)\/$/);
      if (vente) return page(`vente-${vente[1]}.html`, url);
      return absente(url);
    },
  };
}
const ctxDe = (http, extra = {}) => ({ depuis: '2023-11-23', jusqu: '2026-11-23', referentiel, http, log: () => {}, ...extra });

test('source : fiche avignon-encheres, hôte, licence', () => {
  assert.equal(source.id, 'avignon-encheres');
  assert.deepEqual(source.hotes, ['avignon-encheres.com']);
  assert.match(source.license, /Hôtel des ventes d'Avignon/);
});

test('dates françaises', () => {
  assert.equal(dateFrancaise('Samedi 15 novembre 2025'), '2025-11-15');
  assert.equal(dateFrancaise('Vente de Vins et Alcools le Samedi 15 Novembre 2025 à 9h30'), '2025-11-15');
  assert.equal(dateFrancaise('Mardi&nbsp;05&nbsp;D&eacute;cembre&nbsp;2023 &agrave; 10h'), '2023-12-05');
  assert.equal(dateFrancaise('1er février 2024'), '2024-02-01');
  assert.equal(dateFrancaise('le 32 mars 2024'), null);
  assert.equal(dateFrancaise('2025'), null);
  assert.equal(dateDepuisJourEtMois('Samedi 21 novembre à 10h00 et 14h00', 'novembre 2026'), '2026-11-21');
  assert.equal(dateDepuisJourEtMois('Samedi 21 novembre à 10h00', 'bientôt'), null);
});

test('analyserDescriptionFr : quantité, format, couleur, millésime, libellé ; lots mixtes et formats absents refusés', () => {
  assert.deepEqual(analyserDescriptionFr('Une Bouteille Vega Sicilia Unico 2000.'), { judiciaire: false, quantite: 1, format: 'bouteille', millesime: '2000', libelle: 'Vega Sicilia Unico', reste: 'Vega Sicilia Unico 2000.', couleur: null });
  assert.deepEqual(analyserDescriptionFr('2 Bouteilles de Grange des Pères rouge 2018.'), { judiciaire: false, quantite: 2, format: 'bouteille', millesime: '2018', libelle: 'Grange des Pères rouge', reste: 'Grange des Pères rouge 2018.', couleur: 'rouge' });
  assert.equal(analyserDescriptionFr('Un Magnum Grange des Pères rouge 2015.').format, 'magnum');
  assert.equal(analyserDescriptionFr('12 blles Hermitage La chapelle de Jaboulet 1998 CBO').quantite, 12);
  const lyon = analyserDescriptionFr('6 B R COTE ROTIE, LA MOULINE, 1997, E.Guigal. Caisse bois d\'origine');
  assert.deepEqual([lyon.quantite, lyon.format, lyon.couleur, lyon.millesime, lyon.libelle], [6, 'bouteille', 'rouge', '1997', 'COTE ROTIE, LA MOULINE']);
  assert.deepEqual(analyserDescriptionFr('*3 Magnums de Saint Joseph 2020 rouge Domaine des Pierrots.'), { judiciaire: true, quantite: 3, format: 'magnum', millesime: '2020', libelle: 'Saint Joseph', reste: 'Saint Joseph 2020 rouge Domaine des Pierrots.', couleur: null });
  const magnumSeul = analyserDescriptionFr('Magnum, Carruades de Lafite Rothschild, Pauillac 1985. cb (légèrement bas)');
  assert.deepEqual([magnumSeul.quantite, magnumSeul.format, magnumSeul.libelle], [1, 'magnum', 'Carruades de Lafite Rothschild, Pauillac']);
  assert.equal(analyserDescriptionFr('1 DM R MOUTON CADET, BARON PHILIPPE DE ROTHSCHILD 1994').format, 'double-magnum');
  assert.equal(analyserDescriptionFr('Une caisse de six magnums château la Mouline, 1999 EN L\'ETAT').quantite, 6);
  assert.equal(analyserDescriptionFr('Une BOUTEILLE Château D\'YQUEM, 1° cru supérieur Sauternes 1986 (EA)').libelle, 'Château D\'YQUEM, 1° cru supérieur Sauternes');
  assert.equal(analyserDescriptionFr('1 blle Rayas blanc 2010 (étiquette sale)').couleur, 'blanc');
  assert.equal(analyserDescriptionFr('6 BOUTEILLES CHAMPAGNE, Ruinart Brut').millesime, null);
  assert.deepEqual(analyserDescriptionFr('Château MOUTON ROTHSCHILD, 1972. (LB) Lot vendu en l\'état'), { judiciaire: false, raison: 'quantité ou format non publié en tête de description' });
  assert.deepEqual(analyserDescriptionFr('CHAMPAGNE. Dom Perignon. Vintage 2003. 1 bt.'), { judiciaire: false, raison: 'quantité ou format non publié en tête de description' });
  assert.equal(analyserDescriptionFr('2 Bouteilles Région Bordeaux : 1x Château Montrose 1954 et 1x Mouton Rothschild 1973').raison, 'lot mixte (plusieurs vins ou millésimes)');
  assert.equal(analyserDescriptionFr('6 Bouteilles de Châteauneuf du Pape rouge Cuvée des Hospices : 3x 1978, 2x 1980 et 1x 1981').raison, 'lot mixte (plusieurs vins ou millésimes)');
  assert.equal(analyserDescriptionFr('9 blles divers pays, divers millésimes').raison, 'lot mixte (plusieurs vins ou millésimes)');
  assert.equal(analyserDescriptionFr('6 verres à vin en cristal').raison, 'quantité ou format non publié en tête de description');
  assert.equal(analyserDescriptionFr('Une caisse de six magnums château la Mouline, 1999').format, 'magnum');
});

test('rapprocherFr : appellation du vin et classement accolés au nom, sans séparateur', () => {
  const appellations = appellationsParVin(referentiel);
  const options = { nomsAppellation, appellations };
  const nom = (libelle, extra = {}) => rapprocherFr(index, libelle, { ...options, ...extra }).vin?.name ?? null;
  assert.equal(appellations.get('Château Palmer'), 'margaux');
  assert.equal(appellations.has('Domaine de la Grange des Pères Rouge'), false, 'vin sans appellation au référentiel');

  assert.equal(nom('Château Palmer Margaux'), 'Château Palmer', 'appellation après le nom');
  assert.equal(nom('Margaux GCC Château Palmer'), 'Château Palmer', 'appellation et classement avant le nom');
  assert.equal(nom('Château Margaux GCC'), 'Château Margaux', 'classement seul');
  assert.equal(nom('Château Margaux Premier grand cru classé'), 'Château Margaux');
  assert.equal(nom('Château Cheval Blanc Saint-Emilion GCC'), 'Château Cheval Blanc', '« Saint-Emilion » pour « Saint-Émilion Grand Cru »');
  assert.equal(nom('Saint-Emilion Grand Cru Château Cheval Blanc 1er GCC A'), 'Château Cheval Blanc');
  assert.equal(nom('Cheval Blanc Saint Emilion GCC'), 'Château Cheval Blanc', 'par un alias');
  assert.equal(nom('Châteauneuf-du-Pape Rayas rouge', { couleur: 'rouge' }), 'Château Rayas Châteauneuf-du-Pape', 'mot de couleur final retiré avant');
  assert.deepEqual(rapprocherFr(index, 'Rayas Châteauneuf-du-Pape blanc', { ...options, couleur: 'blanc' }), { incompatible: 'couleur blanc' });

  // Jamais approché : le reste doit être un nom du référentiel, l'appellation celle du vin.
  assert.equal(nom('Alter Ego du château Palmer Margaux'), null, 'autre vin du même château');
  assert.equal(nom('Château Palmer Pauillac'), null, 'appellation d’un autre vin');
  assert.equal(nom('Château Palmer Cantenac'), null, 'mot qui n’est pas l’appellation');
  assert.equal(nom('Château Margaux à Pomerol'), null);
  assert.equal(nom('Pavillon Blanc du Château Margaux Margaux'), null);
  assert.equal(nom('Château Latour Martillac, Grand cru classé de graves'), null, 'libellé à séparateur : règle non appliquée');
  assert.equal(rapprocherFr(index, 'Château Palmer Margaux', { nomsAppellation }).vin, undefined, 'sans `appellations`, comportement inchangé');
});

test('rapprocherFr : exact, couleur compatible, appellation citée après un autre domaine refusée', () => {
  assert.equal(rapprocherFr(index, 'Vega Sicilia Unico').vin.name, 'Vega Sicilia Único');
  assert.equal(rapprocherFr(index, 'Grange des Pères rouge', { couleur: 'rouge' }).vin.name, 'Domaine de la Grange des Pères Rouge', 'mot de couleur final retiré');
  assert.deepEqual(rapprocherFr(index, 'Grange des Pères blanc', { couleur: 'blanc' }), { incompatible: 'couleur blanc' });
  assert.deepEqual(rapprocherFr(index, 'Rayas', { couleur: 'blanc' }), { incompatible: 'couleur blanc' });
  assert.equal(rapprocherFr(index, 'Champagne brut "Dom Perignon').vin.name, 'Dom Pérignon', '« Champagne brut » en tête retiré, guillemets ignorés');
  assert.equal(rapprocherFr(index, 'Dom Pérignon rosé').vin.name, 'Dom Pérignon Rosé');
  assert.equal(rapprocherFr(index, 'Dom Pérignon rosé', { couleur: 'rose' }).vin.name, 'Dom Pérignon Rosé');
  assert.equal(rapprocherFr(index, 'Château Margaux', { nomsAppellation }).vin.name, 'Château Margaux');
  assert.deepEqual(rapprocherFr(index, 'BRANE-CANTENAC, Château Margaux', { nomsAppellation }), { incompatible: 'appellation citée après un autre domaine' });
  assert.equal(rapprocherFr(index, 'Château Margaux, Pavillon Rouge', { nomsAppellation }).vin.name, 'Pavillon Rouge du Château Margaux');
  assert.deepEqual(rapprocherFr(index, 'Hermitage La chapelle de Jaboulet'), {}, 'jamais approché');
  assert.deepEqual([...nomsAppellation], ['Château Margaux']);
  assert.equal(couleurCompatible({ wineType: 'champagne', name: 'Dom Pérignon' }, 'blanc'), true);
  assert.equal(couleurCompatible({ wineType: 'champagne', name: 'Dom Pérignon Rosé' }, 'blanc'), false);
  assert.equal(couleurCompatible({ wineType: 'vin_rouge', name: 'Rayas' }, null), true);
});

test('ventesDeListe : mois, titres, dates ; filtres vins et caritatif', () => {
  const ventes = ventesDeListe(fixture('resultats-p1.html'));
  assert.ok(ventes.length >= 5);
  assert.deepEqual(ventes[0].mois, 'novembre 2026');
  assert.equal(ventes[0].date, '2026-11-21');
  const vins = ventes.find((v) => v.url.endsWith('/ventes/grands-vins-alcools-9/'));
  assert.deepEqual([vins.titre, vins.date], ['Grands Vins & Alcools', '2025-11-15']);
  assert.equal(estVenteDeVins(vins.titre), true);
  assert.equal(estVenteDeVins("Tableaux, Meubles & Objets d'Art"), false);
  assert.equal(estVenteDeVins('Grands Vins et Alcools'), true);
  assert.equal(estVenteCaritative('Vente caritative de vins au profit des Restos du Cœur'), true);
  assert.equal(estVenteCaritative('Grands Vins & Alcools'), false);
  assert.deepEqual(ventesDeListe('<html></html>'), []);
});

test('fraisPublies et analyserPageVente : taux volontaires et judiciaires, lots, résultats', () => {
  assert.deepEqual(fraisPublies(fixture('vente-grands-vins-alcools-9.html')), { volontaire: 25, judiciaire: 14.28 });
  assert.deepEqual(fraisPublies(fixture('vente-vins-et-spiritueux-2.html')), { volontaire: 24, judiciaire: 14.28 });
  assert.deepEqual(fraisPublies(fixture('vente-grands-vins-alcools-8.html')), { volontaire: null, judiciaire: null });
  assert.deepEqual(fraisPublies('<p>Frais : 24% TTC</p>'), { volontaire: 24, judiciaire: null });

  const page = analyserPageVente(fixture('vente-grands-vins-alcools-9.html'));
  assert.equal(page.titre, 'Grands Vins & Alcools');
  assert.equal(page.date, '2025-11-15');
  assert.equal(page.lots.length, 11);
  const margaux = page.lots.find((l) => l.numero === '258');
  assert.deepEqual([margaux.resultat, margaux.resultatTexte, margaux.estimation], [300, 'Résultat : 300€', '200€ / 300€']);
  assert.match(margaux.description, /^Une Bouteille de Château Margaux 2006/);
  assert.match(margaux.url, /^https:\/\/www\.avignon-encheres\.com\/lot\//);
  const invendu = page.lots.find((l) => l.numero === '148 B');
  assert.equal(invendu.resultat, null);
  const judiciaire = page.lots.find((l) => l.numero === '24');
  assert.ok(judiciaire.description.startsWith('*'));
  assert.equal(analyserDescriptionFr(judiciaire.description).judiciaire, true);
});

test('collecter : prix marteau par bouteille avec taux publié, hors-référentiel espagnol, vente sans taux', async () => {
  const http = httpSimule();
  const resultat = await collecter(ctxDe(http));
  assert.deepEqual(http.demandees, [
    'https://www.avignon-encheres.com/resultats/',
    'https://www.avignon-encheres.com/resultats/page/2/',
    'https://www.avignon-encheres.com/resultats/page/3/',
    'https://www.avignon-encheres.com/ventes/grands-vins-alcools-9/',
    'https://www.avignon-encheres.com/ventes/vins-et-spiritueux-2/',
    'https://www.avignon-encheres.com/ventes/grands-vins-alcools-8/',
  ], 'liste lue jusqu’au mois sous depuis (juin 2023), vente caritative et ventes hors vins ignorées');
  assert.equal(resultat.pagesLues, 6);
  const { lignes, horsReferentiel, notes } = resultat;

  const margaux2006 = lignes.find((l) => l.lot_number === '258');
  assert.deepEqual(margaux2006, {
    wine_name: 'Château Margaux',
    producer: 'Château Margaux',
    vintage: '2006',
    kind: 'enchere_marteau',
    price: 300,
    currency: 'EUR',
    format: 'bouteille',
    lot_quantity: 1,
    includes_buyer_premium: false,
    buyer_premium_pct: 25,
    observed_at: '2025-11-15',
    country: 'FR',
    venue: LIEU,
    sale_name: 'Grands Vins & Alcools',
    lot_number: '258',
    url: 'https://www.avignon-encheres.com/ventes/grands-vins-alcools-9/',
    license: source.license,
    source_title: "Grands Vins & Alcools – 15 novembre 2025 – Résultats (Hôtel des ventes d'Avignon)",
    source_published_at: '2025-11-15',
    evidence: 'Résultat : 300€ Une Bouteille de Château Margaux 2006.',
    notes: margaux2006.notes,
    external_ref: 'hotel-des-ventes-d-avignon-avignon-encheres-avignon:2025-11-15:lot-258:chateau-margaux:2006:bouteille',
  });
  assert.match(margaux2006.notes, /prix marteau ; la page de la vente indique « Frais : 25 % TTC » et « 14,28 % TTC pour les ventes judiciaires/);

  const pavillon = lignes.find((l) => l.lot_number === '445');
  assert.deepEqual([pavillon.wine_name, pavillon.price, pavillon.lot_quantity, pavillon.vintage], ['Pavillon Rouge du Château Margaux', 80, 6, '1993'], '480 € ÷ 6');
  assert.match(pavillon.notes, /480 ÷ 6 = 80 €/);

  const margaux1995 = lignes.find((l) => l.lot_number === '263');
  assert.deepEqual([margaux1995.price, margaux1995.buyer_premium_pct, margaux1995.observed_at, margaux1995.sale_name], [290, 24, '2024-12-14', 'Grands Vins et Alcools']);

  assert.ok(!lignes.some((l) => l.observed_at === '2023-12-16'), 'vente du 16/12/2023 sans taux publié : aucune ligne du référentiel');
  assert.ok(notes.some((n) => /Grands Vins & Alcools \(2023-12-16\) : aucun taux de frais publié/.test(n)), notes.join('\n'));
  assert.ok(!lignes.some((l) => l.lot_number === '148 B'), 'lot mixte et invendu écarté');
  assert.ok(!lignes.some((l) => l.lot_number === '217'), '« Grand Corbin-D’Espagne » : lot mixte, pas une cuvée espagnole');
  assert.ok(!horsReferentiel.some((l) => l.lot_number === '217'));

  const teofilo = horsReferentiel.find((l) => l.lot_number === '127');
  assert.equal(teofilo.wine_name, 'Ribera Del Duero rouge Teofilo Reyes Tempranillo Tamiz');
  assert.equal(teofilo.producer, '');
  assert.equal(teofilo.appellation_publiee, 'Ribera del Duero');
  assert.deepEqual([teofilo.price, teofilo.lot_quantity, teofilo.vintage, teofilo.buyer_premium_pct], [8.75, 8, '2018', 24], '70 € ÷ 8');
  assert.match(teofilo.notes, /^Hors référentiel \(cuvée espagnole\)/);
  assert.equal(horsReferentiel.find((l) => l.lot_number === '128').appellation_publiee, 'Rioja');
  const otazu = horsReferentiel.find((l) => l.lot_number === '214');
  assert.equal(otazu.appellation_publiee, 'Navarra');
  assert.equal(otazu.buyer_premium_pct, undefined, 'aucun taux publié pour cette vente');
  assert.equal(otazu.observed_at, '2023-12-16');

  for (const l of [...lignes, ...horsReferentiel]) {
    assert.ok(l.evidence.split(/\s+/).length <= 15, l.evidence);
    assert.match(l.evidence, /^Résultat : \d+€ /);
    assert.equal(l.kind, 'enchere_marteau');
    assert.equal(l.currency, 'EUR');
    assert.equal(l.country, 'FR');
    assert.equal(l.license, source.license);
    assert.match(l.url, /^https:\/\/www\.avignon-encheres\.com\/ventes\//);
  }
  assert.ok(notes.some((n) => /vente caritative écartée 1/.test(n)));
  assert.ok(notes.some((n) => /rapprochement incompatible \(couleur blanc\)/.test(n)), 'Grange des Pères blanc / Cristal blanc : couleur incompatible, pas de ligne');
});

test('collecter : fenêtre, plafond de requêtes, refus des pages illisibles', async () => {
  const recent = httpSimule();
  const { lignes } = await collecter(ctxDe(recent, { depuis: '2025-01-01', jusqu: '2025-12-31' }));
  assert.ok(lignes.length > 0 && lignes.every((l) => l.observed_at.startsWith('2025')));
  assert.ok(!recent.demandees.includes('https://www.avignon-encheres.com/ventes/vins-et-spiritueux-2/'), 'vente de 2024 hors fenêtre : page non lue');
  assert.ok(!recent.demandees.includes('https://www.avignon-encheres.com/resultats/page/3/'), 'décembre 2024 déjà sous depuis : pas de page 3');

  const plafond = httpSimule();
  const limite = await collecter(ctxDe(plafond, { maxRequetes: 4 }));
  assert.equal(plafond.demandees.length, 4);
  assert.ok(limite.notes.some((n) => /Plafond de 4 requêtes atteint/.test(n)));
  assert.ok(limite.lignes.length > 0);

  const vide = { async get(url) { return { status: 200, texte: '<html><body>maintenance</body></html>', url, enTetes: {} }; } };
  await assert.rejects(collecter(ctxDe(vide)), ErreurCollecte);
  await assert.rejects(collecter(ctxDe(vide, { depuis: '23/11/2023' })), ErreurCollecte);
});
