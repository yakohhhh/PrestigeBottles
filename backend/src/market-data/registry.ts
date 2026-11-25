import { LWIN_ATTRIBUTION, type MarketSourceStatus, type ObservationKind, type SourceAttribution } from './contract';
import { envPresent } from './env';

export type SourceKind =
  | 'maison_encheres'
  | 'bourse'
  | 'agregateur_prix'
  | 'marketplace'
  | 'referentiel'
  | 'notes_critiques'
  | 'change'
  | 'interne';

export type SourceAccess = 'cle_api' | 'oauth' | 'licence' | 'public' | 'import';

export interface SourceDefinition {
  id: string;
  name: string;
  kind: SourceKind;
  access: SourceAccess;
  homepage: string | null;
  requiredEnv: string[];
  produces: ObservationKind[];
  licenseNote: string;
  /**
   * Mention exigée par la licence, affichée avec les données de la source
   * (page Marché, fiche bouteille, mentions légales).
   */
  attribution?: SourceAttribution;
  syncIntervalMinutes: number;
  /** Fiche de légalité (`legalite/fiches.data.ts`) : conditions lues, décision, date de revue. */
  ficheLegalite?: string;
  /**
   * Observations exclues de toute cote (licence de la source, #69) : elles
   * restent affichables comme contexte, jamais comptées comme ventes comparables.
   */
  exclueDesCotes?: boolean;
}

/** Conditions grapeminds (https://grapeminds.eu/terms-publicapi), résumées. */
export const GRAPEMINDS_LICENSE_NOTE =
  "Fiches vins (cépages, description, accords, profil gustatif, fenêtre de dégustation) consultées à la demande pour la bouteille d'un membre connecté. Conditions grapeminds : usage interne, ni stockage ni archivage permanent, ni aspiration, ni enrichissement de bases externes ou entraînement d'IA ; attribution « Données grapeminds » obligatoire. Plan gratuit : 250 appels / mois. Jamais synchronisée.";

/** Sources consultées à la demande : aucune synchronisation possible depuis l'administration. */
export const ON_DEMAND_SOURCE_IDS: readonly string[] = ['open-food-facts', 'grapeminds'];

const AUCTION: ObservationKind[] = ['enchere_frais_inclus', 'enchere_marteau'];

function auctionHouse(id: string, name: string, homepage: string, prefix: string, licenseNote?: string): SourceDefinition {
  return {
    id,
    name,
    kind: 'maison_encheres',
    access: 'licence',
    homepage,
    requiredEnv: [`${prefix}_FEED_URL`, `${prefix}_FEED_TOKEN`],
    produces: AUCTION,
    licenseNote: licenseNote ?? "Résultats d'enchères sur flux licencié ou import au format modèle.",
    syncIntervalMinutes: 1440,
  };
}

/**
 * Miroir TypeScript des lignes `market_sources` posées par les migrations
 * `20261018000200_donnees_marche.sql`, `20261019000100_source_open_prices.sql`,
 * `20261019000500_source_faits_publics.sql` et `20261019000600_source_grapeminds.sql`.
 * Sert quand la base n'est pas configurée (stockage en mémoire, statuts
 * affichés quand même) et pour calculer `configured` depuis l'environnement.
 * Toute nouvelle source s'ajoute aux deux endroits (nouvelle migration).
 */
