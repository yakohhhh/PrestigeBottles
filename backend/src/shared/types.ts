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

export interface ScanData {
  rawText: string;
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
