import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { REFERENTIEL_WINES } from '../../../backend/src/market-data/referentiel.data.ts';
import { ErreurCollecte } from './commun.mjs';
import { collecter, creerRapprochement, creerRapprochementDetaille, extraireLots, formatDuLot, quantiteDuLot, rapprocherLot, source, URL_API_VENTES, URL_VENTE, verifierFraisPublies } from './munich-wine-company.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const fixture = (nom) => readFileSync(join(ici, '__fixtures__/munich-wine-company', nom), 'utf8');

/** Référentiel réduit (noms, alias et producteurs exacts du référentiel du projet). */
const REFERENTIEL = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', appellation: 'Ribera del Duero', agingMention: null, country: 'ES', wineType: 'vin_rouge', aliases: ['Vega Sicilia Unico', 'Unico'] },
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único Reserva Especial', country: 'ES', wineType: 'vin_rouge', aliases: ['Unico Reserva Especial'], nvAllowed: true },
  { producer: 'La Rioja Alta', name: 'La Rioja Alta Gran Reserva 904', country: 'ES', wineType: 'vin_rouge', aliases: ['Gran Reserva 904', 'La Rioja Alta 904'] },
  { producer: 'CVNE', name: 'CVNE Imperial Gran Reserva', country: 'ES', wineType: 'vin_rouge', aliases: ['Imperial Gran Reserva'] },
  { producer: 'Château Lafite Rothschild', name: 'Château Lafite Rothschild', appellation: 'Pauillac', classification: 'Premier Grand Cru Classé en 1855', country: 'FR', wineType: 'vin_rouge', aliases: ['Lafite Rothschild', 'Château Lafite'] },
  { producer: 'Château Lafite Rothschild', name: 'Carruades de Lafite', country: 'FR', wineType: 'vin_rouge', aliases: ['Carruades de Lafite Rothschild'] },
  { producer: 'Château Latour', name: 'Château Latour', appellation: 'Pauillac', classification: 'Premier Grand Cru Classé en 1855', country: 'FR', wineType: 'vin_rouge', aliases: ['Latour'] },
  { producer: 'Château Cheval Blanc', name: 'Château Cheval Blanc', appellation: 'Saint-Émilion Grand Cru', country: 'FR', wineType: 'vin_rouge', aliases: ['Cheval Blanc'] },
  { producer: 'Château La Conseillante', name: 'Château La Conseillante', appellation: 'Pomerol', country: 'FR', wineType: 'vin_rouge', aliases: ['La Conseillante'] },
  { producer: 'Domaine Louis Latour', name: 'Louis Latour Corton-Charlemagne', country: 'FR', wineType: 'vin_blanc', aliases: ['Latour Corton-Charlemagne'] },
  { producer: 'Tenuta San Guido', name: 'Sassicaia', country: 'IT', wineType: 'vin_rouge', aliases: ['Tenuta San Guido Sassicaia'] },
  { producer: 'Louis Roederer', name: 'Louis Roederer Cristal', country: 'FR', wineType: 'champagne', aliases: ['Cristal'] },
  { producer: 'Laurent-Perrier', name: 'Laurent-Perrier Grand Siècle', country: 'FR', wineType: 'champagne', aliases: ['Grand Siècle'] },
];

/** Client `http` simulé : aucune requête réseau, plafond appliqué comme le runner. */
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
const routes = (url) => (url === URL_API_VENTES ? fixture('api-auctions.json') : url === URL_VENTE ? fixture('onlineauction.html') : undefined);
const ctx = (http, extra = {}) => ({ depuis: '2023-11-23', jusqu: '2026-11-23', referentiel: REFERENTIEL, http, log: () => {}, ...extra });

test('source : fiche autorisée, hôtes, licence', () => {
  assert.equal(source.id, 'munich-wine-company');
  assert.deepEqual(source.hotes, ['munichwinecompany.com', 'cms.munichwinecompany.eu']);
  assert.equal(source.nature, 'enchères');
  assert.match(source.license, /Munich Wine Company/);
});

