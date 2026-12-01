import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCoverage, renderDataModule } from './mettre-a-jour.mjs';
import { cleanRow, externalRef, isWithdrawnShelfPrice, MOTIF_TAUX_A_VALIDER, mergeIdenticalLots, normalizeCandidate, premiumBasis, quotedVintages, renderRemovedCotes, reportCounters, sameFact, spanishFirst, spanishWineKeys, tauxAValider } from './regles.mjs';

const referentiel = [
  { name: 'Petrus', producer: 'Petrus', wineType: 'vin_rouge' },
  { name: 'Vega Sicilia Único', producer: 'Vega Sicilia', wineType: 'vin_rouge' },
  { name: 'Vega Sicilia Único Reserva Especial', producer: 'Vega Sicilia', wineType: 'vin_rouge' },
  { name: 'Vega Sicilia Valbuena 5º', producer: 'Vega Sicilia', wineType: 'vin_rouge' },
  { name: 'Krug Grande Cuvée', producer: 'Krug', wineType: 'champagne' },
  { name: 'González Byass Tío Pepe Fino', producer: 'González Byass', wineType: 'vin_mute' },
];
const context = { referentiel, version: '2026-10-19' };
const sale = (overrides = {}) => ({
  wine_name: 'Petrus',
  producer: 'Petrus',
  vintage: '2015',
  kind: 'enchere_frais_inclus',
  price: 5000,
  currency: 'USD',
  format: 'bouteille',
  lot_quantity: 12,
  observed_at: '2025-11-14',
  country: 'HK',
  venue: "Sotheby's Hong Kong",
  lot_number: '12',
  url: 'https://www.sothebys.com/fr/vente/lot-12',
  source_title: 'Résultats',
  evidence: 'Sold for HK$516,000 including buyer premium',
  notes: 'Prix du lot ÷ 12.',
  ...overrides,
});
const keep = (raw) => {
  const result = normalizeCandidate(raw, context);
  assert.ok(!('drop' in result), `ligne écartée : ${result.drop}`);
  return result.row;
};
const reason = (raw) => normalizeCandidate(raw, context).drop;

test('une ligne complète est retenue, nom et type tirés du référentiel, frais acheteur lus sur la page', () => {
  const row = keep(sale({ producer: 'Château Petrus' }));
  assert.equal(row.producer, 'Petrus');
  assert.equal(row.wine_type, 'vin_rouge');
  assert.equal(row.includes_buyer_premium, true);
  assert.equal(row.buyer_premium_basis, 'publie');
  assert.equal(row.license, "Fait public publié par Sotheby's Hong Kong, cité avec sa source");
});

test('sources exclues : iDealwine, Vivino, sous-domaine de test, page « Premium content », liste BC Liquor', () => {
  assert.match(reason(sale({ url: 'https://www.idealwine.net/rapport.pdf' })), /iDealwine/);
  assert.match(reason(sale({ url: 'https://www.vivino.com/x' })), /source exclue/);
  assert.match(reason(sale({ url: 'https://wwtest.bonhams.com/lot/1' })), /test/);
  assert.match(reason(sale({ notes: 'Premium content label' })), /Premium content/);
  assert.match(reason(sale({ venue: 'BC Liquor Stores', kind: 'prix_marchand' })), /BC Liquor/);
});

test('format présumé, date au semestre, vin hors référentiel ou tranquille sans millésime : écartés', () => {
  assert.match(reason(sale({ notes: 'Format non précisé (bouteille 75 cl présumée).' })), /format/);
  assert.match(reason(sale({ notes: 'Date : 1er semestre 2024.' })), /semestre/);
  assert.match(reason(sale({ wine_name: 'Inconnu' })), /hors référentiel/);
  assert.match(reason(sale({ vintage: 'NV' })), /sans millésime/);
  assert.equal(keep(sale({ wine_name: 'Vega Sicilia Único Reserva Especial', producer: 'Vega Sicilia', vintage: 'NV' })).vintage, 'NV');
  assert.equal(keep(sale({ wine_name: 'Krug Grande Cuvée', producer: 'Krug', vintage: 'NV' })).wine_type, 'champagne');
  // Jerez : vin muté, non millésimé par nature (#198).
  assert.equal(keep(sale({ wine_name: 'González Byass Tío Pepe Fino', producer: 'González Byass', vintage: 'NV' })).wine_type, 'vin_mute');
});

