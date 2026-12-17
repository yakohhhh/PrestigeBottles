import { agingMentionOf, type AgingMention } from '../market-data/aging-mention';
import {
  REFERENTIEL_APPELLATIONS,
  REFERENTIEL_WINES,
  type ReferentielAppellation,
  type ReferentielWine,
} from '../market-data/referentiel.data';
import { Bottle } from '../shared/types';
import { regionCountry, regionLabel, type Region } from '../shared/regions';
import { APPELLATIONS, KNOWN_DOMAINS, WEAK_VINTAGES } from '../shared/wine-database';
import { normalizeWineName } from './wine-name';
import { lang, say } from '../common/lang';

export type AuthenticitySeverity = 'critique' | 'avertissement';
export type AuthenticityVerdict = 'ok' | 'a-verifier' | 'suspect';

/**
 * Origine d'une règle (#73) : texte réglementaire (avec l'URL et la clause
 * lues), référentiel des vins, règle interne du produit (seuil choisi par
 * l'équipe, dit comme tel) ou contrôle logique (calendrier).
 */
export type RuleSourceKind = 'reglementaire' | 'referentiel' | 'interne' | 'logique';

export interface RuleSource {
  kind: RuleSourceKind;
  /** Référence lisible : texte, article, fichier du dépôt. */
  label: string;
  url?: string;
  /** Clause citée (langue d'origine), quand la règle vient d'un texte. */
  clause?: string;
}

export interface AuthenticityFlag {
  code: string;
  severity: AuthenticitySeverity;
  message: string;
  /** Chaque signal cite sa source : aucune règle sans origine. */
  source: RuleSource;
}

export interface AuthenticityResult {
  verdict: AuthenticityVerdict;
  /** 0 (aucun signal) à 100 (incohérences majeures). */
  riskScore: number;
  flags: AuthenticityFlag[];
}

export interface AuthenticityOptions {
  /** Date de lecture (défaut : maintenant) ; les contrôles de millésime en dépendent. */
  now?: Date;
}

/**
 * Mentions de vieillissement soumises à une durée minimale d'élevage et à
 * l'indication du millésime (RD 1363/2011, art. 23) ; « joven » et « roble »
 * n'en ont pas.
 */
export type RegulatedAgingMention = Extract<AgingMention, 'crianza' | 'reserva' | 'gran_reserva'>;
type AgingColor = 'tinto' | 'blanco_rosado';

export interface AgingRule {
  /** Appellation du référentiel (nom exact). */
  appellation: string;
  /** Vieillissement minimal total, en mois, par mention et par couleur. */
  minMonths: Record<RegulatedAgingMention, Record<AgingColor, number>>;
  /** Début de cómputo le plus précoce : 1er octobre de l'année de vendange. */
  earliestStart: { month: number; day: number; sourced: boolean };
  source: RuleSource;
}

const CRITICAL_WEIGHT = 40;
const WARNING_WEIGHT = 15;

const REFERENTIEL_SOURCE: RuleSource = {
  kind: 'referentiel',
  label: 'Référentiel des vins (backend/src/market-data/referentiel.data.ts, seed supabase/seed/referentiel.sql)',
};
const CALENDAR_SOURCE: RuleSource = {
  kind: 'logique',
  label: "Contrôle logique : un millésime ne peut pas être postérieur à l'année de lecture",
};
const PIPELINE_1800_SOURCE: RuleSource = {
  kind: 'interne',
  label: 'Règle du pipeline : millésimes antérieurs à 1800 refusés (scripts/faits-publics/regles.mjs, normalizeCandidate)',
};
const PRE_1900_SOURCE: RuleSource = {
  kind: 'interne',
  label: "Seuil interne : bouteille antérieure à 1900, expertise recommandée (pas une incohérence ; aucune source externe)",
};
const KNOWN_DOMAINS_SOURCE: RuleSource = {
  kind: 'interne',
  label: 'Table interne KNOWN_DOMAINS / APPELLATIONS (backend/src/shared/wine-database.ts), vins absents du référentiel',
};
const WEAK_VINTAGES_SOURCE: RuleSource = {
  kind: 'interne',
  label: 'Liste interne WEAK_VINTAGES (backend/src/shared/wine-database.ts), non sourcée : signal de prix, pas un faux connu',
};
const PRICE_SOURCE: RuleSource = {
  kind: 'interne',
  label: 'Seuils internes : valeur déclarée ≥ 3× ou ≤ 0,25× la médiane des ventes comparables (moteur de cote)',
};
/** RD 1363/2011, art. 23 : année de récolte obligatoire avec crianza, reserva, gran reserva (DOP). */
const RD_1363_ART_23: RuleSource = {
  kind: 'reglementaire',
  label: 'Real Decreto 1363/2011, art. 23 (BOE-A-2011-17174)',
  url: 'https://www.boe.es/eli/es/rd/2011/10/07/1363/con',
  clause:
    'será obligatoria la indicación del año de la cosecha en el etiquetado de los vinos […] con denominación de origen protegida, acompañando a los términos tradicionales «crianza», «reserva» o «gran reserva».',
};

