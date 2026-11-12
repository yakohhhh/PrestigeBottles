export const REGIONS = [
  'Bordeaux',
  'Bourgogne',
  'Champagne',
  'Rhone',
  'Loire',
  'Alsace',
  'Languedoc',
  'Provence',
  'Autre',
] as const;
export type Region = (typeof REGIONS)[number];

export const WINE_COLORS = ['Rouge', 'Blanc', 'Rose', 'Effervescent'] as const;
export type WineColor = (typeof WINE_COLORS)[number];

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
export type ScanEngine = 'tesseract' | `ollama:${string}`;

/**
 * Mentions de vieillissement espagnoles (Ley 24/2003 de la Viña y del Vino) :
 * un vin qui en porte une est millésimé.
 */
export const AGING_MENTIONS = ['Joven', 'Roble', 'Crianza', 'Reserva', 'Gran Reserva'] as const;
export type AgingMention = (typeof AGING_MENTIONS)[number];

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

export interface ScanData {
  rawText: string;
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
  /** Spiritueux reconnu par le code-barres : hors périmètre du site. */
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
  /**
   * Format auquel la cote s'applique (`bouteille` par défaut). Les ventes sont
   * ramenées à l'équivalent 75 cl par le moteur, puis multipliées par
   * `formatFactor` : un magnum n'affiche jamais la cote d'une 75 cl.
   */
  format?: string;
  formatFactor?: number;
  /** Format non lu sur l'étiquette : cote donnée pour une bouteille de 75 cl. */
  formatAssumed?: boolean;
}

export interface ScanResult {
  scanData: ScanData;
  valuation: ScanValuation;
}

export interface Bottle {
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
}

export interface CreateBottleInput {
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
}
