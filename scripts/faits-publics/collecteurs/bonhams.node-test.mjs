import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ErreurCollecte, indexerReferentiel } from './commun.mjs';
import {
  analyserParenthese,
  analyserTitre,
  anonymiserTitre,
  candidatsLibelle,
  cartesDeLots,
  collecter,
  dateLocale,
  indicesEspagnols,
  rapprocher,
  requetesDuReferentiel,
  source,
  vacationsDePage,
} from './bonhams.mjs';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'bonhams');
const fixture = (nom) => readFileSync(resolve(FIXTURES, nom), 'utf8');

/** Extrait du référentiel (noms et alias copiés de referentiel.data.ts). */
const referentiel = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Valbuena 5º', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Valbuena 5º', 'Valbuena 5', 'Vega Sicilia Valbuena', 'Vega Sicilia Valbuena 5'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único Reserva Especial', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Unico Reserva Especial', 'Vega Sicilia Unico Reserva Especial'], nvAllowed: true },
  { producer: 'Bodegas y Viñedos Alión', name: 'Alión', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Alion', 'Bodegas Alion'] },
  { producer: 'Dominio de Pingus', name: 'Pingus', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Dominio de Pingus'] },
  { producer: 'Dominio de Pingus', name: 'Flor de Pingus', appellation: 'Ribera del Duero', wineType: 'vin_rouge', country: 'ES', aliases: ['Pingus Flor de Pingus', 'Flor de Pingus Ribera del Duero'] },
  { producer: 'Château Margaux', name: 'Château Margaux', appellation: 'Margaux', wineType: 'vin_rouge', country: 'FR', aliases: [] },
  { producer: 'Château Margaux', name: 'Pavillon Rouge du Château Margaux', appellation: 'Margaux', wineType: 'vin_rouge', country: 'FR', aliases: ['Pavillon Rouge'] },
  { producer: 'Château Lafite Rothschild', name: 'Château Lafite Rothschild', appellation: 'Pauillac', wineType: 'vin_rouge', country: 'FR', aliases: ['Lafite Rothschild', 'Lafite'] },
  { producer: 'Château Lafite Rothschild', name: 'Carruades de Lafite', appellation: 'Pauillac', wineType: 'vin_rouge', country: 'FR', aliases: ['Carruades de Lafite Rothschild'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Perignon', 'Moët & Chandon Dom Pérignon'] },
  { producer: 'Moët & Chandon', name: 'Dom Pérignon Rosé', appellation: 'Champagne', wineType: 'champagne', country: 'FR', aliases: ['Dom Perignon Rose'] },
];
const index = indexerReferentiel(referentiel);

/** Client http simulé : pages de fixtures par URL, 404 sinon ; aucune requête réseau. */
function httpSimule() {
  const demandees = [];
  const page = (nom) => ({ status: 200, texte: fixture(nom), enTetes: {} });
  return {
    demandees,
    get requetes() {
      return demandees.length;
    },
    async get(url) {
      demandees.push(url);
      const u = new URL(url);
      if (u.hostname !== 'www.bonhams.com') return { status: 404, texte: '', url, enTetes: {} };
      if (u.pathname === '/auctions/results/') {
        assert.equal(u.searchParams.get('categories'), 'Wine & Whisky');
        const p = u.searchParams.get('page') ?? '1';
        return ['1', '2'].includes(p) ? { ...page(`vacations-p${p}.html`), url } : { status: 404, texte: '', url, enTetes: {} };
      }
      if (u.pathname === '/search/') {
        assert.equal(u.searchParams.get('chronology'), 'past');
        assert.equal(u.searchParams.get('departments'), 'Wine');
        assert.equal(u.searchParams.get('sortBy'), 'lots_virtual_sort_hammertime_desc');
        const q = u.searchParams.get('query');
        const p = u.searchParams.get('page') ?? '1';
        if (q === 'Vega Sicilia' && (p === '1' || p === '2')) return { ...page(`recherche-vega-sicilia-p${p}.html`), url };
        if (q === 'Pingus' && p === '1') return { ...page('recherche-pingus-p1.html'), url };
        return { ...page('recherche-vide.html'), url };
      }
      return { status: 404, texte: '', url, enTetes: {} };
    },
  };
}

const ctxDe = (http, extra = {}) => ({ depuis: '2023-11-23', jusqu: '2026-11-23', referentiel, http, log: () => {}, ...extra });

test('source : fiche bonhams, hôte, licence', () => {
  assert.equal(source.id, 'bonhams');
  assert.equal(source.fiche, 'bonhams');
  assert.deepEqual(source.hotes, ['bonhams.com']);
  assert.match(source.license, /Bonhams/);
});

test('analyserParenthese : quantité et format des parenthèses Bonhams', () => {
  assert.deepEqual(analyserParenthese('12 x 750ml'), { quantite: 12, format: 'bouteille', volume_ml: 750, convention: false });
  assert.deepEqual(analyserParenthese('2x Magnum'), { quantite: 2, format: 'magnum', volume_ml: 1500, convention: false });
  assert.deepEqual(analyserParenthese('3 magnums'), { quantite: 3, format: 'magnum', volume_ml: 1500, convention: false });
  assert.deepEqual(analyserParenthese('1 bottle'), { quantite: 1, format: 'bouteille', volume_ml: 750, convention: false });
  assert.deepEqual(analyserParenthese('3 bottles, 750ml'), { quantite: 3, format: 'bouteille', volume_ml: 750, convention: false });
  assert.deepEqual(analyserParenthese('1 bottle, 3L'), { quantite: 1, format: 'double-magnum', volume_ml: 3000, convention: false });
  assert.deepEqual(analyserParenthese('1x 3L'), { quantite: 1, format: 'double-magnum', volume_ml: 3000, convention: false });
  assert.deepEqual(analyserParenthese('3 x 1500ml'), { quantite: 3, format: 'magnum', volume_ml: 1500, convention: false });
  assert.deepEqual(analyserParenthese('6'), { quantite: 6, format: 'bouteille', volume_ml: 750, convention: true });
  assert.deepEqual(analyserParenthese('2 half bottles'), { quantite: 2, format: 'demi-bouteille', volume_ml: 375, convention: false });
  assert.deepEqual(analyserParenthese('1 double magnum'), { quantite: 1, format: 'double-magnum', volume_ml: 3000, convention: false });
  assert.deepEqual(analyserParenthese('1 imperial'), { quantite: 1, format: 'imperiale', volume_ml: 6000, convention: false });
  assert.deepEqual(analyserParenthese('12 x 500ml'), { quantite: 12, format: null, volume_ml: 500, convention: false });
  assert.equal(analyserParenthese('2 x 750ml & 1 x Magnum'), null, 'format composé');
  assert.equal(analyserParenthese('6x37.5'), null, 'contenance ambiguë');
  assert.equal(analyserParenthese('1 primat'), null);
  assert.equal(analyserParenthese(''), null);
});

test('analyserTitre : libellé, millésime et parenthèse ; lots mixtes refusés', () => {
  assert.deepEqual(analyserTitre('Vega Sicilia, Ribera del Duero, Unico, 1998 (3 x 750ml)'), { libelle: 'Vega Sicilia, Ribera del Duero, Unico, 1998', millesime: '1998', parenthese: '3 x 750ml' });
  assert.deepEqual(analyserTitre('Vega Sicilia, Reserva Especial Unico, NV (12 x 750ml)'), { libelle: 'Vega Sicilia, Reserva Especial Unico, NV', millesime: 'NV', parenthese: '12 x 750ml' });
  assert.equal(analyserTitre('Vega Sicilia Unico Reserva Especial (6x 750ml)').millesime, null);
  assert.deepEqual(analyserTitre('Vega Sicilia Unico, 1999 (1 x magnum) Vega Sicilia Unico, 2002 (1 x 750ml)'), { raison: 'lot mixte (plusieurs vins ou millésimes)' });
  assert.deepEqual(analyserTitre('Vega Sicilia Unico 1994 & 1996 (2)'), { raison: 'plusieurs millésimes' });
  assert.deepEqual(analyserTitre('Vega Sicilia Unico 1994'), { raison: 'pas de quantité publiée' });
});

test('candidatsLibelle et rapprocher : exact sur les segments, départages déterministes', () => {
  assert.deepEqual(candidatsLibelle('Vega Sicilia, Ribera del Duero, Unico, 1998').map((c) => c.cle), [
    'vega sicilia ribera del duero unico',
    'vega sicilia ribera del duero',
    'ribera del duero unico',
    'vega sicilia',
    'ribera del duero',
    'unico',
  ]);
  assert.equal(rapprocher(index, 'Vega Sicilia, Ribera del Duero, Unico, 1998').vin.name, 'Vega Sicilia Único');
  assert.equal(rapprocher(index, 'Vega Sicilia Unico, 1994').vin.name, 'Vega Sicilia Único');
  assert.equal(rapprocher(index, 'Dominio de Pingus Pingus, 2004').vin.name, 'Pingus', 'producteur + nom');
  assert.equal(rapprocher(index, 'Dominio de Pingus, Flor de Pingus, 2010').vin.name, 'Flor de Pingus', 'le nom du producteur d’un autre vin s’efface');
  assert.equal(rapprocher(index, 'Château Margaux, Margaux, Pavillon Rouge, 1996').vin.name, 'Pavillon Rouge du Château Margaux');
  assert.equal(rapprocher(index, 'Château Lafite Rothschild, Carruades de Lafite, 1992').vin.name, 'Carruades de Lafite');
  assert.equal(rapprocher(index, 'Dom Pérignon, Rosé, 1996').vin.name, 'Dom Pérignon Rosé', 'un candidat composé l’emporte sur un segment seul');
  assert.equal(rapprocher(index, 'Dom Pérignon, 1996').vin.name, 'Dom Pérignon');
  assert.deepEqual(rapprocher(index, 'Vega Sicilia Alión, 2002'), {}, 'jamais approché : « Vega Sicilia Alión » n’est ni un nom ni un alias');
  assert.deepEqual(rapprocher(index, 'Unico Vega Sicillia 2010, Ribera del Duero'), {}, 'coquille : pas de rapprochement');
  assert.deepEqual(rapprocher(index, 'Duclot Collection - Lafite, Pavillon Rouge, Pingus 2020'), { ambigu: ['Pavillon Rouge du Château Margaux', 'Pingus'] }, 'assortiment : ambigu, jamais choisi');
});

test('indicesEspagnols : appellation ou maison espagnole publiée', () => {
  assert.deepEqual(indicesEspagnols('vega sicilia pintia 2010'), { producer_publie: 'Vega Sicilia', appellation_publiee: '' });
  assert.deepEqual(indicesEspagnols('vega sicilia ribera del duero unico 2008'), { producer_publie: 'Vega Sicilia', appellation_publiee: 'Ribera del Duero' });
  assert.deepEqual(indicesEspagnols('la rioja alta vina ardanza reserva 2012'), { producer_publie: 'La Rioja Alta', appellation_publiee: 'Rioja' });
  assert.equal(indicesEspagnols('chateau calon segur 2005 st estephe'), null);
});

test('anonymiserTitre : noms de personnes retirés des titres de vacation, maisons conservées', () => {
  assert.deepEqual(anonymiserTitre('The Cellar of Dr Alex Exemple: The Legacy of a Pioneering Wine Writer'), { titre: 'The Cellar of [nom du vendeur retiré]: The Legacy of a Pioneering Wine Writer', anonymise: true });
  assert.equal(anonymiserTitre('A Solstice of the Finest Wine featuring the Jo Exemple Collection').titre, 'A Solstice of the Finest Wine featuring the [nom du vendeur retiré] Collection');
  assert.equal(anonymiserTitre('Icons of Elegance: The Private Wine Collection of Marie-Claire Van Exemple').titre, 'Icons of Elegance: The Private Wine Collection of [nom du vendeur retiré]');
  assert.equal(anonymiserTitre('The Leading Role: Wines of Power & Intensity With The Max Exemple Collection').titre, 'The Leading Role: Wines of Power & Intensity With The [nom du vendeur retiré] Collection');
  assert.equal(anonymiserTitre('Chef Jean Exemple: A Journey Through a Cellar').titre, '[nom du vendeur retiré]: A Journey Through a Cellar');
  for (const titre of ['The Cellar of a Gentleman: A Life In Wine - Part II', 'The Oasis Collection: No Reserve – French Fine Wines', 'Direct from the Cellar of Domaine Hubert Lignier – Clos de la Roche and Beyond', 'Wine Legends: An Exceptional Private Collection']) {
    assert.deepEqual(anonymiserTitre(titre), { titre, anonymise: false }, titre);
  }
});

test('dateLocale : heure de marteau dans le fuseau du lieu de vente', () => {
  assert.equal(dateLocale({ datetime: '2026-11-21T04:00:00+00:00', timezone: { iana: 'Asia/Hong_Kong' } }), '2026-11-21');
  assert.equal(dateLocale({ datetime: '2026-03-30T23:30:00+00:00', timezone: { iana: 'Asia/Hong_Kong' } }), '2026-03-31', 'soirée UTC = lendemain à Hong Kong');
  assert.equal(dateLocale({ datetime: '2026-03-31T02:30:00+00:00', timezone: { iana: 'America/New_York' } }), '2026-03-30');
  assert.equal(dateLocale({ datetime: 'n/a' }), null);
  assert.equal(dateLocale(undefined), null);
});

test('cartesDeLots : titre affiché, « Sold for … inc. premium », URL publique du lot', () => {
  const cartes = cartesDeLots(fixture('recherche-vega-sicilia-p1.html'));
  assert.equal(cartes.size, 45);
  const carte = cartes.get('32663-2329');
  assert.equal(carte.titre, 'Vega Sicilia Unico, 1994 (2x Magnum)');
  assert.equal(carte.prix, 'Sold for HK$25,000 inc. premium');
  assert.equal(carte.url, 'https://www.bonhams.com/auction/32663/lot/2329/vega-sicilia-unico-1994-2x-magnum/');
  const invendu = [...cartes.values()].find((c) => c.titre === 'Vega Sicilia Alión, 2002 (12x 750ml)' && !/Sold for/.test(c.prix));
  assert.ok(invendu, 'une carte sans « Sold for » (estimation seule) existe pour le lot invendu');
});

test('vacationsDePage : titre, lieu, pays, charité, fin', () => {
  const vacations = vacationsDePage(fixture('vacations-p1.html'));
  assert.equal(vacations.length, 24);
  const v = vacations.find((x) => x.id === '32663');
  assert.equal(v.titre, 'The Extravagant Collection of a Hedonist: Fine Wine Edition');
  assert.equal(v.lieu, 'Bonhams, Hong Kong');
  assert.equal(v.pays, 'HK');
  assert.equal(v.charite, false);
  assert.equal(v.fin, '2026-11-21');
  assert.equal(vacations.find((x) => x.id === '33210').lieu, 'Bonhams Cornette de Saint Cyr, Paris');
  assert.equal(vacationsDePage(fixture('vacations-p2.html')).length, 6);
  assert.equal(vacationsDePage('<html></html>'), null);
});

test('requetesDuReferentiel : producteurs puis cuvées, Espagne d’abord, sans doublon', () => {
  const requetes = requetesDuReferentiel(referentiel);
  assert.deepEqual(requetes.slice(0, 6), ['Vega Sicilia', 'Bodegas y Viñedos Alión', 'Alión', 'Dominio de Pingus', 'Pingus', 'Flor de Pingus']);
  assert.ok(requetes.indexOf('Château Margaux') > requetes.indexOf('Flor de Pingus'));
  assert.ok(!requetes.includes('Pavillon Rouge du Château Margaux'), 'la cuvée contient déjà le nom du producteur interrogé');
  assert.ok(requetes.includes('Carruades de Lafite'));
  assert.equal(new Set(requetes).size, requetes.length);
});

test('collecter : lignes frais inclus par bouteille, devise de la vacation, hors-référentiel espagnol', async () => {
  const http = httpSimule();
  const resultat = await collecter(ctxDe(http));
  const { lignes, horsReferentiel, notes } = resultat;
  assert.equal(resultat.pagesLues, http.demandees.length, 'toutes les pages demandées ont été lues (200)');
  assert.ok(http.demandees.some((u) => u.includes('query=Vega+Sicilia') && u.includes('page=2')), 'la page 2 de « Vega Sicilia » est lue (45 lots, plus ancien > depuis)');
  assert.ok(!http.demandees.some((u) => u.includes('query=Vega+Sicilia') && u.includes('page=3')), 'la page 2 compte moins de 45 lots : arrêt');
  assert.equal(http.demandees.filter((u) => u.includes('/auctions/results/')).length, 2, 'liste des vacations : 24 puis 6 (< 24, arrêt)');

  const unico94 = lignes.find((l) => l.lot_number === '2329');
  assert.deepEqual(unico94, {
    wine_name: 'Vega Sicilia Único',
    producer: 'Vega Sicilia',
    vintage: '1994',
    kind: 'enchere_frais_inclus',
    price: 12500,
    currency: 'HKD',
    format: 'magnum',
    lot_quantity: 2,
    includes_buyer_premium: true,
    buyer_premium_pct: 25,
    observed_at: '2026-11-21',
    country: 'HK',
    venue: 'Bonhams, Hong Kong',
    sale_name: 'The Extravagant Collection of a Hedonist: Fine Wine Edition',
    lot_number: '2329',
    url: 'https://www.bonhams.com/auction/32663/lot/2329/vega-sicilia-unico-1994-2x-magnum/',
    license: source.license,
    source_title: 'Vega Sicilia Unico, 1994 (2x Magnum) | Bonhams',
    source_published_at: '2026-11-21',
    evidence: 'Vega Sicilia Unico, 1994 (2x Magnum) Sold for HK$25,000 inc. premium',
    notes: unico94.notes,
    external_ref: 'bonhams-hong-kong:2026-11-21:lot-32663-2329:vega-sicilia-unico:1994:magnum',
  });
  assert.match(unico94.notes, /adjugé HK\$25,000 frais inclus/);
  assert.match(unico94.notes, /marteau publié HK\$20,000, frais acheteur 25 % déduits des deux montants publiés/);
  assert.match(unico94.notes, /Vente en salle/);

  const unico98 = lignes.find((l) => l.lot_number === '180' && l.currency === 'EUR');
  assert.equal(unico98.price, 496, '€1,488 ÷ 3');
  assert.equal(unico98.buyer_premium_pct, 24);
  assert.equal(unico98.country, 'FR');
  assert.equal(unico98.venue, 'Bonhams Cornette de Saint Cyr, Paris');
  assert.equal(unico98.evidence, 'Vega Sicilia, Ribera del Duero, Unico, 1998 (3 x 750ml) Sold for €1,488 inc. premium');

  const gb = lignes.find((l) => l.lot_number === '402');
  assert.equal(gb.currency, 'GBP');
  assert.equal(gb.price, 289.33, '£868 ÷ 3');
  assert.match(gb.notes, /Wine lying in bond/);
  assert.equal(gb.sale_name, 'Vente Bonhams n° 32432', 'vacation inconnue de la liste (plus ancienne que les pages lues) : désignée par son numéro');
  assert.equal(gb.venue, 'Bonhams, United Kingdom');
  assert.equal(gb.country, 'GB');
  assert.match(gb.notes, /Vacation absente de la liste/);

  const anonyme = lignes.find((l) => l.lot_number === '333');
  assert.equal(anonyme.sale_name, 'The Cellar of [nom du vendeur retiré]: The Legacy of a Pioneering Wine Writer');
  assert.match(anonyme.notes, /anonymisé/);

  const reservaEspecial = lignes.filter((l) => l.wine_name === 'Vega Sicilia Único Reserva Especial');
  assert.deepEqual(reservaEspecial.map((l) => l.vintage), ['NV', 'NV'], 'cuvée sans millésime : NV');
  assert.match(reservaEspecial.find((l) => l.lot_number === '365').notes, /l'année 2016 du libellé est celle de la mise en vente/);

  const valbuena = lignes.filter((l) => l.wine_name === 'Vega Sicilia Valbuena 5º');
  assert.deepEqual(valbuena.map((l) => [l.format, l.price, l.lot_quantity]).sort(), [['double-magnum', 3750, 1], ['magnum', 1770.83, 6]], 'les lots mixtes et invendus de Valbuena sont écartés');

  assert.equal(lignes.filter((l) => l.wine_name === 'Alión').length, 1, '« Vega Sicilia, Alion, 2004 » (segment exact) ; « Vega Sicilia Alión » n’est pas un alias');
  assert.equal(lignes.find((l) => l.wine_name === 'Alión').price, 89.56, '£1,612 ÷ 18');

  const pingus = lignes.filter((l) => l.wine_name === 'Pingus');
  assert.ok(pingus.some((l) => l.lot_number === '2328' && l.price === 15625 && l.format === 'magnum'), 'Dominio de Pingus Pingus = producteur + nom');
  assert.ok(pingus.some((l) => l.lot_number === '130' && l.price === 791.67 && l.currency === 'USD' && l.country === 'US'));
  assert.equal(lignes.find((l) => l.lot_number === '1306').wine_name, 'Flor de Pingus');
  assert.equal(lignes.find((l) => l.lot_number === '1306').price, 62);

  for (const l of [...lignes, ...horsReferentiel]) {
    assert.ok(l.evidence.split(/\s+/).length <= 15, `evidence ≤ 15 mots : ${l.evidence}`);
    assert.match(l.evidence, /Sold for .* inc\. premium$/);
    assert.equal(l.license, source.license);
    assert.equal(l.kind, 'enchere_frais_inclus');
    assert.ok(l.observed_at >= '2023-11-23' && l.observed_at <= '2026-11-23');
    assert.ok(l.price > 0 && Number.isInteger(l.lot_quantity));
    assert.match(l.url, /^https:\/\/www\.bonhams\.com\/auction\/\d+\/lot\//);
    assert.ok(/^bonhams-[a-z-]+:\d{4}-\d{2}-\d{2}:lot-\d+-[0-9a-z]+:[a-z0-9-]+:(?:\d{4}|nv):/.test(l.external_ref), l.external_ref);
  }
  assert.equal(new Set([...lignes, ...horsReferentiel].map((l) => l.external_ref)).size, lignes.length + horsReferentiel.length, 'external_ref uniques');

  const pintia = horsReferentiel.find((l) => l.lot_number === '8177');
  assert.equal(pintia.wine_name, 'Vega Sicilia Pintia');
  assert.equal(pintia.producer, '');
  assert.equal(pintia.producer_publie, 'Vega Sicilia');
  assert.equal(pintia.vintage, '2010');
  assert.equal(pintia.price, 600);
  const unicoSansVirgule = horsReferentiel.find((l) => l.lot_number === '212');
  assert.equal(unicoSansVirgule.appellation_publiee, 'Ribera del Duero');
  assert.ok(horsReferentiel.every((l) => l.producer_publie || l.appellation_publiee));
  assert.ok(!horsReferentiel.some((l) => /Mácan, 2012/.test(l.wine_name)), 'lots mixtes jamais relevés, même hors référentiel');

  assert.ok(notes.some((n) => /lot mixte \(plusieurs vins ou millésimes\) 9/.test(n)), notes.join('\n'));
  assert.ok(notes.some((n) => /non vendu ou résultat non publié 5/.test(n)));
  assert.ok(!notes.some((n) => /Plafond/.test(n)));
});

test('collecter : filtrage par date et arrêt de la pagination sous « depuis »', async () => {
  const http = httpSimule();
  const { lignes, horsReferentiel } = await collecter(ctxDe(http, { depuis: '2026-06-01', jusqu: '2026-10-31' }));
  assert.ok(lignes.length > 0);
  assert.ok([...lignes, ...horsReferentiel].every((l) => l.observed_at >= '2026-06-01' && l.observed_at <= '2026-10-31'));
  assert.ok(!lignes.some((l) => l.lot_number === '2329'), 'lot du 2026-11-21 : après jusqu');
  assert.ok(!http.demandees.some((u) => u.includes('query=Vega+Sicilia') && u.includes('page=2')), 'page 1 déjà sous depuis : pas de page 2');
  assert.equal(http.demandees.filter((u) => u.includes('/auctions/results/')).length, 1, 'une seule page de vacations suffit');
});

test('collecter : plafond de requêtes respecté, collecte signalée incomplète', async () => {
  const http = httpSimule();
  const resultat = await collecter(ctxDe(http, { maxRequetes: 3 }));
  assert.equal(http.demandees.length, 3);
  assert.equal(resultat.pagesLues, 3);
  assert.ok(resultat.notes.some((n) => /Plafond de 3 requêtes atteint/.test(n)), resultat.notes.join('\n'));
  assert.ok(resultat.lignes.length > 0, 'la première page de recherche a été exploitée');
});

test('collecter : refuse une page sans données plutôt que de deviner', async () => {
  const http = { async get(url) { return { status: 200, texte: '<html><body>maintenance</body></html>', url, enTetes: {} }; } };
  await assert.rejects(collecter(ctxDe(http)), ErreurCollecte);
  await assert.rejects(collecter({ depuis: 'hier', jusqu: '2026-11-23', referentiel, http }), ErreurCollecte);
  await assert.rejects(collecter(ctxDe(http, { referentiel: [] })), ErreurCollecte);
});