test('collecte : lots vendus de la vente close, prix marteau par bouteille, frais publiés, espagnols d’abord', async () => {
  const http = fauxHttp(routes);
  const r = await collecter(ctx(http));
  assert.deepEqual(http.appels, [URL_API_VENTES, URL_VENTE], 'API des dates puis page de la vente, rien d’autre');
  assert.equal(r.pagesLues, 2);
  const parLot = Object.fromEntries(r.lignes.map((l) => [l.lot_number, l]));
  const horsRef = Object.fromEntries(r.horsReferentiel.map((l) => [l.lot_number, l]));
  // « Vega Sicilia » + « Unico Gran Reserva » : la mention « Gran Reserva » n'est pas celle de Vega Sicilia Único
  // au référentiel (aucune, #196) → jamais rattaché à Único, hors référentiel avec le vin le plus proche.
  for (const numero of ['1090', '1092', '1094']) {
    assert.equal(parLot[numero], undefined, numero);
    assert.equal(horsRef[numero].wine_name, 'Vega Sicilia Unico Gran Reserva');
    assert.match(horsRef[numero].rapprochement_refuse, /« Vega Sicilia Único » \(mots en plus : « gran reserva »\)/);
  }
  assert.equal(horsRef['1090'].price, 420);
  assert.equal(horsRef['1090'].lot_quantity, 1);
  assert.equal(horsRef['1094'].price, 450, '1 350 € ÷ 3 bouteilles');
  assert.equal(horsRef['1094'].lot_quantity, 3);
  assert.equal(parLot['1103'].wine_name, 'La Rioja Alta Gran Reserva 904');
  assert.equal(parLot['1103'].vintage, '2007');
  assert.equal(r.lignes[0].country, 'DE');
  assert.equal(r.lignes[0].lot_number, '1103', 'vins espagnols en tête');
  assert.equal(parLot['7'].wine_name, 'Carruades de Lafite', '« Zweitwein von Ch. Lafite » : second vin de son producteur');
  for (const l of r.lignes) {
    assert.equal(l.kind, 'enchere_marteau');
    assert.equal(l.currency, 'EUR');
    assert.equal(l.buyer_premium_pct, 15);
    assert.equal(l.buyer_premium_vat_pct, 19);
    assert.equal(l.observed_at, '2026-11-16', 'clôture de la vente (API : date_end 2026-11-16T21:00Z)');
    assert.equal(l.source_published_at, '2026-11-16');
    assert.equal(l.url, URL_VENTE);
    assert.equal(l.license, source.license);
    assert.equal(l.venue, 'Munich Wine Company, Taufkirchen (Munich)');
    assert.match(l.sale_name, /222nd Online Fine Wine Auction/);
    assert.ok(l.evidence.split(' ').length <= 15, l.evidence);
    assert.match(l.evidence, /^Lot \d+ /);
    assert.match(l.notes, /Buyers Premium 15% from the hammer price/);
    assert.match(l.notes, /19% VAT/);
    assert.match(l.external_ref, /^munich-wine-company-taufkirchen-munich:2026-11-16:lot-\d+:[a-z0-9-]+:(\d{4}|nv):[a-z-]+$/);
    assert.ok(REFERENTIEL.some((v) => v.name === l.wine_name && v.producer === l.producer), 'wine_name et producer copiés du référentiel');
  }
  assert.equal(new Set(r.lignes.map((l) => l.external_ref)).size, r.lignes.length, 'external_ref uniques');
  // formats : contenance publiée → format du pipeline
  assert.equal(parLot['15'].format, 'double-magnum');
  assert.equal(parLot['15'].price, 1390);
  assert.equal(parLot['64'].format, 'magnum');
  assert.equal(parLot['64'].price, 113.33, '340 € ÷ 3 magnums');
  assert.equal(parLot['436'].vintage, 'NV', 'champagne sans millésime');
  assert.equal(parLot['526'].wine_name, 'Sassicaia', '« San Guido Sassicaia » : producteur puis nom exact');
  // écartés
  assert.equal(parLot['1089'], undefined, 'invendu (bid null)');
  assert.equal(parLot['1100'], undefined, 'Berberana 36 € : sous le seuil');
  assert.equal(parLot['371'], undefined, '0,7 l : hors formats du pipeline');
  assert.equal(parLot['1438'], undefined, 'deux contenances dans le lot');
  assert.equal(parLot['1181'], undefined, 'millésimes multiples');
  assert.ok(!r.lignes.some((l) => l.wine_name === 'Château Latour'), '« Pauillac de Latour » n’est pas Château Latour');
  // hors référentiel : espagnols, avec producteur et appellation publiés (et Único « Gran Reserva » ci-dessus)
  assert.deepEqual(r.horsReferentiel.map((l) => l.lot_number).sort(), ['1090', '1092', '1094', '1101']);
  const cvne = horsRef['1101'];
  assert.equal(cvne.rapprochement_refuse, undefined, 'aucun vin du référentiel n’ouvre « CVNE Vina Real Gran Reserva »');
  assert.equal(cvne.producer_publie, 'CVNE');
  assert.equal(cvne.appellation_publiee, 'Rioja');
  assert.equal(cvne.price, 80, '240 € ÷ 3');
  assert.equal(cvne.producer, '');
  assert.ok(r.notes.some((n) => n.startsWith('compteurs :')));
  assert.match(r.notes.at(-1), /"invendu":2/);
});