test('seuil de 50 € / 75 cl exact en euros, marge de change seulement hors euro (#198)', () => {
  const spain = { kind: 'enchere_frais_inclus', currency: 'EUR', country: 'ES', venue: 'Subastas Segre', lot_quantity: 1 };
  assert.equal(keep(sale({ ...spain, price: 55 })).price, 55);
  assert.equal(keep(sale({ ...spain, price: 50 })).price, 50);
  assert.equal(keep(sale({ ...spain, price: 100, format: 'magnum' })).format, 'magnum');
  assert.match(reason(sale({ ...spain, price: 49.6 })), /sous 50/);
  assert.match(reason(sale({ ...spain, price: 99, format: 'magnum' })), /sous 50/);
  // Hors euro, le taux approximatif garde sa marge : ≈ 53 € écarté, ≈ 65 € gardé.
  assert.match(reason(sale({ ...spain, currency: 'USD', price: 60 })), /≈ 53 € \/ 75 cl \(sous 60\)/);
  assert.equal(keep(sale({ ...spain, currency: 'GBP', price: 55 })).currency, 'GBP');
});

test('rapport mensuel : compteurs Espagne, euros et lignes sous le seuil de 50 € (#198)', () => {
  const spain = { kind: 'enchere_frais_inclus', currency: 'EUR', country: 'ES', venue: 'Subastas Segre', lot_quantity: 1 };
  const raws = [sale({ ...spain, price: 55 }), sale({ ...spain, price: 40, country: 'es' }), sale({ currency: 'EUR', country: 'FR' }), sale(), null];
  const added = [];
  const dropped = [];
  raws.forEach((raw, index) => {
    const result = normalizeCandidate(raw, context);
    if ('drop' in result) dropped.push({ line: index + 1, reason: result.drop });
    else added.push(result.row);
  });
  assert.deepEqual(reportCounters(raws, added, dropped), { lues: { ES: 2, EUR: 3 }, ajoutees: { ES: 1, EUR: 2 }, sousSeuil: 1 });
});

test('prix marteau : seulement avec le taux de frais publié, et jamais avec TVA en sus', () => {
  assert.match(reason(sale({ kind: 'enchere_marteau', evidence: 'Adjugé 1 000 €' })), /sans taux/);
  const row = keep(sale({ kind: 'enchere_marteau', currency: 'EUR', price: 1800, buyer_premium_pct: 28, evidence: 'Adjugé à 1 800 €' }));
  assert.equal(row.includes_buyer_premium, false);
  assert.equal(row.buyer_premium_basis, 'publie');
  assert.match(reason(sale({ kind: 'enchere_marteau', buyer_premium_pct: 25, notes: 'Lot TVA RECUPERABLE.' })), /TVA/);
  // Commission publiée HT + IVA 21 % (Espagne) : taux ramené TTC, 1 000 € marteau → 1 242 € payés (#198).
  const spanish = keep(sale({ kind: 'enchere_marteau', currency: 'EUR', price: 1000, buyer_premium_pct: 20, buyer_premium_vat_pct: 21, evidence: 'Remate 1.000 €' }));
  assert.equal(spanish.buyer_premium_pct, 24.2);
  assert.equal(Math.round(spanish.price * (1 + spanish.buyer_premium_pct / 100)), 1242);
});

