import { describe, expect, it } from 'vitest';
import { withLang, type Lang } from '../common/lang';
import { pendingScanValuation, toScanValuation } from '../ocr/scan-valuation';
import { computeConfidence } from './confidence';
import { computeCote, type CoteLot } from './cote';
import { computeExplainableEstimate, type EstimateInput } from './explainable-estimate';
import { valuationFromComparables } from './market-valuation.service';
import { valuationForFormat } from './match-status';
import type { CodedReason, ReasonCode } from './reason-codes';

/**
 * Contrat public des raisons (#204) : code → paramètres. Un client traduit avec
 * ces noms : en changer un, ou en retirer un, est une rupture à assumer ici.
 */
const CONTRACT: Record<ReasonCode, string[]> = {
  'cote.observations': ['fenetreJours', 'lotsRetenus', 'recues'],
  'cote.ecartees': ['fenetreJours', 'futures', 'horsTaxes', 'licence', 'nonConclues', 'sansPrix', 'tropAnciennes'],
  'cote.ventes-distinctes': ['lots', 'maisons', 'ventes'],
  'cote.base': ['lots', 'minLots', 'minVentes', 'ventes'],
  'cote.prix-nets': ['maxEur', 'minEur'],
  'cote.ponderation': ['demiVieJours', 'parVente', 'plusAncienne', 'plusRecente', 'poidsAutreFormat', 'poidsPlusAncienne', 'poidsPlusRecente'],
  'cote.fourchette': ['basEur', 'hautEur', 'medianeEur'],
  'cote.dispersion': ['ratio'],
  'cote.lieux': ['devises', 'pays'],
  'cote.insuffisante': ['fenetreJours', 'lots', 'minLots', 'minVentes', 'prixEbayEcartes', 'ventes'],
  'cote.frais-inconnus': ['lots'],
  'cote.confiance': ['niveau', 'score'],
  'cote.decision': ['decision'],
  'cote.format': ['facteur', 'format'],
  'fiche.observations': ['recues'],
  'fiche.ignorees': ['offresEtAnnonces'],
  'detail.observations': ['fenetreJours', 'fenetreJoursParSource', 'lots', 'prixDeDetail', 'recues', 'ventes'],
  'detail.ecartes': ['fenetreJours', 'fenetreJoursParSource', 'futurs', 'memeFiche', 'sansPrix', 'tropAnciens'],
  'detail.base': ['lots', 'minVentes', 'prixDeDetail', 'ventes'],
  'detail.prix': ['maxEur', 'minEur'],
  'detail.ponderation': ['demiVieJours', 'plusAncien', 'plusRecent', 'poidsAutreFormat', 'poidsPlusAncien', 'poidsPlusRecent'],
  'detail.reperes': ['lieux'],
  'detail.etranger': ['pays'],
  'detail.insuffisant': ['lots', 'minPrixDeDetail', 'minVentes', 'prixDeDetail', 'ventes'],
  'confiance.volume': ['max', 'nombre', 'points', 'unite'],
  'confiance.independance': ['lieux', 'max', 'points', 'sources', 'unite'],
  'confiance.fraicheur': ['ageMedianJours', 'max', 'points'],
  'confiance.dispersion': ['max', 'motif', 'points', 'ratio', 'unite'],
  'confiance.nature': ['max', 'nature', 'points'],
  'confiance.frais-inconnus': ['lots', 'points'],
  'confiance.plafond': ['nature', 'plafond'],
  'bouteille.comparables': ['nombre', 'palier'],
  'bouteille.sources': ['nombre'],
  'bouteille.fraicheur': ['ageMedianJours', 'palier'],
  'bouteille.dispersion': ['palier', 'ratio'],
  'bouteille.lecture-etiquette': ['confianceOcr'],
  'bouteille.etat-renseigne': [],
  'bouteille.etat-non-renseigne': [],
  'bouteille.incoherences': ['penalite'],
  'bouteille.suspendue': [],
  'scan.contenance-non-standard': ['volumeMl'],
  'scan.non-identifiee': [],
  'scan.cuvee-a-choisir': ['candidats'],
  'scan.cuvee-a-verifier': [],
  'scan.vin-absent': [],
  'scan.millesime-a-saisir': ['mention'],
};
/** Émis par un service, vérifiés dans `insights.service.spec.ts` et `ocr.service.spec.ts`. */
const FROM_SERVICES: ReasonCode[] = ['bouteille.suspendue', 'scan.non-identifiee', 'scan.cuvee-a-choisir', 'scan.cuvee-a-verifier', 'scan.vin-absent', 'scan.millesime-a-saisir'];

const NOW = new Date('2026-12-18T10:00:00Z');
const day = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString().slice(0, 10);
const HOUSES = ["Christie's", "Sotheby's", 'Bonhams', 'Artcurial'];

