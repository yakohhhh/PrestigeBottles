import {
  IndexedWine,
  matchTerms,
  normalizeLabelText,
  RecognitionIndex,
  referentielIndex,
  TermMatch,
} from '../shared/label-recognition';
import { say } from '../common/lang';
import { spiritOnLabel } from '../shared/eligibility';
import { regionLabel } from '../shared/regions';
import type { ScanCandidate, ScanDecision, ScanEngine, ScanOutcome } from '../shared/types';

/**
 * Décision du scan (#209) : identifier la cuvée sur le référentiel, puis
 * confirmer, corriger ou s'abstenir — toujours avec la raison.
 *
 * Seuils PROVISOIRES, calibrés sur le corpus synthétique
 * (`testing/decision-corpus.ts`, mesure dans docs/scan.md) : objectif ≤ 2 %
 * de mauvais vins parmi les « confirmer ». Le calibrage sur photos réelles
 * attend le corpus #86 ; toute modification change `version`.
 *
 * 2026-12-21 : seuil de lisibilité ajouté après un essai sur 15 photos
 * réelles (docs/mesures/scan-essai-moteurs-2026-12-21.md) ; les autres
 * seuils sont inchangés.
 */
export const DECISION_THRESHOLDS = {
  version: 'synthetique-2026-12-21',
  /** Un libellé « fort » se suffit : au moins 2 mots et 8 lettres (« Vega Sicilia Único »). */
  strongTermMinWords: 2,
  strongTermMinLetters: 8,
  /** Cuvées proposées au plus. */
  maxCandidates: 8,
  /**
   * Lisibilité : sous cette part de mots lisibles, un texte d'au moins
   * `legibilityMinTokens` mots est du bruit de lecture, pas une étiquette.
   * Mesuré : 0,00 à 0,31 pour les lectures Tesseract ratées de photos
   * réelles, 0,45 au moins pour les textes du corpus synthétique de 8 mots
   * ou plus ; le seuil est au milieu.
   */
  legibilityMinTokens: 8,
  legibilityMinShare: 0.38,
} as const;

/**
 * Part des caractères lus qui appartiennent à un mot lisible (4 lettres ou
 * plus, ou une année) : une lecture ratée ne rend que des fragments d'une à
 * trois lettres (« a Y v E 4 y a NS Um »).
 */