test('lot rapproché sur son seul producteur : le champ « vin » doit désigner ce vin, sinon hors référentiel avec le vin refusé (même hors d’Espagne)', async () => {
  // Lot 15 publié « Ch. Cheval Blanc » + « Le Petit Cheval, St. Emilion » : le producteur seul est l'alias exact
  // « Cheval Blanc », mais « Petit » (second vin) n'est pas expliqué par Château Cheval Blanc.
  const page = fixture('onlineauction.html').replace('St. Emilion 1er Grand Cru Classe A', 'Le Petit Cheval, St. Emilion');
  const http = fauxHttp((url) => (url === URL_VENTE ? page : routes(url)));
  const r = await collecter(ctx(http));
  assert.ok(!r.lignes.some((l) => l.lot_number === '15'), 'jamais rattaché à Château Cheval Blanc');
  const lot15 = r.horsReferentiel.find((l) => l.lot_number === '15');
  assert.equal(lot15.wine_name, 'Ch. Cheval Blanc Le Petit Cheval, St. Emilion');
  assert.equal(lot15.producer, '');
  assert.match(lot15.rapprochement_refuse, /« Château Cheval Blanc » \(mots en plus : « petit »\)/);
  assert.match(r.notes.at(-1), /"hors référentiel \(libellé plus précis qu’un vin du référentiel\)":1/);
  // Le champ « vin » publié d'origine (appellation, classement, « St. » pour « Saint ») garde le rattachement.
  assert.equal((await collecter(ctx(fauxHttp(routes)))).lignes.find((l) => l.lot_number === '15').wine_name, 'Château Cheval Blanc');
});

/**
 * Produits mal rattachés de la veille 2026-12 (PR #291, noms Vinmonopolet), publiés comme chez Munich Wine
 * Company en deux champs, producteur et vin : le producteur seul est un nom exact du référentiel du projet,
 * le champ « vin » désigne un autre vin. Avant, `rapprocher(producteur)` les rattachait au grand vin.
 */
test('producteur seul + champ « vin » d’un autre vin (référentiel du projet) : jamais rattaché', () => {
  const rapprocher = creerRapprochementDetaille(REFERENTIEL_WINES);
  const essayer = (producer, wine) => {
    const { vin, proche } = rapprocherLot(rapprocher, { producer, wine });
    return { vin: vin?.name ?? null, proche: proche && `${proche.name} + ${proche.mots}` };
  };
  assert.deepEqual(essayer('Ch. Haut-Brion', 'Blanc'), { vin: null, proche: 'Château Haut-Brion + blanc' });
  assert.deepEqual(essayer('Ch. Haut-Brion', 'Le Clarence'), { vin: null, proche: 'Château Haut-Brion + clarence' });
  assert.deepEqual(essayer('Ch. La Mission Haut-Brion', 'Pessac-Léognan Blanc'), { vin: null, proche: 'Château La Mission Haut-Brion + blanc' });
  assert.deepEqual(essayer('Ch. Mouton Rothschild', "Aile d'Argent"), { vin: null, proche: 'Château Mouton Rothschild + aile argent' });
  assert.deepEqual(essayer('Clos Mogador', 'Manyetes'), { vin: null, proche: 'Clos Mogador + manyetes' });
  assert.deepEqual(essayer('Pago de Carraovejas', 'El Anejón'), { vin: null, proche: 'Pago de Carraovejas + anejon' });
  assert.deepEqual(essayer('Pingus', 'PSI'), { vin: null, proche: 'Pingus + psi' });
  // Appellation, classement, sigles et abréviations du catalogue : même vin.
  assert.equal(essayer('Ch. Haut-Brion', 'Pessac-Léognan 1er Grand Cru Classé').vin, 'Château Haut-Brion');
  assert.equal(essayer("Ch. d'Yquem", 'Sauternes 1er Cru Supérieur').vin, "Château d'Yquem");
  assert.equal(essayer('Ch. Cheval Blanc', 'St. Emilion 1er Grand Cru Classe A').vin, 'Château Cheval Blanc');
  assert.equal(essayer('Ch. La Conseillante', 'Pomerol AC').vin, 'Château La Conseillante');
  assert.equal(essayer('Vega Sicilia', 'Unico Ribera del Duero DO').vin, 'Vega Sicilia Único');
  assert.equal(essayer('Clos de l Obac', 'Miserere').vin, 'Miserere', 'le champ « vin » seul, nom exact');
});