export const SOURCE_REGISTRY: readonly SourceDefinition[] = [
  {
    id: 'frankfurter-bce',
    name: 'Taux de change BCE (Frankfurter)',
    kind: 'change',
    access: 'public',
    homepage: 'https://frankfurter.dev',
    requiredEnv: [],
    produces: [],
    licenseNote: 'Taux de référence de la Banque centrale européenne, API publique sans clé.',
    syncIntervalMinutes: 720,
  },
  {
    id: 'wikidata',
    name: 'Wikidata (producteurs & maisons)',
    kind: 'referentiel',
    access: 'public',
    homepage: 'https://www.wikidata.org',
    requiredEnv: [],
    produces: [],
    licenseNote: 'Données CC0. Sert uniquement au référentiel producteurs, jamais aux prix.',
    syncIntervalMinutes: 10080,
  },
  {
    id: 'lwin',
    name: 'LWIN — Liv-ex Wine Identification Number',
    kind: 'referentiel',
    access: 'import',
    homepage: 'https://www.liv-ex.com/lwin/',
    requiredEnv: ['LWIN_CSV_URL'],
    produces: [],
    licenseNote:
      'Base LWIN sous licence CC BY 4.0 (page de licence Liv-ex, lien vers creativecommons.org/licenses/by/4.0, lue le 2026-11-12) ; import du fichier CSV officiel, attribution à Liv-ex.',
    attribution: LWIN_ATTRIBUTION,
    syncIntervalMinutes: 10080,
    ficheLegalite: 'lwin',
  },
  {
    id: 'open-food-facts',
    name: 'Open Food Facts (codes-barres)',
    kind: 'referentiel',
    access: 'public',
    homepage: 'https://world.openfoodfacts.org',
    requiredEnv: [],
    produces: [],
    licenseNote: 'Base ODbL ; identification par code-barres lors du scan, pas de prix.',
    syncIntervalMinutes: 10080,
  },
  {
    // Consultation à la demande uniquement (fiche du vin d'une bouteille vue par
    // un membre connecté) : aucun connecteur, jamais synchronisée ni stockée.
    id: 'grapeminds',
    name: 'grapeminds (fiches vins)',
    kind: 'referentiel',
    access: 'cle_api',
    homepage: 'https://grapeminds.eu/wine-api',
    requiredEnv: ['GRAPEMINDS_API_KEY'],
    produces: [],
    licenseNote: GRAPEMINDS_LICENSE_NOTE,
    syncIntervalMinutes: 43200,
  },
  {
    id: 'global-wine-score',
    name: 'GlobalWineScore',
    kind: 'notes_critiques',
    access: 'cle_api',
    homepage: 'https://www.globalwinescore.com',
    requiredEnv: ['GLOBAL_WINE_SCORE_TOKEN'],
    produces: [],
    licenseNote: "Agrégat de notes critiques ; jeton API et plan d'usage requis.",
    syncIntervalMinutes: 10080,
  },
  {
    id: 'wine-searcher',
    name: 'Wine-Searcher',
    kind: 'agregateur_prix',
    access: 'cle_api',
    homepage: 'https://www.wine-searcher.com/trade/ws-api',
    requiredEnv: ['WINE_SEARCHER_API_KEY'],
    produces: ['prix_marchand'],
    licenseNote: 'Prix marchands (moyenne/min/max) : contexte de marché, pas des ventes conclues. Clé API commerciale.',
    syncIntervalMinutes: 1440,
  },
  {
    id: 'open-prices',
    name: 'Open Prices (Open Food Facts)',
    kind: 'agregateur_prix',
    access: 'public',
    homepage: 'https://prices.openfoodfacts.org',
    requiredEnv: [],
    produces: ['prix_marchand'],
    licenseNote:
      'Prix relevés en rayon et sur tickets par les contributeurs (base ODbL, API publique sans clé) : contexte marchand, jamais une vente conclue.',
    syncIntervalMinutes: 720,
  },
  {
    id: 'liv-ex',
    name: 'Liv-ex',
    kind: 'bourse',
    access: 'cle_api',
    homepage: 'https://www.liv-ex.com',
    requiredEnv: ['LIVEX_CLIENT_KEY', 'LIVEX_CLIENT_SECRET'],
    produces: ['transaction_bourse', 'offre_bourse', 'demande_bourse'],
    licenseNote: 'Données professionnelles sous licence (Price Data API). Adhésion et contrat requis.',
    syncIntervalMinutes: 1440,
  },
  {
    id: 'ebay',
    name: 'eBay (annonces & ventes)',
    kind: 'marketplace',
    access: 'oauth',
    homepage: 'https://developer.ebay.com',
    requiredEnv: ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET'],
    produces: ['annonce_marketplace', 'vente_marketplace'],
    licenseNote:
      "Browse API (annonces actives) ; Marketplace Insights (ventes conclues) sur accès accordé par eBay. Exclu des cotes : la licence API interdit d'« use eBay Content, either alone or in combination with third-party information, to suggest or model prices for items listed on eBay Site » (API License Agreement, section 9, lue le 2026-11-12).",
    syncIntervalMinutes: 360,
    ficheLegalite: 'ebay',
    exclueDesCotes: true,
  },
  {
    ...auctionHouse(
      'idealwine',
      'iDealwine',
      'https://www.idealwine.com',
      'IDEALWINE',
      'Aucune API publique ; flux uniquement sur accord écrit (CGU, art. XVI bis : base de prix ou outil de valorisation interdits sans accord ; réserve TDM).',
    ),
    ficheLegalite: 'idealwine',
  },
  auctionHouse('sothebys', "Sotheby's Wine", 'https://www.sothebys.com/en/departments/wine', 'SOTHEBYS'),
  auctionHouse('christies', "Christie's Wine & Spirits", 'https://www.christies.com/en/departments/wine-and-spirits', 'CHRISTIES'),
  auctionHouse('acker', 'Acker Wines', 'https://www.ackerwines.com', 'ACKER'),
  auctionHouse('zachys', 'Zachys', 'https://www.zachys.com', 'ZACHYS'),
  auctionHouse('hart-davis-hart', 'Hart Davis Hart', 'https://www.hdhwine.com', 'HDH'),
  auctionHouse('bonhams', 'Bonhams', 'https://www.bonhams.com', 'BONHAMS'),
  auctionHouse('baghera', 'Baghera/wines', 'https://www.bagherawines.com', 'BAGHERA'),
  auctionHouse(
    'drouot',
    'Drouot / Interenchères (ventes de vins)',
    'https://www.drouot.com',
    'DROUOT',
    'Résultats des études de commissaires-priseurs sur flux licencié ou import au format modèle.',
  ),
  auctionHouse(
    'winebid',
    'WineBid',
    'https://www.winebid.com',
    'WINEBID',
    "Résultats d'enchères en ligne sur flux licencié ou import au format modèle.",
  ),
  {
    id: 'faits-publics',
    name: 'Faits publics sourcés (résultats et prix publiés)',
    kind: 'interne',
    access: 'public',
    homepage: null,
    requiredEnv: [],
    produces: ['enchere_frais_inclus', 'enchere_marteau', 'transaction_bourse', 'prix_marchand'],
    licenseNote:
      "Faits publiés relevés par des agents de recherche puis relus, chacun avec sa page source : résultats annoncés par les maisons de ventes ou la presse, prix publics des monopoles d'État. Le jeu ne garde que les lignes des sites dont la fiche de légalité est « autorisé » et valide le jour de la synchronisation (legalite/fiches.data.ts ; fiche relue par un agent seul : provisoire, jusqu'au 2026-12-31) ; une ligne qui en sort reste en base, exclue des cotes à la synchronisation suivante (excluded, motif « retirée du jeu de données de la source »). Aucun texte ni image reproduits, quelques lots par vente ; retrait sur demande d'un ayant droit.",
    syncIntervalMinutes: 1440,
  },
  {
    id: 'import-manuel',
    name: 'Import CSV / JSON (format modèle)',
    kind: 'interne',
    access: 'import',
    homepage: null,
    requiredEnv: [],
    produces: ['enchere_marteau', 'enchere_frais_inclus', 'transaction_bourse', 'prix_marchand', 'annonce_marketplace', 'vente_marketplace'],
    licenseNote: "Import administrateur de données dont les droits d'usage sont établis (gabarit docs/templates).",
    syncIntervalMinutes: 43200,
  },
  {
    id: 'prestige-bottles',
    name: 'Ventes Prestige Bottles',
    kind: 'interne',
    access: 'public',
    homepage: null,
    requiredEnv: [],
    produces: ['vente_plateforme'],
    licenseNote: 'Ventes conclues sur la plateforme ; droits définis par les CGV.',
    syncIntervalMinutes: 60,
  },
];

