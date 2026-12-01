import assert from 'node:assert/strict';
import test from 'node:test';
import { ErreurCollecte, externalRef, fenetre, formatDepuisLibelle, indexerReferentiel, motsExpliques, motsNonExpliques, normaliserNom, prixParBouteille, slugVin } from './commun.mjs';

const referentiel = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Vega Sicilia', name: 'Valbuena 5º', country: 'ES', wineType: 'vin_rouge', aliases: ['Valbuena 5', 'Valbuena'] },
  { producer: 'Château Latour', name: 'Château Latour', country: 'FR', wineType: 'vin_rouge', aliases: ['Latour'] },
  { producer: 'Château Latour', name: 'Les Forts de Latour', country: 'FR', wineType: 'vin_rouge', aliases: [] },
  // Deux vins différents portant le même alias : ambigu, jamais renvoyé.
  { producer: 'A', name: 'Cuvée A', country: 'FR', wineType: 'vin_rouge', aliases: ['Réserve'] },
  { producer: 'B', name: 'Cuvée B', country: 'FR', wineType: 'vin_rouge', aliases: ['Reserve'] },
];

test('normaliserNom : minuscules, sans accents ni ponctuation, espaces réduits', () => {
  assert.equal(normaliserNom('  Vega-Sicilia  ÚNICO, 2010 '), 'vega sicilia unico 2010');
  assert.equal(normaliserNom("Château d'Yquem"), 'chateau d yquem');
  assert.equal(normaliserNom(null), '');
});

