import type { AgingMention, OriginLevel } from '../shared/types';

/**
 * Vocabulaire des étiquettes espagnoles (#208), versionné : toute
 * modification change `SPANISH_VOCABULARY_VERSION`, renvoyée avec chaque scan
 * (`scanData.vocabularyVersion`) pour relier un résultat au vocabulaire qui
 * l'a produit. Les motifs s'appliquent au texte normalisé
 * (`normalizeLabelText` : minuscules, sans accents ni ponctuation).
 */
export const SPANISH_VOCABULARY_VERSION = 'es-2026-11-12';

/**
 * Mentions légales et génériques qui ne nomment jamais le producteur ni la
 * cuvée : « Contiene sulfitos », « Embotellado por / en la propiedad »,
 * « Producto de España », la mention « Denominación de Origen » prise comme
 * texte légal, le degré, le numéro d'embouteilleur…
 */
export const SPANISH_LEGAL_MENTIONS: readonly RegExp[] = [
  /\bcontiene (sulfitos|anhidrido sulfuroso)\b/,
  /\bsulfitos\b/,
  /\bembotellad[oa]s? (por|en|para)\b/,
  /\bembotellado en (la )?(propiedad|origen|bodega)\b/,
  /\belaborad[oa]s? (y embotellad[oa]s? )?(por|en)\b/,
  /\bproduct[oe] (de|of) espana\b/,
  /\bproducido (en|por)\b/,
  /\bhecho en espana\b/,
  /\bdenominacion de origen\b/,
  /\bdenominacio d origen\b/,
  /\bconsejo regulador\b/,
  /\bindicacion geografica\b/,
  /\bvino de la tierra\b/,
  /\bvino de pago\b/,
  /\bvino (tinto|blanco|rosado)\b/,
  /\b(r e|reg emb|registro embotellador)\b/,
  /\bno apto\b/,
  /\bmujeres embarazadas\b/,
  /\balc\b/,
];

/** Mots-clés de producteur espagnols (et catalans) : « Bodegas y Viñedos Alión », « Celler… ». */
export const SPANISH_PRODUCER_KEYWORDS: readonly string[] = [
  'bodegas',
  'bodega',
  'celler',
  'cellers',
  'finca',
  'pago',
  'vinedos',
  'castillo',
  'senorio',
  'dominio',
  'heredad',
  'marques',
  'vina',
];

/** Conjonctions d'un nom de producteur : « Bodegas y Viñedos », « Clos i Terrasses ». */
export const SPANISH_NAME_JOINERS: readonly string[] = ['y', 'i'];

/**
 * Mentions de vieillissement (Ley 24/2003 de la Viña y del Vino, art. 3),
 * de la plus longue à la plus courte. « Reserva Especial » est un nom de
 * cuvée (Vega Sicilia), pas une mention : exclue.
 */
export const AGING_PATTERNS: readonly [RegExp, AgingMention][] = [
  [/\bgran reserva\b/, 'Gran Reserva'],
  [/\breserva\b(?! especial)/, 'Reserva'],
  [/\bcrianza\b/, 'Crianza'],
  [/\broble\b/, 'Roble'],
  [/\bjoven\b/, 'Joven'],
];

/**
 * Mentions d'origine explicites, de la plus précise à la plus générale.
 * DOQ (catalan) est la Denominació d'Origen Qualificada, soit la DOCa.
 */
export const ORIGIN_LEVEL_PATTERNS: readonly [RegExp, OriginLevel][] = [
  [/\bdenominacion de origen calificada\b|\bdenominacio d origen qualificada\b|\bd ?o ?ca\b|\bd ?o ?q\b/, 'DOCa'],
  [/\bvino de pago\b|\bdo pago\b|\bdenominacion de origen protegida pago\b/, 'VP'],
  [/\bvino de calidad (de|con indicacion)\b|\bv ?c ?i ?g\b/, 'VC'],
  [/\bvino de la tierra\b|\bindicacion geografica protegida\b|\bindication geographique protegee\b|\bigp\b|\bvin de pays\b/, 'IGP'],
  [/\bdenominacion de origen\b|\bdenominacio d origen\b|\bd ?o ?p\b|\bd o\b/, 'DO'],
  [/\bappellation .{0,40}(controlee|protegee)\b|\baop\b|\baoc\b/, 'AOP'],
];

export interface SpanishDenomination {
  name: string;
  level: OriginLevel;
}

/**
 * Appellations espagnoles reconnues sur l'étiquette (appellations
 * officielles, faits publics). Rioja et Priorat sont les deux DOCa ; Cava est
 * une DO ; Castilla y León est un Vino de la Tierra (IGP).
 */
export const SPANISH_DENOMINATIONS: readonly SpanishDenomination[] = [
  { name: 'Rioja', level: 'DOCa' },
  { name: 'Priorat', level: 'DOCa' },
  { name: 'Ribera del Duero', level: 'DO' },
  { name: 'Toro', level: 'DO' },
  { name: 'Rueda', level: 'DO' },
  { name: 'Cava', level: 'DO' },
  { name: 'Rías Baixas', level: 'DO' },
  { name: 'Bierzo', level: 'DO' },
  { name: 'Penedès', level: 'DO' },
  { name: 'Montsant', level: 'DO' },
  { name: 'Jerez-Xérès-Sherry', level: 'DO' },
  { name: 'Navarra', level: 'DO' },
  { name: 'Somontano', level: 'DO' },
  { name: 'Jumilla', level: 'DO' },
  { name: 'Valdeorras', level: 'DO' },
  { name: 'Ribeiro', level: 'DO' },
  { name: 'La Mancha', level: 'DO' },
  { name: 'Valdepeñas', level: 'DO' },
  { name: 'Alicante', level: 'DO' },
  { name: 'Yecla', level: 'DO' },
  { name: 'Calatayud', level: 'DO' },
  { name: 'Campo de Borja', level: 'DO' },
  { name: 'Cariñena', level: 'DO' },
  { name: 'Utiel-Requena', level: 'DO' },
  { name: 'Empordà', level: 'DO' },
  { name: 'Costers del Segre', level: 'DO' },
  { name: 'Terra Alta', level: 'DO' },
  { name: 'Cigales', level: 'DO' },
  { name: 'Montilla-Moriles', level: 'DO' },
  { name: 'Binissalem', level: 'DO' },
  { name: 'Castilla y León', level: 'IGP' },
];

/**
 * Ancres du millésime : l'année qui suit « Cosecha », « Añada », « Vendimia »
 * (ou « Collita », « Millésime », « Vintage », « Récolte ») est le millésime.
 */
export const VINTAGE_ANCHORS = /\b(cosecha|anada|vendimia|collita|millesime|vintage|recolte)\b\s*(?:de\s+)?((?:19|20)\d{2})\b/;

/**
 * Années qui ne sont jamais un millésime : fondation de la maison
 * (« FUNDADA EN 1970 », « desde 1890 », « depuis », « since », « est. »).
 */
export const NON_VINTAGE_YEAR =
  /\b(fundad[ao]s?|fundacion|desde|since|depuis|fonde[e]?|founded|established|est|anno|dal)\b\s*(?:en|in|el|en el ano|ano)?\s*((?:18|19|20)\d{2})\b/g;