/**
 * Vieillissement minimal par mention, tiré des cahiers des charges (pliegos de
 * condiciones) lus le 2026-11-12. Les autres DO espagnoles du référentiel
 * (Priorat, Toro, Castilla y León) ne sont pas encore couvertes : aucun
 * contrôle plutôt qu'une durée non vérifiée.
 */
export const AGING_RULES: readonly AgingRule[] = [
  {
    appellation: 'Rioja',
    minMonths: {
      crianza: { tinto: 24, blanco_rosado: 18 },
      reserva: { tinto: 36, blanco_rosado: 24 },
      gran_reserva: { tinto: 60, blanco_rosado: 48 },
    },
    // Le pliego renvoie le début du cómputo aux accords du Consejo Regulador :
    // on retient au plus tôt le 1er octobre de l'année de vendange (hypothèse
    // prudente, alignée sur Ribera del Duero ; date exacte à vérifier).
    earliestStart: { month: 10, day: 1, sourced: false },
    source: {
      kind: 'reglementaire',
      label: 'Pliego de condiciones DOCa Rioja (PDO-ES-A0117, version en vigueur publiée par le Consejo Regulador, modifications jusqu’à AM10), § 3 c) Crianza y envejecimiento',
      url: 'https://riojawine.com/wp-content/uploads/2023/07/pliego-de-condiciones-de-la-doca-rioja-en-vigor.pdf',
      clause:
        'Vinos tintos: Envejecimiento en barrica de roble y botella durante un período total de sesenta meses, como mínimo, con una duración mínima de crianza en barrica de roble de veinticuatro meses seguida y complementada con un envejecimiento mínimo en botella de veinticuatro meses.',
    },
  },
  {
    appellation: 'Ribera del Duero',
    minMonths: {
      crianza: { tinto: 24, blanco_rosado: 18 },
      reserva: { tinto: 36, blanco_rosado: 24 },
      gran_reserva: { tinto: 60, blanco_rosado: 48 },
    },
    earliestStart: { month: 10, day: 1, sourced: true },
    source: {
      kind: 'reglementaire',
      label: 'Pliego de condiciones DOP Ribera del Duero (PDO-ES-A0626, DOUE 06/03/2020), b.2) Condiciones de envejecimiento, 1 à 3 et 6',
      url: 'https://www.riberadelduero.es/sites/default/files/2020-12/PLIEGO%20DE%20CONDICIONES%20DOP%20RIBERA%20DEL%20DUERO_DOUE%2006-03-20.pdf',
      clause:
        'deberán someterse a un período mínimo de envejecimiento de sesenta meses de los que, al menos veinticuatro, habrán permanecido en barricas de madera de roble […] no podrá contabilizarse, en ningún caso, antes del 1 de octubre del año de la vendimia.',
    },
  },
];

const MENTION_LABEL: Record<RegulatedAgingMention, string> = { crianza: 'Crianza', reserva: 'Reserva', gran_reserva: 'Gran Reserva' };

/**
 * Mention de vieillissement réglementée lue dans le nom, par le même lecteur
 * que l'appariement (`agingMentionOf` : « Gr. Rva », « Rva », « Reserva
 * Especial » nom de cuvée, « Gran Reserva Especial » Gran Reserva) ; « joven »
 * et « roble », sans règle d'élevage, valent null.
 */
export function regulatedAgingMention(name: string): RegulatedAgingMention | null {
  const mention = agingMentionOf(name);
  return mention === 'crianza' || mention === 'reserva' || mention === 'gran_reserva' ? mention : null;
}