const BY_ID = new Map(SOURCE_REGISTRY.map((source) => [source.id, source]));

export function sourceDefinition(id: string): SourceDefinition | undefined {
  return BY_ID.get(id);
}

/** Sources dont la licence exige une mention affichée avec leurs données. */
export function sourceAttributions(): { id: string; attribution: SourceAttribution }[] {
  return SOURCE_REGISTRY.flatMap((source) => (source.attribution ? [{ id: source.id, attribution: source.attribution }] : []));
}

export function sourceName(id: string): string {
  return BY_ID.get(id)?.name ?? id;
}

/** Variables attendues absentes de l'environnement (noms seulement). */
export function missingEnv(requiredEnv: readonly string[]): string[] {
  return requiredEnv.filter((name) => !envPresent(name));
}

export function isEnvConfigured(requiredEnv: readonly string[]): boolean {
  return missingEnv(requiredEnv).length === 0;
}

/** Sources dans lesquelles un administrateur peut importer un fichier au format modèle. */
export function importableSourceIds(): string[] {
  return SOURCE_REGISTRY.filter((source) => source.access === 'import' && source.id !== 'lwin')
    .concat(SOURCE_REGISTRY.filter((source) => source.access === 'licence'))
    .map((source) => source.id);
}

/** Statut affichable d'une source sans base de données (jamais synchronisée). */
export function staticSourceStatus(source: SourceDefinition): MarketSourceStatus {
  return {
    id: source.id,
    name: source.name,
    kind: source.kind,
    access: source.access,
    homepage: source.homepage,
    licenseNote: source.licenseNote,
    attribution: source.attribution ?? null,
    requiredEnv: [...source.requiredEnv],
    configured: isEnvConfigured(source.requiredEnv),
    enabled: true,
    lastSyncAt: null,
    lastStatus: null,
    lastError: null,
    observationsCount: 0,
  };
}