test('taux de frais à valider (Auctionet, maximum publié) : drapeau gardé à la normalisation, ligne écartée avec son motif', () => {
  // Ligne Auctionet de la veille 2026-12 (PR #291), telle que le collecteur l'émet : `a_valider: true`,
  // note « buyer_premium_basis: maximum_publie » ; le tri l'avait gardée avec la base « publie ».
  const auctionet = {
    wine_name: 'Vega Sicilia Valbuena 5º',
    producer: 'Vega Sicilia',
    vintage: '1978',
    kind: 'enchere_marteau',
    price: 99,
    currency: 'EUR',
    format: 'bouteille',
    lot_quantity: 1,
    buyer_premium_pct: 25,
    observed_at: '2025-04-14',
    country: 'ES',
    venue: 'Arce Auctions (via Auctionet)',
    sale_name: 'Auctionet online auction (Arce Auctions), lots ended 2025-04-14',
    lot_number: '4144594',
    url: 'https://auctionet.com/en/4144594-vega-sicilia-valbuena-5th-year-1978-vintage-wine-bottle',
    source_title: 'VEGA-SICILIA VALBUENA 5th YEAR. 1978 vintage wine bottle.',
    evidence: 'VEGA-SICILIA VALBUENA 5th YEAR. 1978 vintage wine bottle. — sold, highest bid 99 EUR, ended',
    notes:
      "Dernière enchère (marteau) 99 EUR ÷ 1, état « sold », devise d'origine EUR ; buyer_premium_basis: maximum_publie — frais acheteur = taux maximal publié (« max 25% incl. VAT plus a hammer fee of 8 EUR », https://auctionet.com/en/help/22-buyer-fees), taux exact de Arce Auctions non public, à valider",
    a_valider: true,
  };
  assert.equal(reason(auctionet), MOTIF_TAUX_A_VALIDER);
  assert.equal(reason({ ...auctionet, notes: 'Marteau 99 EUR.' }), MOTIF_TAUX_A_VALIDER, 'le drapeau seul suffit');
  // Rejeu d'une ligne déjà triée (`collecte/retenues.json`, sans le drapeau) : la note suffit.
  const sansDrapeau = { ...auctionet, buyer_premium_basis: 'publie' };
  delete sansDrapeau.a_valider;
  assert.equal(reason(sansDrapeau), MOTIF_TAUX_A_VALIDER);
  assert.equal(reason({ ...sansDrapeau, notes: 'Marteau 99 EUR.', a_valider: 'taux de la maison inconnu' }), MOTIF_TAUX_A_VALIDER);
  assert.equal(tauxAValider({ notes: 'Adjugé 1 800 €.' }), false);
  // Une ligne recevable par ailleurs : écartée pour ce seul motif (une ligne sous le seuil garde son propre motif).
  assert.match(reason({ ...auctionet, price: 20 }), /sous 50/);
  // « hammer fee » (frais fixe) ne fait pas d'un taux maximal un taux publié pour la vente.
  assert.equal(premiumBasis({ kind: 'enchere_marteau', notes: 'Frais : max 25% incl. VAT plus a hammer fee of 8 EUR.' }, 'highest bid 99 EUR'), 'deduit');
  assert.equal(premiumBasis({ kind: 'enchere_marteau', notes: auctionet.notes }, auctionet.evidence), 'deduit');
  assert.equal(premiumBasis({ kind: 'enchere_marteau', notes: 'Hammer price 1 800 €.' }, ''), 'publie');
  // Le drapeau ne s'écrit jamais dans le jeu.
  const gardee = keep(sale());
  assert.equal(cleanRow({ ...gardee, a_valider: true }).a_valider, undefined);
});

test('jéroboam : 3 L classé double-magnum, 4,5 L gardé, 5 L ou contenance inconnue écartés', () => {
  assert.equal(keep(sale({ format: 'jeroboam', notes: 'Jéroboam (3 L).' })).format, 'double-magnum');
  assert.equal(keep(sale({ format: 'jeroboam', notes: 'Jéroboam de 4,5 litres.' })).format, 'jeroboam');
  assert.match(reason(sale({ format: 'jeroboam', notes: 'Jéroboam de 5 litres.' })), /5 L/);
  assert.match(reason(sale({ format: 'jeroboam', notes: '' })), /contenance/);
});

test('bourse : fourchette de la semaine écartée ; TVA déclarée par nature', () => {
  const trade = { kind: 'transaction_bourse', venue: 'Liv-ex', country: 'GB', currency: 'GBP', price: 400, lot_quantity: 12 };
  assert.match(reason(sale({ ...trade, evidence: 'Changing hands between £6,000 and £6,200' })), /fourchette/);
  assert.equal(keep(sale({ ...trade, evidence: 'last traded at £4,800 per 12x75' })).includes_vat, false);
  assert.equal(keep(sale({ kind: 'prix_marchand', venue: 'Systembolaget', currency: 'SEK', price: 9000, lot_quantity: 1 })).includes_vat, true);
});

test('prix public d’un produit épuisé (dernier prix sans date) écarté, rupture de livraison gardée', () => {
  const shelf = { kind: 'prix_marchand', venue: 'SAQ', currency: 'CAD', price: 400, lot_quantity: 1 };
  assert.match(reason(sale({ ...shelf, notes: 'Épuisé : prix affiché = dernier prix public, date de fixation non indiquée.' })), /épuisé/);
  assert.equal(isWithdrawnShelfPrice('Not available online, Not available in stores'), true);
  assert.equal(isWithdrawnShelfPrice('Not available online, Check quantities in stores'), false);
  assert.equal(isWithdrawnShelfPrice('Rupture de stock pour la livraison (« Sluttsolgt »), achat possible en magasin.'), false);
  assert.equal(isWithdrawnShelfPrice('« Ikke på lager i noen butikker », « Kan ikke bestilles ».'), true);
  assert.equal(isWithdrawnShelfPrice('« Kan bestilles » (commande possible).'), false);
  assert.equal(keep(sale({ ...shelf, notes: 'Not available in stores ; Add to cart (vente en ligne).' })).kind, 'prix_marchand');
});

