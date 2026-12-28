/**
 * Contrat des raisons de la cote (#204) : chaque raison, étape ou abstention
 * a un `code` stable et des `params` bruts (nombres, dates ISO, codes pays),
 * jamais une phrase. Un client peut donc la traduire lui-même ; les textes
 * produits par le serveur (`reasons`, `explanation`, `insufficientReason`)
 * restent le repli, dans la langue de la requête et dans le même ordre.
 *
 * Types seulement : `cote.ts` reste sans import d'exécution, le contrat reste
 * importable du site. Ajouter une raison = l'ajouter ici ; renommer un code ou
 * un paramètre casse les clients (test : `reason-codes.spec.ts`).
 */
type Nature = 'ventes-conclues' | 'prix-de-detail' | 'donnees-insuffisantes';
type Level = 'faible' | 'moyen' | 'eleve';
/** Raison sans paramètre. */
type None = Record<string, never>;

export interface ReasonParamsByCode {
  // ── Calcul de la cote (`computeCote`) ──
  'cote.observations': { recues: number; lotsRetenus: number; fenetreJours: number };
  'cote.ecartees': { nonConclues: number; licence: number; horsTaxes: number; sansPrix: number; tropAnciennes: number; futures: number; fenetreJours: number };
  'cote.ventes-distinctes': { lots: number; ventes: number; maisons: number };
  'cote.base': { ventes: number; lots: number; minVentes: number; minLots: number };
  /** Prix payés par l'acheteur, frais inclus, TTC, € pour 75 cl. */
  'cote.prix-nets': { minEur: number; maxEur: number };
  'cote.ponderation': {
    demiVieJours: number; poidsAutreFormat: number; parVente: boolean;
    plusRecente: string; poidsPlusRecente: number; plusAncienne: string; poidsPlusAncienne: number;
  };
  'cote.fourchette': { basEur: number; medianeEur: number; hautEur: number };
  'cote.dispersion': { ratio: number };
  'cote.lieux': { pays: readonly string[]; devises: readonly string[] };
  /** Abstention : moins de lots ou de ventes distinctes que la règle. */
  'cote.insuffisante': { lots: number; ventes: number; minLots: number; minVentes: number; fenetreJours: number; prixEbayEcartes: number };
  'cote.frais-inconnus': { lots: number };
  'cote.confiance': { score: number; niveau: Level };
  'cote.decision': { decision: 'abstention' | 'indicatif' | 'confirmee' };
  /** Cote ramenée au format de la bouteille (#256). */
  'cote.format': { format: string; facteur: number };

  // ── Fiche marché et repère « prix de détail » (`computeExplainableEstimate`) ──
  'fiche.observations': { recues: number };
  'fiche.ignorees': { offresEtAnnonces: number };
  'detail.observations': { recues: number; lots: number; ventes: number; prixDeDetail: number; fenetreJours: number; fenetreJoursParSource: Readonly<Record<string, number>> };
  'detail.ecartes': { sansPrix: number; tropAnciens: number; futurs: number; memeFiche: number; fenetreJours: number; fenetreJoursParSource: Readonly<Record<string, number>> };
  'detail.base': { ventes: number; lots: number; minVentes: number; prixDeDetail: number };
  'detail.prix': { minEur: number; maxEur: number };
  'detail.ponderation': {
    demiVieJours: number; poidsAutreFormat: number;
    plusRecent: string; poidsPlusRecent: number; plusAncien: string; poidsPlusAncien: number;
  };
  'detail.reperes': { lieux: readonly { lieu: string; pays: string | null; prix: number }[] };
  'detail.etranger': { pays: readonly (string | null)[] };
  'detail.insuffisant': { ventes: number; lots: number; minVentes: number; prixDeDetail: number; minPrixDeDetail: number };

  // ── Barème de confiance (`marketConfidence`) ──
  'confiance.volume': { nombre: number; unite: 'ventes' | 'observations'; points: number; max: number };
  'confiance.independance': { sources: number; lieux: number; unite: 'maisons' | 'lieux'; points: number; max: number };
  /** `ageMedianJours` null : aucune observation datée. */
  'confiance.fraicheur': { ageMedianJours: number | null; points: number; max: number };
  /** `motif` : pourquoi la dispersion ne compte pas (`ratio` null). */
  'confiance.dispersion': { ratio: number | null; motif: 'trop-peu' | 'lieu-unique' | null; unite: 'ventes' | 'observations'; points: number; max: number };
  'confiance.nature': { nature: Nature; points: number; max: number };
  'confiance.frais-inconnus': { lots: number; points: number };
  'confiance.plafond': { plafond: number; nature: Nature };

  // ── Confiance d'une bouteille de cave (`computeConfidence`) ──
  'bouteille.comparables': { nombre: number; palier: 'aucun' | 'insuffisant' | 'minimal' | 'bon' | 'solide' };
  'bouteille.sources': { nombre: number };
  'bouteille.fraicheur': { palier: 'moins-2-mois' | 'moins-6-mois' | 'moins-1-an' | 'plus-1-an'; ageMedianJours: number };
  'bouteille.dispersion': { palier: 'tres-homogene' | 'homogene' | 'moderee' | 'dispersee'; ratio: number };
  'bouteille.lecture-etiquette': { confianceOcr: number };
  'bouteille.etat-renseigne': None;
  'bouteille.etat-non-renseigne': None;
  'bouteille.incoherences': { penalite: number };
  'bouteille.suspendue': None;

  // ── Cote d'un scan ──
  'scan.contenance-non-standard': { volumeMl: number };
  'scan.non-identifiee': None;
  'scan.cuvee-a-choisir': { candidats: number };
  'scan.cuvee-a-verifier': None;
  'scan.vin-absent': None;
  /** `mention` : mention de vieillissement qui impose un millésime, sinon null. */
  'scan.millesime-a-saisir': { mention: string | null };
}

export type ReasonCode = keyof ReasonParamsByCode;

/** Une raison codée ; `params` dépend du `code`. */
export type CodedReason = { [C in ReasonCode]: { code: C; params: ReasonParamsByCode[C] } }[ReasonCode];