test('indexerReferentiel : nom ou alias exact après normalisation, jamais approché', () => {
  const index = indexerReferentiel(referentiel);
  const unico = { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge' };
  assert.deepEqual(index.chercher('VEGA SICILIA UNICO'), unico);
  assert.deepEqual(index.chercher('Único'), unico);
  assert.deepEqual(index.chercher('Vega Sicilia Valbuena 5º'), { producer: 'Vega Sicilia', name: 'Valbuena 5º', country: 'ES', wineType: 'vin_rouge' });
  assert.deepEqual(index.chercher('Latour'), { producer: 'Château Latour', name: 'Château Latour', country: 'FR', wineType: 'vin_rouge' });
  assert.equal(index.chercher('Vega Sicilia Unico 2010'), null, 'un millésime accolé ne correspond pas');
  assert.equal(index.chercher('Unic'), null, 'pas de préfixe');
  assert.equal(index.chercher('Reserve'), null, 'alias ambigu');
  assert.deepEqual(index.ambigus, ['reserve']);
});

test('motsExpliques / motsNonExpliques : mention, couleur et abréviations du vin ; qualificatif jamais générique', () => {
  const ardanza = { producer: 'La Rioja Alta', name: 'Viña Ardanza', appellation: 'Rioja', agingMention: 'reserva', wineType: 'vin_rouge' };
  assert.deepEqual(motsNonExpliques(['reserva', 'rva', 'tinto', 'rioja', 'doca', '2016'], motsExpliques(ardanza)), [], 'sa mention, son abréviation, sa couleur, son appellation, un sigle, le millésime');
  assert.deepEqual(motsNonExpliques(['gran', 'reserva', 'blanco'], motsExpliques({ ...ardanza, agingMention: null })), ['gran', 'reserva', 'blanco']);
  const figeac = { producer: 'Château Figeac', name: 'Château Figeac', appellation: 'Saint-Émilion Grand Cru', wineType: 'vin_rouge' };
  assert.deepEqual(motsNonExpliques(['st', 'emilion', 'ac'], motsExpliques(figeac)), [], '« St. » pour « Saint »');
  assert.deepEqual(motsNonExpliques(['st', 'julien'], motsExpliques(figeac)), ['julien']);
  // « tinto » est un mot générique du backend (WINE_DESCRIPTOR_WORDS) mais la couleur d'un autre vin pour un blanc.
  const blanc = { producer: 'R. López de Heredia', name: 'Viña Tondonia Blanco Reserva', agingMention: 'reserva', wineType: 'vin_blanc' };
  assert.deepEqual(motsNonExpliques(['blanco', 'tinto', 'red'], motsExpliques(blanc)), ['tinto', 'red']);
});

test('formatDepuisLibelle : contenances usuelles vers les formats du pipeline, sinon volume_ml', () => {
  for (const [libelle, format, ml] of [
    ['75 cl', 'bouteille', 750],
    ['750ml', 'bouteille', 750],
    ['0,75 L', 'bouteille', 750],
    ['Botella', 'bouteille', 750],
    ['bottle', 'bouteille', 750],
    ['150 cl', 'magnum', 1500],
    ['Magnum (1,5 L)', 'magnum', 1500],
    ['mágnum', 'magnum', 1500],
    ['Media botella', 'demi-bouteille', 375],
    ['37.5cl', 'demi-bouteille', 375],
    ['Double Magnum', 'double-magnum', 3000],
    ['3 L', 'double-magnum', 3000],
    ['6 x 75cl', 'bouteille', 750],
    ['12 bouteilles 75 cl', 'bouteille', 750],
    ['Mathusalem', 'mathusalem', 6000],
    ['Impériale', 'imperiale', 6000],
  ]) {
    assert.deepEqual(formatDepuisLibelle(libelle), { format, volume_ml: ml }, libelle);
  }
  assert.deepEqual(formatDepuisLibelle('50 cl'), { format: null, volume_ml: 500 });
  assert.deepEqual(formatDepuisLibelle('5 L'), { format: null, volume_ml: 5000 });
  assert.equal(formatDepuisLibelle('caisse bois'), null);
  assert.equal(formatDepuisLibelle(''), null);
});

test('prixParBouteille : prix du lot ramené à la bouteille, au centime', () => {
  assert.equal(prixParBouteille(7500, 6), 1250);
  assert.equal(prixParBouteille('1 250,50 €', 3), 416.83);
  assert.equal(prixParBouteille('US$5,000', 1), 5000);
  assert.throws(() => prixParBouteille(0, 1), ErreurCollecte);
  assert.throws(() => prixParBouteille('vendu', 1), ErreurCollecte);
  assert.throws(() => prixParBouteille(100, 0), ErreurCollecte);
  assert.throws(() => prixParBouteille(100, 1.5), ErreurCollecte);
});

test('fenetre : 36 mois avant la fin du mois, bornée à aujourd’hui', () => {
  assert.deepEqual(fenetre('2026-11', '2026-12-05'), { depuis: '2023-11-30', jusqu: '2026-11-30' });
  assert.deepEqual(fenetre('2026-11', '2026-11-23'), { depuis: '2023-11-30', jusqu: '2026-11-23' });
  assert.deepEqual(fenetre('2026-02', new Date('2026-03-01T00:00:00Z')), { depuis: '2023-02-28', jusqu: '2026-02-28' });
  assert.throws(() => fenetre('2026-13'), /mois invalide/);
  assert.throws(() => fenetre('nov. 2026'), ErreurCollecte);
});

test('externalRef et slugVin : maison:date:lot:slug-vin:millesime:format', () => {
  assert.equal(slugVin('Vega Sicilia Único'), 'vega-sicilia-unico');
  const ligne = { venue: 'Bonhams, London', observed_at: '2026-03-28', lot_number: '12A', wine_name: 'Vega Sicilia Único', vintage: '2010', format: 'magnum' };
  assert.equal(externalRef(ligne), 'bonhams-london:2026-03-28:lot-12a:vega-sicilia-unico:2010:magnum');
  assert.equal(externalRef({ ...ligne, lot_number: undefined, sale_name: 'Fine Wine', format: undefined }), 'bonhams-london:2026-03-28:fine-wine:vega-sicilia-unico:2010:bouteille');
});
