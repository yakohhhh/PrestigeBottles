import { REGIONS, type Region } from './regions';
import type { CodedReason } from '../market/reason-codes';

export { REGIONS, type Region };

export const WINE_COLORS = ['Rouge', 'Blanc', 'Rose', 'Effervescent'] as const;
export type WineColor = (typeof WINE_COLORS)[number];

/**
 * Quantité maximale d'une ligne de cave saisie par le membre (#256) : même
 * borne dans le formulaire et dans l'API (la table accepte davantage pour les
 * stocks professionnels à venir).
 */
export const MAX_BOTTLE_QUANTITY = 999;

/**
 * Formats de bouteille, dans l'ordre d'affichage : mêmes codes que le moteur
 * de cote (`BOTTLE_FORMATS`, facteur par rapport à 75 cl).
 */
export const BOTTLE_FORMAT_CODES = [
  'demi-bouteille',
  'bouteille',
  'magnum',
  'double-magnum',
  'jeroboam',
  'rehoboam',
  'mathusalem',
  'imperiale',
] as const;
export type BottleFormatCode = (typeof BOTTLE_FORMAT_CODES)[number];

/** Longueur maximale de l'emplacement en cave saisi par le membre (« Cave, casier B3 »). */
export const MAX_EMPLACEMENT_LENGTH = 120;

// ─── État & provenance (#71) ─────────────────────────────────────────────────

/** Niveau de remplissage (ullage), du meilleur au pire. */
export const ULLAGE_LEVELS = [
  'dans-le-goulot',
  'bas-goulot',
  'haute-epaule',
  'mi-epaule',
  'basse-epaule',
  'sous-epaule',
] as const;
export type UllageLevel = (typeof ULLAGE_LEVELS)[number];

export const LABEL_CONDITIONS = ['parfaite', 'bonne', 'marquee', 'abimee', 'illisible'] as const;
export type LabelCondition = (typeof LABEL_CONDITIONS)[number];

export const CAPSULE_CONDITIONS = ['intacte', 'legerement-marquee', 'corrodee', 'endommagee'] as const;
export type CapsuleCondition = (typeof CAPSULE_CONDITIONS)[number];

export const STORAGE_HISTORIES = [
  'cave-professionnelle',
  'cave-naturelle',
  'armoire-a-vin',
  'domicile-non-controle',
  'inconnu',
] as const;
export type StorageHistory = (typeof STORAGE_HISTORIES)[number];

// ─── Garde & stockage professionnel (#85) ────────────────────────────────────

export const CUSTODY_TYPES = ['domicile', 'entrepot-pro', 'sous-douane'] as const;
export type CustodyType = (typeof CUSTODY_TYPES)[number];

/** Localisation de garde d'une bouteille : à domicile ou en entrepôt partenaire. */
export interface BottleCustody {
  type: CustodyType;
  warehouseId?: string;
  warehouseName?: string;
  since: string;
  /** Vendable sans déplacement physique (stock déjà en entrepôt contrôlé). */
  sellableInPlace: boolean;
  /** Suspension de droits/TVA tant que la bouteille reste sous douane. */
  bondedStorage: boolean;
}

/** Facteurs d'état et de provenance d'une bouteille. Tous optionnels. */
export interface BottleCondition {
  /** Niveau de remplissage. */
  ullage?: UllageLevel;
  /** Caisse bois d'origine (Original Wooden Case). */
  owc?: boolean;
  labelCondition?: LabelCondition;
  capsuleCondition?: CapsuleCondition;
  storageHistory?: StorageHistory;
  /** Température de conservation moyenne connue (°C). */
  storageTemperature?: number;
}
export type QualityTier =
  | 'Grand Cru Classe'
  | 'Grand Cru'
  | 'Premier Cru'
  | '1er Cru'
  | 'Village'
  | 'Regional'
  | 'Inconnu';

/**
 * Moteur qui a lu le texte de l'étiquette : Tesseract (local) ou un modèle
 * Ollama explicitement configuré (`ollama:<modèle>`).
 */
export type ScanEngine = 'tesseract' | 'ppocr' | `ollama:${string}`;

/**
 * Mentions de vieillissement espagnoles lues sur l'étiquette (Ley 24/2003 de
 * la Viña y del Vino). « Joven » et « Roble » ne sont pas des mentions de
 * vieillissement réglementées et n'imposent pas de millésime.
 */