test('fenêtre : vente close avant `depuis` ou encore ouverte → rien, une seule requête', async () => {
  let http = fauxHttp(routes);
  let r = await collecter(ctx(http, { depuis: '2026-11-20' }));
  assert.deepEqual([r.lignes, r.horsReferentiel], [[], []]);
  assert.equal(http.requetes, 1);
  assert.ok(r.notes.some((n) => /avant 2026-11-20/.test(n)));
  http = fauxHttp(routes);
  r = await collecter(ctx(http, { jusqu: '2026-11-10' }));
  assert.equal(r.lignes.length, 0);
  assert.equal(http.requetes, 1);
  assert.ok(r.notes.some((n) => /encore ouverte/.test(n)));
});

test('plafond de requêtes respecté : le collecteur s’arrête avant, le dit, et ne lève pas', async () => {
  let http = fauxHttp(routes, { maxRequetes: 1 });
  let r = await collecter(ctx(http, { maxRequetes: 1 }));
  assert.equal(http.requetes, 1);
  assert.equal(r.lignes.length, 0);
  assert.ok(r.notes.some((n) => /plafond de 1 requêtes/.test(n)));
  http = fauxHttp(routes, { maxRequetes: 0 });
  r = await collecter(ctx(http, { maxRequetes: 0 }));
  assert.equal(http.requetes, 0);
  assert.equal(r.pagesLues, 0);
});

test('frais publiés différents → refus (ErreurCollecte), pas de ligne devinée', async () => {
  const http = fauxHttp((url) => (url === URL_VENTE ? fixture('onlineauction.html').replace('15% from the hammer price', '20% from the hammer price') : routes(url)));
  await assert.rejects(() => collecter(ctx(http)), ErreurCollecte);
  assert.throws(() => verifierFraisPublies('<p>Buyers Premium 15% from the hammer price</p>'), /TVA 19/);
  assert.doesNotThrow(() => verifierFraisPublies(fixture('onlineauction.html')));
});

test('extraction : tableau des lots embarqué, quantités, formats', () => {
  const lots = extraireLots(fixture('onlineauction.html'));
  assert.equal(lots.length, 20);
  assert.equal(lots.find((l) => l.catalogue_nr === 1094).bid, '1350.00');
  assert.ok(lots.every((l) => l.bidder === undefined), 'fixture anonymisée : pas d’identifiant d’enchérisseur');
  assert.throws(() => extraireLots('<html></html>'), ErreurCollecte);
  assert.equal(quantiteDuLot('3 Flaschen OHK'), 3);
  assert.equal(quantiteDuLot('11 Halbflaschen in 12er OHK'), 11);
  assert.equal(quantiteDuLot('1 Doppelmagnum'), 1);
  assert.equal(quantiteDuLot('2 Flaschen, 1 Halbflasche'), null, 'formats mêlés');
  assert.equal(quantiteDuLot('1 Glaskunstwerk OHK'), null);
  assert.equal(formatDuLot('0,75l', '1 Flasche'), 'bouteille');
  assert.equal(formatDuLot('0,375l', '6 Halbflaschen'), 'demi-bouteille');
  assert.equal(formatDuLot('1,5l', '1 Magnum'), 'magnum');
  assert.equal(formatDuLot('3l', '1 Doppelmagnum'), 'double-magnum');
  assert.equal(formatDuLot('6l', '1 Imperiale'), 'imperiale');
  assert.equal(formatDuLot('0,7l', '1 Flasche'), null);
  assert.equal(formatDuLot('0,75l, 1,0l', '2 Flaschen'), null);
  assert.equal(formatDuLot('0.75', '1 Flasche'), null, 'sans unité : rien n’est supposé');
});