test('frais acheteur déduits quand la note raisonne sur un marteau rond', () => {
  assert.equal(premiumBasis({ kind: 'enchere_frais_inclus', notes: 'Frais non mentionnés ; 30 000 × 1,25.' }, '12 bottles sold for £37,500'), 'deduit');
  assert.equal(premiumBasis({ kind: 'prix_marchand' }, ''), undefined);
});

test('lots identiques d’une même page fusionnés, numéros de lot gardés', () => {
  const rows = [keep(sale({ lot_number: '355' })), keep(sale({ lot_number: '357' })), keep(sale({ lot_number: '358', price: 5100 }))];
  const { rows: merged, removed } = mergeIdenticalLots(rows);
  assert.equal(merged.length, 2);
  assert.equal(removed.length, 1);
  assert.equal(merged[0].lot_quantity, 24);
  assert.equal(merged[0].lot_number, '355, 357');
  assert.match(merged[0].notes, /^2 lots identiques/);
});

test('même fait sur deux pages reconnu ; références uniques et stables ; cotes à 3 ventes sur 36 mois', () => {
  const a = keep(sale());
  const b = keep(sale({ url: 'https://www.decanter.com/article', price: 5020 }));
  assert.equal(sameFact(a, b), true);
  assert.equal(sameFact(a, keep(sale({ url: 'https://www.decanter.com/article', observed_at: '2025-11-15' }))), false);
  const taken = new Set();
  const first = externalRef(a, taken);
  assert.equal(first, 'sotheby-s-hong-kong:2025-11-14:lot-12:petrus:2015:bouteille');
  assert.equal(externalRef(a, taken), `${first}:2`);
  const recent = (date) => ({ ...a, observed_at: date });
  assert.deepEqual(quotedVintages([recent('2025-01-01'), recent('2024-01-01'), recent('2023-12-01')], '2026-10-19'), [['Petrus 2015', 3, 3]]);
  assert.deepEqual(quotedVintages([recent('2025-01-01'), recent('2024-01-01'), recent('2022-01-01')], '2026-10-19'), []);
});

test('cotes à 3 ventes DISTINCTES (#194) : 3 lots d’une seule vacation ne font pas une cote', () => {
  const a = keep(sale());
  const lot = (overrides) => ({ ...a, ...overrides });
  // Trois lots de la même vente Sotheby's (même maison, même jour, même vacation) : une seule vente.
  const oneSale = [lot({ lot_number: '1' }), lot({ lot_number: '2' }), lot({ lot_number: '3', venue: "Sotheby's Hong Kong (Mandarin Oriental)" })];
  assert.deepEqual(quotedVintages(oneSale, '2026-10-19'), []);
  assert.deepEqual(quotedVintages(oneSale, '2026-10-19', 1), [['Petrus 2015', 1, 3]]);
  // Vacation écrite de deux façons (parenthèses) : toujours la même vente.
  const spelled = [lot({ sale_name: 'Fine Wine (Online Auction, closing June 03, 2025)' }), lot({ sale_name: 'Fine Wine (Online Auction, May 26 – June 03, 2025)' })];
  assert.deepEqual(quotedVintages([...spelled, lot({ observed_at: '2025-01-01' })], '2026-10-19', 2), [['Petrus 2015', 2, 3]]);
  // Deux vacations nommées le même jour chez la même maison : deux ventes.
  const sessions = [lot({ sale_name: 'KIPLING #15 Prelude' }), lot({ sale_name: 'KIPLING #16 Heartbeat' }), lot({ observed_at: '2025-01-01' })];
  assert.deepEqual(quotedVintages(sessions, '2026-10-19'), [['Petrus 2015', 3, 3]]);
  // Trois maisons, trois dates : une cote ; un prix de monopole n'est jamais une vente.
  const three = [lot({}), lot({ venue: "Christie's Hong Kong", observed_at: '2025-06-01' }), lot({ venue: 'Acker Hong Kong', observed_at: '2025-03-01' })];
  assert.deepEqual(quotedVintages([...three, lot({ kind: 'prix_marchand', venue: 'Systembolaget' })], '2026-10-19'), [['Petrus 2015', 3, 3]]);
});