export const AGING_MENTIONS = ['Joven', 'Roble', 'Crianza', 'Reserva', 'Gran Reserva'] as const;
export type AgingMention = (typeof AGING_MENTIONS)[number];

/**
 * Mentions qui imposent l'année de récolte (RD 1363/2011, art. 23 : « crianza »,
 * « reserva », « gran reserva ») : avec elles, « NV » est refusé.
 */
export const VINTAGE_REQUIRING_MENTIONS: readonly AgingMention[] = ['Crianza', 'Reserva', 'Gran Reserva'];

/** La mention impose-t-elle un millésime ? (Joven, Roble : non.) */
export function mentionRequiresVintage(mention: string | null | undefined): boolean {
  return !!mention && (VINTAGE_REQUIRING_MENTIONS as readonly string[]).includes(mention);
}

/**
 * Niveau de l'indication d'origine lue : DOCa (Rioja, Priorat), DO, Vino de
 * Pago (VP), Vino de Calidad (VC), IGP / Vino de la Tierra, AOP (AOC française).
 */
export const ORIGIN_LEVELS = ['DOCa', 'DO', 'VP', 'VC', 'IGP', 'AOP'] as const;
export type OriginLevel = (typeof ORIGIN_LEVELS)[number];

/** Contenance lue sur l'étiquette (ou sur la fiche du code-barres). */
export interface ScanFormat {
  /** Format du moteur de cote (`bouteille`, `magnum`…), null si contenance non standard. */
  format: string | null;
  volumeMl: number;
  source: 'etiquette' | 'code-barres';
}

/**
 * Décision du scan (#209) : `confirmer` (cuvée identifiée, fiche pré-remplie),
 * `corriger` (proposition à vérifier ou cuvée à choisir), `s'abstenir` (rien
 * de fiable : fiche à saisir).
 */
export const SCAN_OUTCOMES = ['confirmer', 'corriger', "s'abstenir"] as const;
export type ScanOutcome = (typeof SCAN_OUTCOMES)[number];

export interface ScanDecision {
  outcome: ScanOutcome;
  /** Raison lisible, affichée et enregistrée avec la bouteille. */
  reason: string;
  /** Code stable de la règle appliquée (mesures, tests). */
  code: string;
  /** Version des seuils de décision (calibrage provisoire, docs/scan.md). */
  thresholdsVersion: string;
}

/** Cuvée candidate du référentiel ; aucune cote avant le choix de l'utilisateur. */
export interface ScanCandidate {
  wineId: string;
  name: string;
  producer: string;
  appellation: string | null;
  region: Region;
  country: string;
  match: 'exacte' | 'approchee' | 'producteur' | 'code-barres';
}

export interface ScanData {
  rawText: string;
  /** Décision du scan et sa raison (#209). */
  decision?: ScanDecision;
  /** Vin du référentiel identifié (slug), null si aucun ou cuvée à choisir. */
  wineId?: string | null;
  /** Producteur reconnu dans le référentiel. */
  producer?: string | null;
  /** Cuvées proposées (producteur multi-cuvées, lecture approchée…). */
  candidates?: ScanCandidate[];
  /** Moteur de lecture du texte ; null si aucun n'a pu lire l'image. */
  engine?: ScanEngine | null;
  /** Mention de vieillissement (Crianza, Reserva, Gran Reserva…). */
  agingMention?: AgingMention | null;
  /** Niveau de l'indication d'origine (DO, DOCa, VP, IGP…). */
  originLevel?: OriginLevel | null;
  /**
   * Millésime illisible alors que l'étiquette impose un vin millésimé
   * (mention de vieillissement) : à saisir, jamais « NV ».
   */
  vintageRequired?: boolean;
  /** Contenance lue ; null si absente (cote pour 75 cl). */
  format?: ScanFormat | null;
  /** Version du vocabulaire d'étiquettes utilisé pour l'analyse. */
  vocabularyVersion?: string;
  confidence: number;
  detectedDomain: string;
  detectedVintage: number | null;
  detectedAppellation: string;
  detectedRegion: Region;
  detectedQuality: QualityTier;
  scannedAt: string;
  /** Code EAN lu sur la photo, s'il y en a un. */
  barcode?: string | null;
  /** Origine de l'identification : code-barres (Open Food Facts) ou lecture de l'étiquette. */
  identifiedBy?: 'code-barres' | 'etiquette';
  /** Nom du produit tel que publié par Open Food Facts. */
  productName?: string | null;
  /** Spiritueux reconnu par le code-barres ou lu sur l'étiquette : hors périmètre du site. */
  outOfScope?: boolean;
}