test('rapprochement : exact ou clé exacte en tête/queue du libellé, jamais approché', () => {
  const rapprocher = creerRapprochement(REFERENTIEL);
  assert.equal(rapprocher('Vega Sicilia Unico Gran Reserva'), null, 'mention « Gran Reserva » absente du vin au référentiel (#196) : jamais avalée');
  assert.equal(rapprocher('Vega Sicilia Unico 2010 Ribera del Duero').name, 'Vega Sicilia Único', 'millésime et mots génériques : même vin');
  assert.equal(rapprocher('Vega Sicilia Unico Reserva Especial').name, 'Vega Sicilia Único Reserva Especial', 'la clé la plus longue gagne');
  assert.equal(rapprocher('La Rioja Alta Gran Reserva 904').name, 'La Rioja Alta Gran Reserva 904');
  assert.equal(rapprocher('Ch. Lafite Rothschild Pauillac 1er Cru Classe').name, 'Château Lafite Rothschild', 'appellation et classement du vin');
  assert.equal(rapprocher('Ch. Lafite Rothschild Pomerol'), null, 'appellation d’un autre vin');
  assert.equal(rapprocher('Carruades de Lafite Zweitwein von Ch. Lafite').name, 'Carruades de Lafite');
  assert.equal(rapprocher('Ch. Latour Pauillac 1er Cru Classe').name, 'Château Latour', '« Ch. » = « Château » : producteur complet présent');
  assert.equal(rapprocher('Pauillac de Latour Drittwein von Ch. Latour'), null, 'troisième vin : pas Château Latour');
  assert.equal(rapprocher('Latour, Louis Corton Charlemagne'), null, 'Louis Latour n’est pas Château Latour, et « Corton Charlemagne » seul n’est pas le nom exact');
  assert.equal(rapprocher('Latour, Louis Latour Corton-Charlemagne').name, 'Louis Latour Corton-Charlemagne');
  assert.equal(rapprocher('Domaine Latour'), null, 'mot de titre + clé d’un mot : pas Château Latour');
  assert.equal(rapprocher('San Guido Sassicaia').name, 'Sassicaia', 'mots sautés = mots du producteur');
  assert.equal(rapprocher('Roederer Cristal').name, 'Louis Roederer Cristal', 'mot sauté = mot du producteur');
  assert.equal(rapprocher('Cristal').name, 'Louis Roederer Cristal', 'alias exact du référentiel, comme « Unico »');
  assert.equal(rapprocher('Cristal Brut Champagne'), null, 'clé d’un mot en tête d’un libellé plus long : jamais sans son producteur complet');
  assert.equal(rapprocher('Louis Roederer Cristal Brut').name, 'Louis Roederer Cristal');
  assert.equal(rapprocher('Louis Roederer Cristal Rosé'), null, 'couleur d’un autre vin : qualificatif jamais avalé');
  assert.equal(rapprocher('Sassicaia Zweitwein', 'Tenuta San Guido Sassicaia Zweitwein'), null, '« Zweitwein » seulement pour un second vin de son producteur');
  assert.equal(rapprocher('CVNE Vina Real Gran Reserva'), null);
  assert.equal(rapprocher('Unico').name, 'Vega Sicilia Único', 'alias exact du référentiel');
  assert.equal(rapprocher('Unico 1990', 'Bodegas Vega Sicilia, Unico 1990').name, 'Vega Sicilia Único', 'contexte : producteur dans un autre segment');
  assert.equal(rapprocher('Unico 1990'), null, 'sans le producteur : refusé');
  assert.equal(rapprocher('Unico Gran Reserva', 'Bodegas Vega Sicilia, Unico Gran Reserva'), null, 'producteur présent, mention étrangère au vin : refusé');
  assert.equal(rapprocher(''), null);
});