/** Préfixes et suffixes de désignation ignorés pour comparer deux appellations. */
const DESIGNATION = /\b(aoc|aop|igp|igt|doc|docg|doca|doq|dop|do|ava|vino de la tierra|vdlt|denominacion de origen( calificada)?)\b/g;
const bareAppellation = (value: string) => normalizeWineName(value).replace(DESIGNATION, ' ').replace(/\s+/g, ' ').trim();

interface WineCandidate {
  wine: ReferentielWine;
  label: string;
  exact: boolean;
}

const WINE_LABELS: readonly { wine: ReferentielWine; label: string; fullName: boolean }[] = REFERENTIEL_WINES.flatMap((wine) => [
  { wine, label: normalizeWineName(wine.name), fullName: true },
  ...wine.aliases.map((alias) => ({ wine, label: normalizeWineName(alias), fullName: false })),
]).filter((entry) => entry.label.length > 0);

/**
 * Vin du référentiel désigné par un nom libre : nom ou alias identique, sinon
 * le plus long nom (ou alias d'au moins deux mots) contenu dans le libellé.
 * « Vega Sicilia Único Reserva Especial » désigne la Reserva Especial, pas
 * l'Único ; un alias d'un seul mot (« Unico », « Grange ») ne rapproche rien
 * par inclusion.
 */
export function matchReferentielWine(name: string): ReferentielWine | null {
  const wanted = normalizeWineName(name);
  if (!wanted) return null;
  const candidates: WineCandidate[] = [];
  for (const entry of WINE_LABELS) {
    if (entry.label === wanted) candidates.push({ wine: entry.wine, label: entry.label, exact: true });
    else if ((entry.fullName || entry.label.includes(' ')) && ` ${wanted} `.includes(` ${entry.label} `)) {
      candidates.push({ wine: entry.wine, label: entry.label, exact: false });
    }
  }
  if (candidates.length === 0) return null;
  const exact = candidates.filter((candidate) => candidate.exact);
  const pool = exact.length ? exact : candidates;
  const longest = Math.max(...pool.map((candidate) => candidate.label.length));
  const best = new Set(pool.filter((candidate) => candidate.label.length === longest).map((candidate) => candidate.wine));
  return best.size === 1 ? [...best][0] : null;
}

/**
 * Région d'une bouteille saisie à la main, déduite du référentiel (#256) :
 * vin reconnu, sinon domaine connu, sinon appellation citée (dans le champ
 * appellation, puis dans le nom). Mêmes tables que le contrôle de cohérence
 * ci-dessous : une région déduite ne déclenche jamais « région incohérente ».
 * null : rien de reconnu, le membre choisit la région (jamais « Autre » par défaut).
 */
export function deduceRegion(nom: string, appellation = ''): { region: Region; source: 'vin' | 'domaine' | 'appellation' } | null {
  const wine = matchReferentielWine(nom);
  if (wine) return { region: wine.region, source: 'vin' };
  const normalized = normalizeWineName(nom);
  if (normalized) {
    const domain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => normalizeWineName(name) === normalized || normalized.includes(normalizeWineName(name)),
    );
    if (domain) return { region: domain[1].region, source: 'domaine' };
  }
  const named = (appellation.trim() ? matchReferentielAppellation(appellation) : null) ?? matchReferentielAppellation(nom);
  return named ? { region: named.region, source: 'appellation' } : null;
}

const APPELLATION_BY_NAME = new Map(REFERENTIEL_APPELLATIONS.map((appellation) => [appellation.name, appellation]));

/** Appellation du référentiel citée par un libellé libre (« DO Ribera del Duero », « Rioja DOCa »). */
export function matchReferentielAppellation(value: string): ReferentielAppellation | null {
  const wanted = bareAppellation(value);
  if (!wanted) return null;
  const hits = REFERENTIEL_APPELLATIONS.filter((appellation) => {
    const bare = bareAppellation(appellation.name);
    return bare === wanted || ` ${wanted} `.includes(` ${bare} `);
  });
  if (hits.length === 0) return null;
  return hits.reduce((best, hit) => (bareAppellation(hit.name).length > bareAppellation(best.name).length ? hit : best));
}

/** Désignations espagnoles de DO, aires distinctes l'une de l'autre (un Vino de la Tierra peut les englober). */
const SPANISH_DO = new Set(['DO', 'DOCa', 'DOQ']);