/**
 * Cote de marché jointe à un scan : issue exclusivement des ventes
 * comparables conclues (MarketValuationService). Sans au moins 3 ventes,
 * `basis` vaut `donnees-insuffisantes` et aucun chiffre n'est fourni.
 */
export interface ScanValuation {
  basis: 'ventes-comparables' | 'donnees-insuffisantes';
  currency: 'EUR';
  estimatedLow: number | null;
  estimatedMid: number | null;
  estimatedHigh: number | null;
  /** Ventes conclues retrouvées pour ce vin et ce millésime. */
  comparablesCount: number;
  sources: string[];
  asOf: string;
  insufficientReason?: string;
  /** Code et paramètres de l'abstention (#204). */
  insufficientReasonCode?: CodedReason;
  /**
   * Format auquel la cote s'applique (`bouteille` par défaut). Les ventes sont
   * ramenées à l'équivalent 75 cl par le moteur, puis multipliées par
   * `formatFactor` : un magnum n'affiche jamais la cote d'une 75 cl.
   */
  format?: string;
  formatFactor?: number;
  /** Format non lu sur l'étiquette : cote donnée pour une bouteille de 75 cl. */
  formatAssumed?: boolean;
  /** Cote non calculée tant que l'utilisateur n'a pas choisi la cuvée ou saisi le millésime. */
  pending?: boolean;
  /** Vin du référentiel auquel la cote se rapporte. */
  wineId?: string;
  /**
   * Décision de la cote (#70), même table que la cave et la fiche marché :
   * `indicatif` (confiance < 70) se lit « à confirmer par une expertise ».
   */
  decision?: 'abstention' | 'indicatif' | 'confirmee';
}

export interface ScanResult {
  scanData: ScanData;
  valuation: ScanValuation;
}

export interface Bottle extends BottleScanRecord {
  id: string;
  /** Propriétaire de la bouteille : la cave est isolée par utilisateur. */
  ownerId: string;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  /**
   * Valeur déclarée par le propriétaire (prix d'achat ou estimation
   * personnelle), 0 si non renseignée. Ce n'est jamais une cote de marché.
   */
  valeurUnitaire: number;
  /** Score 0-100 saisi ; 0 = inconnu. */
  confiance: number;
  /** Score 0-100 saisi ; 0 = inconnu. */
  liquidite: number;
  /** Tendance 12 mois saisie (%) ; 0 = inconnue ou stable. */
  tendance12m: number;
  addedAt: string;
  color?: WineColor;
  /** Code EAN lu au scan : sert à retrouver les prix observés de la bouteille. */
  barcode?: string;
  condition?: BottleCondition;
  custody?: BottleCustody;
  /** Format (absent = bouteille de 75 cl) : la cote est multipliée par son facteur (#256). */
  format?: BottleFormatCode;
  /** Emplacement en cave, texte libre (#256). */
  emplacement?: string;
}

/**
 * Trace du scan enregistrée avec la bouteille (#209), à la création
 * uniquement ; absente pour une saisie manuelle.
 */
export interface BottleScanRecord {
  /** Décision affichée avant l'ajout. */
  scanDecision?: ScanOutcome;
  scanDecisionReason?: string;
  /** Vin du référentiel retenu au scan (slug). */
  scanWineId?: string;
  /** Moteur de lecture du scan (`tesseract`, `ollama:<modèle>`). */
  scanEngine?: string;
  /** L'utilisateur a modifié la proposition du scan avant l'ajout. */
  scanCorrected?: boolean;
}

export interface CreateBottleInput extends BottleScanRecord {
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  valeurUnitaire: number;
  confiance: number;
  liquidite: number;
  tendance12m: number;
  color?: WineColor;
  /** Code EAN lu au scan : sert à retrouver les prix observés de la bouteille. */
  barcode?: string;
  condition?: BottleCondition;
  format?: BottleFormatCode;
  emplacement?: string;
}