export function legibleShare(text: string): { tokens: number; share: number } {
  const tokens = text.split(/\s+/).map((token) => token.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const total = tokens.reduce((sum, token) => sum + token.length, 0);
  const legible = tokens.filter((token) => /^\p{L}{4,}$/u.test(token) || /^(19|20)\d\d$/.test(token)).reduce((sum, token) => sum + token.length, 0);
  return { tokens: tokens.length, share: total ? legible / total : 0 };
}

/** Texte trop bruité pour y lire un nom : aucun nom n'en est tiré. */
export function isNoisyReading(text: string): boolean {
  const { tokens, share } = legibleShare(text);
  return tokens >= DECISION_THRESHOLDS.legibilityMinTokens && share < DECISION_THRESHOLDS.legibilityMinShare;
}

/** Vin identifié par le code-barres dans l'index local (référentiel ou données de marché). */
export interface BarcodeWine {
  wineId: string;
  name: string;
  producer: string;
}

export interface IdentificationInput {
  text: string;
  /** Appellation lue sur l'étiquette (null si aucune). */
  appellation: string | null;
  /** Nom lu sans référentiel (ligne-titre, mot-clé « Bodegas »…). */
  producerLine: string | null;
  barcode: string | null;
  barcodeWine: BarcodeWine | null;
  /** Fiche Open Food Facts du code-barres, s'il y en a une. */
  product: { name: string | null; brand: string | null } | null;
  outOfScope: boolean;
  engine: ScanEngine | null;
  index?: RecognitionIndex;
}

export interface Identification {
  decision: ScanDecision;
  /** Vin retenu (confirmer) ou unique proposition à vérifier (corriger). */
  wine: IndexedWine | null;
  /** Vrai seulement pour `confirmer` : la cote peut être calculée. */
  confirmed: boolean;
  producer: string | null;
  candidates: ScanCandidate[];
  /** Nom à pré-remplir (vide pour s'abstenir). */
  displayName: string | null;
  /** Spiritueux (code-barres ou étiquette) : hors périmètre, aucun ajout en cave possible. */
  outOfScope: boolean;
}

function decision(outcome: ScanOutcome, code: string, reason: string): ScanDecision {
  return { outcome, code, reason, thresholdsVersion: DECISION_THRESHOLDS.version };
}

function padded(text: string): string {
  return ` ${normalizeLabelText(text)} `;
}

/** Même appellation, accents et précisions ignorés (« Saint-Émilion Grand Cru » ⊃ « Saint-Émilion »). */
export function sameAppellation(a: string, b: string): boolean {
  const left = padded(a);
  const right = padded(b);
  return left === right || left.includes(right) || right.includes(left);
}

/**
 * Appellations englobantes imprimées sur l'étiquette à la place (ou en plus)
 * de l'appellation du référentiel : Opus One (AVA Oakville) porte « Napa
 * Valley ». La région du vin (« Grand vin de Bourgogne ») est aussi admise.
 */
const APPELLATION_PARENTS: Record<string, string[]> = {
  Oakville: ['Napa Valley'],
  'Bolgheri Sassicaia': ['Bolgheri'],
  'Bolgheri Superiore': ['Bolgheri'],
};

/**
 * Région imprimée sur l'étiquette : code (« Bourgogne », « Rhone ») ou libellé
 * (« Ribera del Duero »). Jamais « Autre » ni « EspagneAutre », qui ne
 * désignent aucune région (#197).
 */
function readsRegion(read: string, region: IndexedWine['region']): boolean {
  if (region === 'Autre' || region === 'EspagneAutre') return false;
  return padded(read) === padded(region) || padded(read) === padded(regionLabel(region));
}

/** L'appellation lue est compatible avec celle du vin (identique, englobante ou région). */
export function compatibleAppellation(read: string, wine: Pick<IndexedWine, 'appellation' | 'region'>): boolean {
  if (!wine.appellation) return true;
  if (sameAppellation(read, wine.appellation)) return true;
  if (readsRegion(read, wine.region)) return true;
  return (APPELLATION_PARENTS[wine.appellation] ?? []).some((parent) => sameAppellation(read, parent));
}

function candidate(wine: IndexedWine, match: ScanCandidate['match']): ScanCandidate {
  return {
    wineId: wine.wineId,
    name: wine.name,
    producer: wine.producer,
    appellation: wine.appellation,
    region: wine.region,
    country: wine.country,
    match,
  };
}

function uniqueWines(index: RecognitionIndex, matches: TermMatch[]): IndexedWine[] {
  const ids = [...new Set(matches.flatMap((m) => m.wineIds))];
  return ids.map((id) => index.wines.get(id)).filter((wine): wine is IndexedWine => !!wine);
}

function isStrong(match: TermMatch): boolean {
  return match.words >= DECISION_THRESHOLDS.strongTermMinWords && match.letters >= DECISION_THRESHOLDS.strongTermMinLetters;
}

interface Evidence {
  strong: boolean;
  producer: boolean;
  appellation: boolean;
  conflict: string | null;
}

function evidenceFor(wine: IndexedWine, matches: TermMatch[], text: string, appellation: string | null): Evidence {
  const own = matches.filter((m) => m.wineIds.includes(wine.wineId));
  return {
    strong: own.some(isStrong),
    producer: padded(text).includes(padded(wine.producer)),
    appellation: !!appellation && !!wine.appellation && compatibleAppellation(appellation, wine),
    conflict: appellation && wine.appellation && !compatibleAppellation(appellation, wine) ? appellation : null,
  };
}

function producerOf(wines: IndexedWine[]): string | null {
  const producers = [...new Set(wines.map((wine) => wine.producer))];
  return producers.length === 1 ? producers[0] : null;
}

/**
 * Identification et décision. Ordre des règles :
 * 1. spiritueux reconnu par le code-barres → s'abstenir ;
 * 2. code-barres connu de l'index local → confirmer (sauf étiquette contraire) ;
 * 3. spiritueux lu sur l'étiquette (titre ≥ 23 % vol, cognac, whisky, rhum,
 *    gin…), sans cuvée du référentiel lue exactement → s'abstenir (#255) ;
 * 4. aucun texte → s'abstenir ;
 * 5. une seule cuvée lue exactement, avec un libellé fort, le producteur ou
 *    l'appellation concordante, sans appellation contraire → confirmer ;
 *    sinon corriger ;
 * 6. plusieurs cuvées, producteur seul (multi-cuvées : choix explicite, aucune
 *    cote avant le choix), lecture approchée → corriger ;
 * 7. texte trop bruité pour y lire un nom (photo floue, bouteille trop
 *    loin), sans fiche de code-barres → s'abstenir, en demandant une photo
 *    plus proche ; jamais un nom tiré du bruit ;
 * 8. nom lu hors référentiel → corriger ; rien de fiable (mentions légales
 *    seules, « Contiene Sulfitos ») → s'abstenir.
 */
export function identifyWine(input: IdentificationInput): Identification {
  const index = input.index ?? referentielIndex();
  const none = (outcome: ScanOutcome, code: string, reason: string, displayName: string | null = null): Identification => ({
    decision: decision(outcome, code, reason),
    wine: null,
    confirmed: false,
    producer: null,
    candidates: [],
    displayName,
    outOfScope: false,
  });

  if (input.outOfScope) {
    return {
      ...none("s'abstenir", 'hors-perimetre', say('Spiritueux identifié par le code-barres : hors périmètre (vins et champagnes uniquement).', 'Destilado identificado por el código de barras: fuera del ámbito (solo vinos y champanes).')),
      outOfScope: true,
    };
  }

  const matches = matchTerms(input.text, index);
  const exactCuvees = matches.filter((m) => m.kind === 'cuvee' && m.match === 'exacte');
  const exactWines = uniqueWines(index, exactCuvees);

  if (input.barcodeWine) {
    const known = index.wines.get(input.barcodeWine.wineId);
    const wine: IndexedWine = known ?? {
      wineId: input.barcodeWine.wineId,
      name: input.barcodeWine.name,
      producer: input.barcodeWine.producer,
      appellation: null,
      region: 'Autre',
      country: '',
      wineType: '',
      classification: null,
    };
    const contrary = exactWines.filter((other) => other.wineId !== wine.wineId && evidenceFor(other, matches, input.text, input.appellation).strong);
    if (contrary.length > 0) {
      return {
        decision: decision('corriger', 'code-barres-contredit', say(`Le code-barres ${input.barcode} désigne « ${wine.name} » mais l'étiquette indique « ${contrary[0].name} » : choisissez.`, `El código de barras ${input.barcode} corresponde a «${wine.name}», pero la etiqueta indica «${contrary[0].name}»: elige.`)),
        wine: null,
        confirmed: false,
        producer: null,
        candidates: [candidate(wine, 'code-barres'), ...contrary.map((other) => candidate(other, 'exacte'))],
        displayName: null,
        outOfScope: false,
      };
    }
    return {
      decision: decision('confirmer', 'code-barres-local', say(`Code-barres ${input.barcode} connu du référentiel : « ${wine.name} ».`, `Código de barras ${input.barcode} conocido en el catálogo de referencias: «${wine.name}».`)),
      wine,
      confirmed: true,
      producer: wine.producer,
      candidates: [candidate(wine, 'code-barres')],
      displayName: wine.name,
      outOfScope: false,
    };
  }

  // Spiritueux lu sur l'étiquette (#255) : jamais quand une cuvée du référentiel
  // est lue exactement (un vin ne devient pas un spiritueux sur un mot bruité).
  const spirit = exactWines.length === 0 ? spiritOnLabel(input.text) : null;
  if (spirit) {
    return {
      ...none("s'abstenir", 'hors-perimetre', say(`Spiritueux : hors périmètre (${spirit} lu sur l'étiquette). Prestige Bottles ne suit que les vins et champagnes.`, `Destilado: fuera del ámbito (${spirit} leído en la etiqueta). Prestige Bottles solo sigue vinos y champanes.`)),
      outOfScope: true,
    };
  }

  if (!normalizeLabelText(input.text)) {
    return input.engine === null
      ? none("s'abstenir", 'ocr-indisponible', "Lecture de l'étiquette indisponible : saisissez la bouteille.")
      : none("s'abstenir", 'texte-illisible', "Aucun texte lisible sur l'étiquette : reprenez la photo ou saisissez la bouteille.");
  }

  // Fiche Open Food Facts : un indice de plus, jamais une confirmation seule.
  const productWines = input.product
    ? uniqueWines(index, matchTerms([input.product.brand, input.product.name].filter(Boolean).join(' '), index).filter((m) => m.kind === 'cuvee' && m.match === 'exacte'))
    : [];

  // ── Cuvée(s) lue(s) exactement ─────────────────────────────────────────────
  if (exactWines.length === 1) {
    const [wine] = exactWines;
    const evidence = evidenceFor(wine, matches, input.text, input.appellation);
    const product = productWines.length === 1 && productWines[0].wineId === wine.wineId;
    if (evidence.conflict) {
      return {
        decision: decision('corriger', 'appellation-contraire', say(`« ${wine.name} » lu, mais l'appellation lue (${evidence.conflict}) n'est pas la sienne (${wine.appellation}) : vérifiez.`, `«${wine.name}» leído, pero la denominación leída (${evidence.conflict}) no es la suya (${wine.appellation}): verifica.`)),
        wine,
        confirmed: false,
        producer: wine.producer,
        candidates: [candidate(wine, 'exacte')],
        displayName: wine.name,
        outOfScope: false,
      };
    }
    // Nom plus long lu de façon approchée qui contient le nom exact (« Pavillon
    // Rouge du Château Margaux » mal lu, « Cristal Rosé ») : cuvée ambiguë.
    const ownKeys = exactCuvees.filter((m) => m.wineIds.includes(wine.wineId)).map((m) => ` ${m.term} `);
    const longer = uniqueWines(
      index,
      matches.filter((m) => m.kind === 'cuvee' && m.match === 'approchee' && !m.wineIds.includes(wine.wineId) && ownKeys.some((key) => ` ${m.term} `.includes(key))),
    );
    if (longer.length > 0) {
      return {
        decision: decision('corriger', 'cuvee-ambigue', say(`« ${wine.name} » lu, mais l'étiquette peut aussi désigner ${longer.map((other) => `« ${other.name} »`).join(', ')} : choisissez.`, `«${wine.name}» leído, pero la etiqueta también puede corresponder a ${longer.map((other) => `«${other.name}»`).join(', ')}: elige.`)),
        wine: null,
        confirmed: false,
        producer: producerOf([wine, ...longer]),
        candidates: [wine, ...longer].slice(0, DECISION_THRESHOLDS.maxCandidates).map((other) => candidate(other, other === wine ? 'exacte' : 'approchee')),
        displayName: producerOf([wine, ...longer]) ?? wine.name,
        outOfScope: false,
      };
    }
    if (evidence.strong || evidence.producer || evidence.appellation || product) {
      const proofs = [
        evidence.strong ? 'nom complet' : null,
        evidence.producer && !evidence.strong ? say(`producteur ${wine.producer}`, `productor ${wine.producer}`) : null,
        evidence.appellation ? say(`appellation ${wine.appellation}`, `denominación ${wine.appellation}`) : null,
        product ? 'fiche du code-barres' : null,
      ].filter(Boolean);
      return {
        decision: decision('confirmer', 'cuvee-exacte', say(`« ${wine.name} » reconnu sur l'étiquette (${proofs.join(', ')}).`, `«${wine.name}» reconocido en la etiqueta (${proofs.join(', ')}).`)),
        wine,
        confirmed: true,
        producer: wine.producer,
        candidates: [candidate(wine, 'exacte')],
        displayName: wine.name,
        outOfScope: false,
      };
    }
    return {
      decision: decision('corriger', 'nom-court', say(`« ${wine.name} » lu sans producteur ni appellation pour le confirmer : vérifiez.`, `«${wine.name}» leído sin productor ni denominación que lo confirmen: verifica.`)),
      wine,
      confirmed: false,
      producer: wine.producer,
      candidates: [candidate(wine, 'exacte')],
      displayName: wine.name,
      outOfScope: false,
    };
  }

  if (exactWines.length > 1) {
    const producer = producerOf(exactWines);
    return {
      decision: decision(
        'corriger',
        'plusieurs-cuvees',
        producer
          ? say(`Plusieurs cuvées de ${producer} lues sur l'étiquette : choisissez la bonne.`, `Varias cuvées de ${producer} leídas en la etiqueta: elige la correcta.`)
          : say(
              `Plusieurs vins du référentiel lus sur l'étiquette (${exactWines.map((wine) => wine.name).join(', ')}) : choisissez.`,
              `Varios vinos del catálogo de referencias leídos en la etiqueta (${exactWines.map((wine) => wine.name).join(', ')}): elige.`,
            ),
      ),
      wine: null,
      confirmed: false,
      producer,
      candidates: exactWines.slice(0, DECISION_THRESHOLDS.maxCandidates).map((wine) => candidate(wine, 'exacte')),
      displayName: producer,
      outOfScope: false,
    };
  }

  // ── Producteur seul : choix explicite de la cuvée ──────────────────────────
  const exactProducers = matches.filter((m) => m.kind === 'producteur' && m.match === 'exacte');
  const producerWines = uniqueWines(index, exactProducers);
  if (producerWines.length > 0) {
    const producer = producerOf(producerWines);
    const filtered = input.appellation
      ? producerWines.filter((wine) => compatibleAppellation(input.appellation as string, wine))
      : producerWines;
    const choices = (filtered.length > 0 ? filtered : producerWines).slice(0, DECISION_THRESHOLDS.maxCandidates);
    const reason =
      choices.length === 1
        ? say(
            `Producteur ${producer ?? choices[0].producer} reconnu, cuvée non lue : seule « ${choices[0].name} » est au référentiel, vérifiez.`,
            `Productor ${producer ?? choices[0].producer} reconocido, cuvée no leída: solo «${choices[0].name}» figura en el catálogo de referencias, verifica.`,
          )
        : say(
            `Producteur ${producer ?? 'reconnu'} : ${choices.length} cuvées au référentiel, choisissez la vôtre (aucune cote avant ce choix).`,
            `Productor ${producer ?? 'reconocido'}: ${choices.length} cuvées en el catálogo de referencias, elige la tuya (sin cotización antes de esta elección).`,
          );
    return {
      decision: decision('corriger', choices.length === 1 ? 'producteur-cuvee-unique' : 'producteur-multi-cuvees', reason),
      wine: choices.length === 1 ? choices[0] : null,
      confirmed: false,
      producer: producer ?? choices[0].producer,
      candidates: choices.map((wine) => candidate(wine, 'producteur')),
      displayName: choices.length === 1 ? choices[0].name : (producer ?? choices[0].producer),
      outOfScope: false,
    };
  }

  // ── Lecture approchée (erreurs OCR) ────────────────────────────────────────
  const approx = matches.filter((m) => m.match === 'approchee').sort((a, b) => a.ratio - b.ratio || b.letters - a.letters);
  if (approx.length > 0) {
    const best = approx[0].ratio;
    const wines = uniqueWines(index, approx.filter((m) => m.ratio === best));
    const choices = wines.slice(0, DECISION_THRESHOLDS.maxCandidates);
    const compound = approx[0].compound === true;
    return {
      decision: decision(
        'corriger',
        compound ? 'nom-compose' : 'lecture-approchee',
        compound
          ? say(
              `« ${choices[0].name} » n'apparaît que dans un nom composé plus long : s'agit-il bien de ce vin ? Vérifiez.`,
              `«${choices[0].name}» solo aparece dentro de un nombre compuesto más largo: ¿es realmente este vino? Verifica.`,
            )
          : choices.length === 1
          ? say(`Lecture approchée : « ${choices[0].name} » ? Vérifiez le nom avant l'ajout.`, `Lectura aproximada: ¿«${choices[0].name}»? Verifica el nombre antes de añadirla.`)
          : say(`Lecture approchée : ${choices.length} vins possibles, choisissez le vôtre.`, `Lectura aproximada: ${choices.length} vinos posibles, elige el tuyo.`),
      ),
      wine: choices.length === 1 ? choices[0] : null,
      confirmed: false,
      producer: producerOf(choices),
      candidates: choices.map((wine) => candidate(wine, 'approchee')),
      displayName: choices.length === 1 ? choices[0].name : producerOf(choices),
      outOfScope: false,
    };
  }

  if (!input.product && isNoisyReading(input.text)) {
    return none(
      "s'abstenir",
      'photo-peu-lisible',
      say(
        "Étiquette peu lisible sur cette photo : rapprochez-vous de l'étiquette, de face et bien éclairée, ou saisissez la bouteille.",
        'Etiqueta poco legible en esta foto: acércate a la etiqueta, de frente y con buena luz, o introduce la botella.',
      ),
    );
  }

  if (input.producerLine) {
    return none(
      'corriger',
      'hors-referentiel',
      say(
        `« ${input.producerLine} » lu, absent du référentiel : vérifiez le nom ; aucune cote n'est disponible pour ce vin.`,
        `«${input.producerLine}» leído, ausente del catálogo de referencias: verifica el nombre; no hay cotización disponible para este vino.`,
      ),
      input.producerLine,
    );
  }
  return none("s'abstenir", 'rien-de-fiable', say("Aucun vin ni producteur identifiable (mentions légales seulement) : saisissez la bouteille.", 'Ningún vino ni productor identificable (solo menciones legales): introduce la botella.'));
}