/**
 * Deux appellations sont incompatibles pour un vin quand le pays diffère, la
 * région française diffère, ou, en Espagne, quand ce sont deux DO distinctes
 * (Ribera del Duero / Rioja). Le référentiel ne décrit pas l'emboîtement des
 * aires ailleurs (Oakville dans Napa Valley, Barossa Valley dans South
 * Australia, Vosne-Romanée autour de La Tâche) : pas d'alerte à l'intérieur
 * d'une même région française ou d'un même pays hors Espagne.
 *
 * En Espagne, la règle porte sur les désignations et non sur les régions
 * (#197) : un Vino de la Tierra (région `CastillaYLeon`) peut englober une DO
 * d'une autre région (`RiberaDelDuero`) sans incohérence.
 */
function appellationsConflict(claimed: ReferentielAppellation, expected: ReferentielAppellation): boolean {
  if (claimed.name === expected.name) return false;
  const a = bareAppellation(claimed.name);
  const b = bareAppellation(expected.name);
  if (a.includes(b) || b.includes(a)) return false;
  if (claimed.country !== expected.country) return true;
  if (claimed.country === 'ES') return SPANISH_DO.has(claimed.designation ?? '') && SPANISH_DO.has(expected.designation ?? '');
  if (claimed.region !== 'Autre' || expected.region !== 'Autre') return claimed.region !== expected.region;
  return false;
}

/**
 * Bouteille hors référentiel qui peut porter une mention espagnole : région
 * espagnole (#197), ou « Autre » pour une saisie antérieure au reclassement
 * des vins espagnols (20261117000200) ou d'un autre pays (règle inchangée).
 */
const mayBeSpanish = (region: Bottle['region']) => regionCountry(region) === 'ES' || region === 'Autre';

function wineColor(bottle: Pick<Bottle, 'color'>, wine: ReferentielWine | null): AgingColor | null {
  if (wine) return wine.wineType === 'vin_rouge' ? 'tinto' : 'blanco_rosado';
  if (bottle.color === 'Rouge') return 'tinto';
  if (bottle.color === 'Blanc' || bottle.color === 'Rose') return 'blanco_rosado';
  return null;
}

/** Date la plus précoce à laquelle un vin portant la mention peut être commercialisé. */
export function earliestReleaseDate(rule: AgingRule, vintage: number, months: number): Date {
  return new Date(Date.UTC(vintage, rule.earliestStart.month - 1 + months, rule.earliestStart.day));
}

/** Hors référentiel, seules les régions d'effervescents (Champagne, Cava depuis #197) disent le type. */
const isSparkling = (wine: ReferentielWine | null, region: Bottle['region']) =>
  wine ? wine.wineType === 'champagne' || wine.wineType === 'vin_effervescent' : region === 'Champagne' || region === 'Cava';

/**
 * Règles de cohérence et signaux de risque (#73). Déterministe et explicable :
 * chaque signal porte un code, une sévérité, un message et sa source. Le
 * verdict `suspect` suspend la valorisation (pas de valeur « en dur » pour une
 * bouteille incohérente) et pénalise le score de confiance (#70).
 *
 * Les vins du référentiel sont contrôlés à partir de lui (NV autorisé,
 * région, appellation) ; les autres, par la table interne `KNOWN_DOMAINS`.
 */
