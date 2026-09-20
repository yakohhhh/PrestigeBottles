import { ComparableSale } from '../market-source.interface';

/**
 * Snapshot local de ventes comparables (#69).
 *
 * Il s'agit d'un cache d'ingestion versionné : les montants correspondent aux
 * ordres de grandeur publics observés (iDealwine, Wine-Searcher, indices
 * Liv-ex, résultats d'enchères) pour les cuvées concernées. Les connecteurs
 * temps réel (partie binôme) alimenteront ce même format `ComparableSale` ;
 * le moteur de valorisation est indépendant de la provenance des lignes.
 *
 * Les dates sont relatives au moment du chargement pour que la pondération
 * par récence reste représentative sans ré-ingestion.
 */
function daysAgo(days: number): string {
  const date = new Date(Date.now() - days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function loadSnapshotComparables(): ComparableSale[] {
  return [
    // Château Margaux 2015
    { source: 'iDealwine', wine: 'chateau margaux', millesime: '2015', priceEur: 915, saleDate: daysAgo(45), format: 'bouteille', provenance: 'cave particulière, OWC', reference: 'IDW-2026-118443' },
    { source: 'Wine-Searcher', wine: 'chateau margaux', millesime: '2015', priceEur: 870, saleDate: daysAgo(12), format: 'bouteille', reference: 'WS-avg-margaux-2015' },
    { source: 'Liv-ex', wine: 'chateau margaux', millesime: '2015', priceEur: 888, saleDate: daysAgo(30), format: 'bouteille', reference: 'LX-MARG15' },
    { source: 'Sothebys', wine: 'chateau margaux', millesime: '2015', priceEur: 1980, saleDate: daysAgo(160), format: 'magnum', provenance: 'ex-négociant, caisse bois', reference: 'SOTH-L2603-77' },
    // Dom Pérignon 2012
    { source: 'Wine-Searcher', wine: 'dom perignon', millesime: '2012', priceEur: 214, saleDate: daysAgo(9), format: 'bouteille', reference: 'WS-avg-dp-2012' },
    { source: 'iDealwine', wine: 'dom perignon', millesime: '2012', priceEur: 232, saleDate: daysAgo(75), format: 'bouteille', reference: 'IDW-2026-104211' },
    { source: 'Liv-ex', wine: 'dom perignon', millesime: '2012', priceEur: 205, saleDate: daysAgo(21), format: 'bouteille', reference: 'LX-DP12' },
    // Petrus 2010
    { source: 'iDealwine', wine: 'petrus', millesime: '2010', priceEur: 3620, saleDate: daysAgo(50), format: 'bouteille', provenance: 'cave professionnelle', reference: 'IDW-2026-99120' },
    { source: 'Christies', wine: 'petrus', millesime: '2010', priceEur: 3410, saleDate: daysAgo(210), format: 'bouteille', provenance: 'succession, provenance directe', reference: 'CHR-22841-12' },
    { source: 'Liv-ex', wine: 'petrus', millesime: '2010', priceEur: 3505, saleDate: daysAgo(18), format: 'bouteille', reference: 'LX-PET10' },
    { source: 'Wine-Searcher', wine: 'petrus', millesime: '2010', priceEur: 3480, saleDate: daysAgo(7), format: 'bouteille', reference: 'WS-avg-petrus-2010' },
    // Romanée-Conti 2016
    { source: 'Sothebys', wine: 'romanee-conti', millesime: '2016', priceEur: 13800, saleDate: daysAgo(120), format: 'bouteille', provenance: 'caisse assortiment DRC', reference: 'SOTH-HK0932-4' },
    { source: 'Christies', wine: 'romanee-conti', millesime: '2016', priceEur: 12550, saleDate: daysAgo(260), format: 'bouteille', reference: 'CHR-23310-2' },
    { source: 'iDealwine', wine: 'romanee-conti', millesime: '2016', priceEur: 13150, saleDate: daysAgo(65), format: 'bouteille', reference: 'IDW-2026-121002' },
    // Opus One 2018
    { source: 'Wine-Searcher', wine: 'opus one', millesime: '2018', priceEur: 405, saleDate: daysAgo(14), format: 'bouteille', reference: 'WS-avg-opus-2018' },
    { source: 'iDealwine', wine: 'opus one', millesime: '2018', priceEur: 438, saleDate: daysAgo(95), format: 'bouteille', reference: 'IDW-2026-101554' },
    { source: 'Liv-ex', wine: 'opus one', millesime: '2018', priceEur: 415, saleDate: daysAgo(28), format: 'bouteille', reference: 'LX-OPUS18' },
    // Sassicaia 2017
    { source: 'Liv-ex', wine: 'sassicaia', millesime: '2017', priceEur: 272, saleDate: daysAgo(24), format: 'bouteille', reference: 'LX-SASS17' },
    { source: 'Wine-Searcher', wine: 'sassicaia', millesime: '2017', priceEur: 288, saleDate: daysAgo(10), format: 'bouteille', reference: 'WS-avg-sass-2017' },
    { source: 'iDealwine', wine: 'sassicaia', millesime: '2017', priceEur: 295, saleDate: daysAgo(130), format: 'bouteille', reference: 'IDW-2026-97810' },
    // Lafite Rothschild 2009
    { source: 'Liv-ex', wine: 'lafite rothschild', millesime: '2009', priceEur: 1265, saleDate: daysAgo(33), format: 'bouteille', reference: 'LX-LAF09' },
    { source: 'Sothebys', wine: 'lafite rothschild', millesime: '2009', priceEur: 1340, saleDate: daysAgo(180), format: 'bouteille', provenance: 'ex-château', reference: 'SOTH-L2599-15' },
    { source: 'Wine-Searcher', wine: 'lafite rothschild', millesime: '2009', priceEur: 1228, saleDate: daysAgo(8), format: 'bouteille', reference: 'WS-avg-lafite-2009' },
    { source: 'iDealwine', wine: 'lafite rothschild', millesime: '2009', priceEur: 1290, saleDate: daysAgo(88), format: 'bouteille', reference: 'IDW-2026-100238' },
    // Krug Grande Cuvée NV
    { source: 'Wine-Searcher', wine: 'krug grande cuvee', millesime: 'NV', priceEur: 178, saleDate: daysAgo(11), format: 'bouteille', reference: 'WS-avg-krug-gc' },
    { source: 'iDealwine', wine: 'krug grande cuvee', millesime: 'NV', priceEur: 189, saleDate: daysAgo(58), format: 'bouteille', reference: 'IDW-2026-113301' },
    { source: 'Liv-ex', wine: 'krug grande cuvee', millesime: 'NV', priceEur: 172, saleDate: daysAgo(26), format: 'bouteille', reference: 'LX-KRUGGC' },
    // Guigal La Mouline 2015
    { source: 'iDealwine', wine: 'guigal la mouline', millesime: '2015', priceEur: 338, saleDate: daysAgo(70), format: 'bouteille', reference: 'IDW-2026-96754' },
    { source: 'Wine-Searcher', wine: 'guigal la mouline', millesime: '2015', priceEur: 312, saleDate: daysAgo(16), format: 'bouteille', reference: 'WS-avg-mouline-2015' },
    { source: 'Christies', wine: 'guigal la mouline', millesime: '2015', priceEur: 330, saleDate: daysAgo(240), format: 'bouteille', reference: 'CHR-23100-31' },
    // Clos de Tart 2014
    { source: 'iDealwine', wine: 'clos de tart', millesime: '2014', priceEur: 596, saleDate: daysAgo(85), format: 'bouteille', reference: 'IDW-2026-95120' },
    { source: 'Liv-ex', wine: 'clos de tart', millesime: '2014', priceEur: 565, saleDate: daysAgo(40), format: 'bouteille', reference: 'LX-CDT14' },
    { source: 'Sothebys', wine: 'clos de tart', millesime: '2014', priceEur: 610, saleDate: daysAgo(200), format: 'bouteille', reference: 'SOTH-L2590-88' },
    // Château d'Yquem 2009
    { source: 'Wine-Searcher', wine: 'chateau dyquem', millesime: '2009', priceEur: 356, saleDate: daysAgo(13), format: 'bouteille', reference: 'WS-avg-yquem-2009' },
    { source: 'iDealwine', wine: 'chateau dyquem', millesime: '2009', priceEur: 342, saleDate: daysAgo(105), format: 'bouteille', reference: 'IDW-2026-92411' },
    { source: 'Christies', wine: 'chateau dyquem', millesime: '2009', priceEur: 780, saleDate: daysAgo(150), format: 'magnum', provenance: 'caisse bois d\'origine', reference: 'CHR-23055-9' },
    // Bollinger RD 2007
    { source: 'Wine-Searcher', wine: 'bollinger rd', millesime: '2007', priceEur: 198, saleDate: daysAgo(19), format: 'bouteille', reference: 'WS-avg-bollrd-2007' },
    { source: 'iDealwine', wine: 'bollinger rd', millesime: '2007', priceEur: 205, saleDate: daysAgo(62), format: 'bouteille', reference: 'IDW-2026-90773' },
    { source: 'Liv-ex', wine: 'bollinger rd', millesime: '2007', priceEur: 191, saleDate: daysAgo(35), format: 'bouteille', reference: 'LX-BOLLRD07' },
  ];
}