const lot = (id: number, days: number, over: Partial<CoteLot> = {}): CoteLot => ({
  id: `l${id}`, sourceId: 'faits-publics', kind: 'enchere_frais_inclus', priceEur75cl: 800 + id * 10, observedAt: day(days), format: 'bouteille',
  venue: HOUSES[id % 4], saleName: null, country: 'FR', currency: 'EUR', reference: null, ...over,
});
const quoted = [0, 1, 2, 3].map((i) => lot(i, 20 + i * 40));
const COTES: CoteLot[][] = [
  [],
  quoted,
  quoted.map((l) => ({ ...l, venue: 'Bonhams' })),
  [...quoted, lot(9, 5, { buyerPremiumUnknown: true })],
  [
    lot(1, 10), lot(2, 2000), lot(3, -30), lot(4, 10, { priceEur75cl: null as never }), lot(5, 10, { kind: 'prix_marchand' }),
    lot(6, 10, { sourceId: 'ebay' }), lot(7, 10, { priceTaxBasis: 'ht' }),
  ],
];
const retail = (id: number, days: number, over: Partial<EstimateInput> = {}): EstimateInput => ({
  id: `p${id}`, sourceId: 'open-prices', nature: 'prix-de-detail', netComparableEur75cl: 60 + id, observedAt: day(days), format: 'bouteille',
  venue: `Magasin ${id}`, buyerPremium: { status: 'sans-objet' } as never, country: id % 2 ? 'SE' : 'FR', ...over,
});
const ESTIMATES: EstimateInput[][] = [
  [],
  quoted.map((l) => ({ ...retail(0, 0), id: l.id, nature: 'vente-conclue', kind: l.kind, netComparableEur75cl: l.priceEur75cl, observedAt: l.observedAt, venue: l.venue }) as EstimateInput),
  [retail(1, 5), retail(2, 8), retail(3, 12), retail(4, 900), retail(5, -10), retail(6, 3, { netComparableEur75cl: null as never }), retail(7, 2, { nature: 'annonce' })],
];

/** Toutes les listes de raisons d'un calcul : textes et codes. */
function lists(language: Lang): { texts: string[]; codes: CodedReason[] }[] {
  return withLang(language, () => {
    const out: { texts: string[]; codes: CodedReason[] }[] = [];
    for (const lots of COTES) {
      const cote = computeCote(lots, { asOf: NOW, lang: language });
      out.push({ texts: cote.explanation, codes: cote.explanationCodes }, { texts: cote.confidence.reasons, codes: cote.confidence.reasonCodes });
      expect(cote.insufficientReasonCode === null).toBe(cote.insufficientReason === null);
      if (cote.insufficientReason) out.push({ texts: [cote.insufficientReason], codes: [cote.insufficientReasonCode!] });
    }
    for (const observations of ESTIMATES) {
      const estimate = computeExplainableEstimate(observations, { now: NOW });
      out.push({ texts: estimate.explanation, codes: estimate.explanationCodes }, { texts: estimate.confidence.reasons, codes: estimate.confidence.reasonCodes });
    }
    const ages = [null, 30, 100, 300, 800];
    const spreads = [null, 0.02, 0.1, 0.25, 0.6];
    [0, 2, 4, 6, 9].forEach((comparablesCount, i) => {
      const result = computeConfidence({
        comparablesCount, sourcesCount: i, medianAgeDays: ages[i], dispersionRatio: spreads[i],
        ocrConfidence: i ? 80 : undefined, authenticityRiskScore: i * 10, hasCondition: i % 2 === 0,
      });
      out.push({ texts: result.reasons, codes: result.reasonCodes });
    });
    const valuation = valuationFromComparables([], { asOf: NOW });
    const magnum = valuationForFormat(valuation, 'magnum');
    out.push({ texts: magnum.explanation, codes: magnum.explanationCodes });
    for (const scan of [toScanValuation(valuation, { format: null, volumeMl: 500 } as never), toScanValuation(valuation), pendingScanValuation({ code: 'scan.vin-absent', params: {} }, 'x')]) {
      out.push({ texts: [scan.insufficientReason!], codes: [scan.insufficientReasonCode!] });
    }
    return out;
  });
}

describe('contrat des raisons de la cote : code et paramètres (#204)', () => {
  const fr = lists('fr');
  const es = lists('es');

  it('chaque raison, étape et abstention a un code, au même rang que son texte', () => {
    for (const { texts, codes } of fr) {
      expect(codes).toHaveLength(texts.length);
      for (const reason of codes) expect(Object.keys(reason.params).sort(), reason.code).toEqual(CONTRACT[reason.code]);
    }
  });

  it('tous les codes du contrat sont émis', () => {
    const emitted = new Set(fr.flatMap(({ codes }) => codes.map((reason) => reason.code)));
    expect((Object.keys(CONTRACT) as ReasonCode[]).filter((code) => !emitted.has(code) && !FROM_SERVICES.includes(code))).toEqual([]);
  });

  it('codes et paramètres ne dépendent pas de la langue, aucun paramètre ne porte de phrase', () => {
    expect(es.map(({ codes }) => codes)).toEqual(fr.map(({ codes }) => codes));
    const strings = (value: unknown): string[] =>
      typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
    for (const reason of fr.flatMap(({ codes }) => codes)) {
      for (const text of strings(reason.params)) expect(text.split(' ').length, `${reason.code} : ${text}`).toBeLessThanOrEqual(2);
    }
  });

  it('en espagnol, aucun texte ne reste en français', () => {
    const french = fr.flatMap(({ texts }) => texts);
    es.flatMap(({ texts }) => texts).forEach((text, index) => {
      if (text === 'x') return;
      expect(text, french[index]).not.toBe(french[index]);
      expect(text).not.toMatch(/\b(vente|ventes|cote|aucune|données|prix|jours|pour|une|avec|sans)\b/i);
    });
  });
});