export function checkAuthenticity(
  bottle: Pick<Bottle, 'nom' | 'appellation' | 'region' | 'millesime' | 'valeurUnitaire'> & Partial<Pick<Bottle, 'color'>>,
  marketMidEur?: number | null,
  options: AuthenticityOptions = {},
): AuthenticityResult {
  const flags: AuthenticityFlag[] = [];
  const region = (value: string) => regionLabel(value, lang());
  const now = options.now ?? new Date();
  const currentYear = now.getUTCFullYear();
  const wine = matchReferentielWine(bottle.nom);
  const mention = regulatedAgingMention(bottle.nom);

  // ── Millésime ──────────────────────────────────────────────────────────────
  const vintage = Number(bottle.millesime);
  if (bottle.millesime !== 'NV') {
    if (!Number.isInteger(vintage)) {
      flags.push({
        code: 'millesime-illisible',
        severity: 'critique',
        message: say(`Millésime "${bottle.millesime}" invalide`, `Añada "${bottle.millesime}" no válida`),
        source: CALENDAR_SOURCE,
      });
    } else {
      if (vintage > currentYear) {
        flags.push({
          code: 'millesime-futur',
          severity: 'critique',
          message: say(`Millésime ${vintage} postérieur à l'année en cours (${currentYear})`, `Añada ${vintage} posterior al año en curso (${currentYear})`),
          source: CALENDAR_SOURCE,
        });
      }
      if (vintage < 1900 && vintage >= 1800) {
        flags.push({
          code: 'millesime-improbable',
          severity: 'avertissement',
          message: say(`Millésime ${vintage} extrêmement rare : à authentifier par un expert`, `Añada ${vintage} extremadamente rara: debe autenticarla un experto`),
          source: PRE_1900_SOURCE,
        });
      }
      if (vintage < 1800) {
        flags.push({
          code: 'millesime-impossible',
          severity: 'critique',
          message: say(`Millésime ${vintage} impossible pour une bouteille commercialisable`, `Añada ${vintage} imposible para una botella comercializable`),
          source: PIPELINE_1800_SOURCE,
        });
      }
    }
  } else if (mention && (wine ? wine.country === 'ES' : mayBeSpanish(bottle.region)) && !wine?.nvAllowed) {
    flags.push({
      code: 'nv-avec-mention',
      severity: 'avertissement',
      message: say(
        `Mention « ${MENTION_LABEL[mention]} » sans millésime : l'année de récolte est obligatoire avec cette mention`,
        `Mención «${MENTION_LABEL[mention]}» sin añada: el año de cosecha es obligatorio con esta mención`,
      ),
      source: RD_1363_ART_23,
    });
  } else if (!isSparkling(wine, bottle.region) && !wine?.nvAllowed) {
    flags.push({
      code: 'nv-non-reference',
      severity: 'avertissement',
      message: wine
        ? say(`${wine.name} n'est pas une cuvée sans millésime d'après le référentiel : NV à vérifier`, `${wine.name} no es una cuvée sin añada según el catálogo de referencias: NV por verificar`)
        : say('Absence de millésime (NV) non attestée par le référentiel pour ce vin tranquille : à vérifier', 'Ausencia de añada (NV) no atestiguada por el catálogo de referencias para este vino tranquilo: por verificar'),
      source: REFERENTIEL_SOURCE,
    });
  }

  // ── Vieillissement minimal par mention (DO espagnoles) ────────────────────
  if (mention && Number.isInteger(vintage) && vintage <= currentYear) {
    const appellationName = wine?.appellation ?? matchReferentielAppellation(bottle.appellation)?.name ?? null;
    const rule = AGING_RULES.find((candidate) => candidate.appellation === appellationName);
    const color = wineColor(bottle, wine);
    if (rule) {
      // Couleur inconnue : la durée la plus courte, pour ne pas alerter à tort.
      const months = color ? rule.minMonths[mention][color] : Math.min(...Object.values(rule.minMonths[mention]));
      const earliest = earliestReleaseDate(rule, vintage, months);
      if (now.getTime() < earliest.getTime()) {
        flags.push({
          code: 'millesime-trop-recent-pour-mention',
          severity: 'critique',
          message: say(
            `${MENTION_LABEL[mention]} ${rule.appellation} ${vintage} : ${months} mois de vieillissement minimum, pas avant le ${earliest.toISOString().slice(0, 10)}`,
            `${MENTION_LABEL[mention]} ${rule.appellation} ${vintage}: ${months} meses de envejecimiento mínimo, no antes del ${earliest.toISOString().slice(0, 10)}`,
          ),
          source: rule.source,
        });
      }
    }
  }

  // ── Domaine / appellation / région ─────────────────────────────────────────
  let knownWine = wine !== null;
  if (wine) {
    if (wine.region !== bottle.region) {
      flags.push({
        code: 'region-incoherente',
        severity: 'critique',
        message: say(
          `${wine.name} est un vin de ${wine.region === 'Autre' ? wine.country : region(wine.region)}, pas de ${region(bottle.region)}`,
          `${wine.name} es un vino de ${wine.region === 'Autre' ? wine.country : region(wine.region)}, no de ${region(bottle.region)}`,
        ),
        source: REFERENTIEL_SOURCE,
      });
    }
    const expected = wine.appellation ? APPELLATION_BY_NAME.get(wine.appellation) : undefined;
    const claimed = bottle.appellation ? matchReferentielAppellation(bottle.appellation) : null;
    if (expected && claimed && appellationsConflict(claimed, expected)) {
      flags.push({
        code: 'appellation-incoherente',
        severity: 'critique',
        message: say(`Appellation ${bottle.appellation} incompatible avec ${wine.name} (${expected.name})`, `Denominación ${bottle.appellation} incompatible con ${wine.name} (${expected.name})`),
        source: REFERENTIEL_SOURCE,
      });
    }
  } else {
    const normalized = normalizeWineName(bottle.nom);
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => normalizeWineName(name) === normalized || normalized.includes(normalizeWineName(name)),
    );
    if (knownDomain) {
      knownWine = true;
      const [domainName, data] = knownDomain;
      if (data.region !== bottle.region) {
        flags.push({
          code: 'region-incoherente',
          severity: 'critique',
          message: say(
            `${domainName} est un domaine de ${region(data.region)}, pas de ${region(bottle.region)}`,
            `${domainName} es una bodega de ${region(data.region)}, no de ${region(bottle.region)}`,
          ),
          source: KNOWN_DOMAINS_SOURCE,
        });
      }
      const appellationData = APPELLATIONS[bottle.appellation];
      if (appellationData && appellationData.region !== data.region) {
        flags.push({
          code: 'appellation-incoherente',
          severity: 'critique',
          message: say(
            `Appellation ${bottle.appellation} (${region(appellationData.region)}) incompatible avec ${domainName} (${region(data.region)})`,
            `Denominación ${bottle.appellation} (${region(appellationData.region)}) incompatible con ${domainName} (${region(data.region)})`,
          ),
          source: KNOWN_DOMAINS_SOURCE,
        });
      }
    }
  }

  // ── Millésime réputé faible vendu au-dessus du marché ──────────────────────
  // Signal de prix seulement : aucune liste de faux connus n'est sourcée.
  if (
    knownWine &&
    Number.isInteger(vintage) &&
    WEAK_VINTAGES.includes(vintage) &&
    marketMidEur != null &&
    bottle.valeurUnitaire > marketMidEur * 1.5
  ) {
    flags.push({
      code: 'millesime-faible-surcote',
      severity: 'avertissement',
      message: say(
        `${vintage} est un millésime réputé faible : une valeur déclarée 1,5× au-dessus du marché est à vérifier`,
        `${vintage} es una añada considerada débil: un valor declarado 1,5× por encima del mercado debe verificarse`,
      ),
      source: WEAK_VINTAGES_SOURCE,
    });
  }

  // ── Prix aberrant vs comparables (#69) ─────────────────────────────────────
  if (marketMidEur != null && marketMidEur > 0 && bottle.valeurUnitaire > 0) {
    const ratio = bottle.valeurUnitaire / marketMidEur;
    if (ratio >= 3) {
      flags.push({
        code: 'prix-aberrant-haut',
        severity: 'avertissement',
        message: say(
          `Valeur déclarée ${bottle.valeurUnitaire} € ≈ ${ratio.toFixed(1)}× le marché (${Math.round(marketMidEur)} €)`,
          `Valor declarado ${bottle.valeurUnitaire} € ≈ ${ratio.toFixed(1)}× el mercado (${Math.round(marketMidEur)} €)`,
        ),
        source: PRICE_SOURCE,
      });
    } else if (ratio <= 0.25) {
      flags.push({
        code: 'prix-aberrant-bas',
        severity: 'avertissement',
        message: say(
          `Valeur déclarée ${bottle.valeurUnitaire} € très inférieure au marché (${Math.round(marketMidEur)} €) : provenance à vérifier`,
          `Valor declarado ${bottle.valeurUnitaire} € muy inferior al mercado (${Math.round(marketMidEur)} €): procedencia por verificar`,
        ),
        source: PRICE_SOURCE,
      });
    }
  }

  const riskScore = Math.min(
    100,
    flags.reduce((sum, flag) => sum + (flag.severity === 'critique' ? CRITICAL_WEIGHT : WARNING_WEIGHT), 0),
  );

  const verdict: AuthenticityVerdict = flags.some((f) => f.severity === 'critique')
    ? 'suspect'
    : riskScore >= WARNING_WEIGHT
      ? 'a-verifier'
      : 'ok';

  return { verdict, riskScore, flags };
}