test('liste des cotes retirées (#194) : déterministe, avant/après, ventes détaillées', () => {
  const a = keep(sale());
  const rows = [a, { ...a, lot_number: '13' }, { ...a, lot_number: '14' }];
  const first = renderRemovedCotes(rows, '2026-10-19');
  assert.equal(renderRemovedCotes([...rows].reverse(), '2026-10-19'), first);
  assert.match(first, /## Cotes retirées \(1\)/);
  assert.match(first, /\| Petrus 2015 \| 3 \| 1 \| Sotheby's, 2025-11-14 : 3 \|/);
  assert.match(first, /## Cotes conservées \(0\)/);
});

test('cotes sans prix in bond (#199) : une transaction Liv-ex hors droits et TVA ne compte pas', () => {
  const a = keep(sale());
  const auctions = [a, { ...a, venue: "Christie's Hong Kong", observed_at: '2025-06-01' }];
  const bond = { ...a, kind: 'transaction_bourse', venue: 'Liv-ex', observed_at: '2025-03-01', includes_vat: false, lot_number: undefined };
  assert.deepEqual(quotedVintages([...auctions, bond], '2026-10-19'), []);
  assert.deepEqual(quotedVintages([...auctions, bond], '2026-10-19', 3, { includeUntaxed: true }), [['Petrus 2015', 3, 3]]);
});

test('le module de données et la couverture sont régénérés à l’identique de leur format', () => {
  const current = "/** En-tête */\nexport interface FaitPublic { wine_name: string }\n\n/** Date du dernier relevé : aucune ligne n'est postérieure. */\nexport const FAITS_PUBLICS_VERSION = '2026-01-01';\n\nexport const FAITS_PUBLICS: readonly FaitPublic[] = [];\n";
  const row = { ...keep(sale()), external_ref: 'r1' };
  const rendered = renderDataModule(current, [row], '2026-10-19');
  assert.match(rendered, /^\/\*\* En-tête \*\//);
  assert.match(rendered, /FAITS_PUBLICS_VERSION = '2026-10-19'/);
  assert.match(rendered, /wine_name: 'Petrus', producer: 'Petrus', vintage: '2015', wine_type: 'vin_rouge',/);
  assert.equal(rendered.match(/Date du dernier relevé/g).length, 1);
  assert.match(renderCoverage([row], '2026-10-19'), /\*\*Total\*\* \| \*\*1\*\*/);
});

test('plafond par vente : les vins espagnols du référentiel passent devant, ordre de lecture conservé sinon', () => {
  const ref = [
    { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES' },
    { producer: 'Petrus', name: 'Petrus', country: 'FR' },
  ];
  const keys = spanishWineKeys(ref);
  assert.deepEqual([...keys], ['Vega Sicilia|Vega Sicilia Único']);
  const rows = [
    { producer: 'Petrus', wine_name: 'Petrus', lot_number: '1' },
    { producer: 'Petrus', wine_name: 'Petrus', lot_number: '2' },
    { producer: 'Vega Sicilia', wine_name: 'Vega Sicilia Único', lot_number: '3' },
    { producer: 'Dominio de Pingus', wine_name: 'Pingus', lot_number: '4' },
  ];
  assert.deepEqual(rows.sort(spanishFirst(keys)).map((r) => r.lot_number), ['3', '1', '2', '4']);
});

test('rejeu sans citation : la base des frais déjà établie (buyer_premium_basis) est conservée', () => {
  const base = {
    wine_name: 'Petrus', producer: 'Petrus', vintage: '2010', kind: 'enchere_frais_inclus', price: 3000, currency: 'EUR', format: 'bouteille',
    observed_at: '2026-06-01', country: 'FR', venue: 'Maison Test', url: 'https://x.example/lot/1', license: 'test', source_title: 'Vente', source_published_at: '2026-06-02',
  };
  const avecCitation = normalizeCandidate({ ...base, evidence: 'Sold for 3,000 EUR inc. premium' }, context);
  assert.equal(avecCitation.row.buyer_premium_basis, 'publie');
  const rejeu = normalizeCandidate({ ...base, buyer_premium_basis: 'publie' }, context);
  assert.equal(rejeu.row.buyer_premium_basis, 'publie', 'sans citation mais avec la base déjà établie');
  const inconnu = normalizeCandidate({ ...base, buyer_premium_basis: 'autre' }, context);
  assert.notEqual(inconnu.row.buyer_premium_basis, 'autre', 'une valeur inconnue est ignorée');
});
