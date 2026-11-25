import { REFERENTIEL_WINES } from '../../market-data/referentiel.data';
import { normalizeLabelText, referentielIndex } from '../../shared/label-recognition';
import { slugify } from '../../market-data/normalize';
import { detectAppellation, detectProducerLine, splitLines } from '../label-parsing';
import { identifyWine, type Identification } from '../scan-decision';

/**
 * Corpus synthétique de décision (#209) : textes d'étiquettes tels qu'un OCR
 * les rend, générés de façon déterministe depuis le référentiel (vérité
 * connue) et complétés de cas négatifs. Sert au calibrage PROVISOIRE des
 * seuils (docs/scan.md) ; le calibrage réel attend les photos du corpus #86.
 *
 * Familles :
 * - `propre`, `sans-accents`, `alias` : cuvée lisible (vérité = le vin) ;
 * - `bruit-10`, `bruit-20` : erreurs OCR simulées sur le nom (≈ 10 % / 20 % des lettres) ;
 * - `producteur` : producteur seul, cuvée non lisible (vérité = aucun vin
 *   précis, sauf si le nom du producteur est celui de la cuvée) ;
 * - `negatif-legal` : mentions légales seules (« Contiene Sulfitos »…) ;
 * - `negatif-fictif` : producteurs inventés pour le test, hors référentiel ;
 * - `negatif-compose` : vrais noms composés hors référentiel qui contiennent
 *   un nom connu (« Château Latour-Martillac », « La Fleur-Pétrus ») ;
 * - `negatif-autre-cuvee` : autre cuvée d'un producteur du référentiel.
 */
export interface CorpusSample {
  id: string;
  family: string;
  text: string;
  /** Vin attendu (slug), null si aucun vin précis ne doit être confirmé. */
  truth: string | null;
}

/** Générateur pseudo-aléatoire déterministe (LCG). */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const OCR_CONFUSIONS: Record<string, string[]> = {
  U: ['V'], V: ['U'], O: ['0', 'Q', 'D'], I: ['1', 'L', 'l'], L: ['I'], S: ['5'], B: ['8'], E: ['F', 'C'], A: ['4', 'R'],
  G: ['C', '6'], C: ['G', 'O'], N: ['M', 'H'], M: ['N'], R: ['K', 'B'], T: ['I'], H: ['N'], D: ['O'], P: ['F'],
};

/** Erreurs OCR simulées : substitution par une lettre voisine ou lettre perdue. */
export function addOcrNoise(value: string, rate: number, random: () => number): string {
  let out = '';
  for (const char of value) {
    const upper = char.toUpperCase();
    if (/[A-Z]/.test(upper) && random() < rate) {
      const options = OCR_CONFUSIONS[upper];
      if (options && random() < 0.75) out += options[Math.floor(random() * options.length)];
      // sinon : lettre perdue
      continue;
    }
    out += char;
  }
  return out;
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const LEGAL_ES = ['Contiene sulfitos', 'Embotellado en la propiedad', 'Producto de España', 'Alc. 14% vol · 75 cl'];
const LEGAL_FR = ['Contient des sulfites', 'Mis en bouteille au château', 'Produit de France', '13,5% vol · 75 cl'];

function legalFor(country: string): string[] {
  return country === 'ES' ? LEGAL_ES : LEGAL_FR;
}

function vintageLine(country: string, year: number): string {
  return country === 'ES' ? `COSECHA ${year}` : String(year);
}

const FICTIONAL_PRODUCERS = [
  'Bodegas Ejemplo Norte', 'Bodega La Prueba', 'Celler de Prova', 'Finca El Ensayo', 'Viñedos de Muestra', 'Señorío de Ficción',
  'Castillo de Pruebas', 'Pago de los Ejemplos', 'Château Imaginaire', 'Domaine des Essais', 'Clos du Fictif', 'Château Exemplaire',
  'Domaine de la Grange des Essais', 'Tenuta del Collaudo', 'Bodegas Rio Jalon', 'Château de la Tour Fictive',
];
const FICTIONAL_APPELLATIONS = ['Rioja', 'Ribera del Duero', 'Priorat', 'Cava', 'Toro', 'Rueda', 'Bordeaux', 'Pauillac', 'Saint-Joseph', 'Languedoc'];

const COMPOUND_NAMES: [string, string][] = [
  ['Château Latour-Martillac', 'Pessac-Léognan'],
  ['Château Pavie-Macquin', 'Saint-Émilion Grand Cru'],
  ['Château Pavie-Decesse', 'Saint-Émilion Grand Cru'],
  ['Château La Fleur-Pétrus', 'Pomerol'],
  ['Château Lafleur-Gazin', 'Pomerol'],
  ['Château Figeac-Bonnet', 'Saint-Émilion'],
  ['Château Cheval-Blanc-Fictif', 'Bordeaux'],
  ['Château Margaux-Essai', 'Bordeaux'],
];

const OTHER_CUVEES: [string[], string][] = [
  // Cuvées réelles absentes du référentiel (Mauro VS, Muga Reserva, Viña Ardanza, Murrieta Reserva, Roda I et
  // Viña Real y sont entrés avec l'extension espagnole : remplacées par d'autres cuvées des mêmes maisons).
  [['BODEGAS MAURO', 'GODELLO'], 'Castilla y León'],
  [['BODEGAS MUGA', 'FLOR DE MUGA'], 'Rioja'],
  [['LA RIOJA ALTA', 'MARQUÉS DE HARO'], 'Rioja'],
  [['MARQUÉS DE MURRIETA', 'PRIMER ROSÉ'], 'Rioja'],
  [['VEGA SICILIA'], 'Ribera del Duero'],
  [['BODEGAS RODA', 'SELA'], 'Rioja'],
  [['ÁLVARO PALACIOS', 'CAMINS DEL PRIORAT'], 'Priorat'],
  [['CVNE', 'MONOPOLE'], 'Rioja'],
];

/** Étiquettes de spiritueux (noms de marque inventés sauf l'exemple de #255). */
export const SPIRIT_LABELS: readonly (readonly string[])[] = [
  ['COGNAC HENNESSY XO', '40% VOL'],
  ['FINE CHAMPAGNE', 'COGNAC', 'MAISON EXEMPLE', 'V.S.O.P.'],
  ['BAS-ARMAGNAC', 'DOMAINE DU LAC', 'HORS D\'ÂGE', '70 cl 42% vol'],
  ['SINGLE MALT SCOTCH WHISKY', 'AGED 12 YEARS', '70cl 43% vol'],
  ['KENTUCKY STRAIGHT BOURBON WHISKEY', '90 PROOF'],
  ['RHUM AGRICOLE', 'MARTINIQUE', '50% vol'],
  ['RON AÑEJO', 'RESERVA ESPECIAL', 'Producto de España'],
  ['LONDON DRY GIN', '70 cl'],
  ['VODKA', 'TRIPLE DISTILLED'],
  ['BRANDY DE JEREZ', 'SOLERA GRAN RESERVA'],
  ['ORUJO DE GALICIA', 'Aguardiente de orujo'],
  ['PACHARÁN NAVARRO', '25% vol'],
  ['CALVADOS PAYS D\'AUGE', '15 ANS'],
  ['EAU-DE-VIE DE POIRE WILLIAMS', '40 % vol'],
  ['XO', 'GRANDE RÉSERVE', '70 cl', 'Alc. 40 % by vol'],
  ['TEQUILA AÑEJO', '100% AGAVE', '38% vol'],
];

export function buildDecisionCorpus(seed = 20261112): CorpusSample[] {
  const random = rng(seed);
  const samples: CorpusSample[] = [];
  const index = referentielIndex();

  for (const wine of REFERENTIEL_WINES) {
    const wineId = slugify(wine.name);
    const appellation = wine.appellation ? [wine.appellation.toUpperCase()] : [];
    const year = 2005 + Math.floor(random() * 15);
    const legal = legalFor(wine.country);
    const base = (name: string) => [name, ...appellation, vintageLine(wine.country, year), ...legal].join('\n');

    samples.push({ id: `${wineId}:propre`, family: 'propre', text: base(wine.name.toUpperCase()), truth: wineId });
    samples.push({ id: `${wineId}:sans-accents`, family: 'sans-accents', text: base(stripAccents(wine.name).toUpperCase()), truth: wineId });
    wine.aliases.forEach((alias, i) => samples.push({ id: `${wineId}:alias-${i}`, family: 'alias', text: base(alias), truth: wineId }));
    samples.push({ id: `${wineId}:bruit-10`, family: 'bruit-10', text: base(addOcrNoise(wine.name.toUpperCase(), 0.1, random)), truth: wineId });
    samples.push({ id: `${wineId}:bruit-20`, family: 'bruit-20', text: base(addOcrNoise(wine.name.toUpperCase(), 0.2, random)), truth: wineId });

    // Producteur seul (avec ou sans appellation) : la vérité n'est un vin
    // précis que si l'étiquette en porte le nom (« Domaine Leroy » +
    // « Chambertin » = « Domaine Leroy Chambertin », « Bolgheri Sassicaia »).
    const producerKey = normalizeLabelText(wine.producer);
    const producerWines = index.byProducer.get(producerKey) ?? [];
    if (producerWines[0]?.wineId === wineId) {
      for (const [family, lines] of [
        ['producteur', [wine.producer.toUpperCase(), ...legal]],
        ['producteur-appellation', [wine.producer.toUpperCase(), ...appellation, ...legal]],
      ] as const) {
        const text = lines.join('\n');
        const words = ` ${normalizeLabelText(text)} `;
        const named = producerWines.filter((w) =>
          index.terms.some((t) => t.kind === 'cuvee' && t.wineIds.includes(w.wineId) && words.includes(` ${t.key} `)),
        );
        samples.push({ id: `${wineId}:${family}`, family, text, truth: named.length === 1 ? named[0].wineId : null });
      }
    }
  }

  for (const lines of [
    ['CONTIENE SULFITOS'],
    ['Contiene Sulfitos', 'Embotellado en la propiedad', 'Producto de España'],
    ['Denominación de Origen Calificada', 'Contiene sulfitos'],
    ['Elaborado y embotellado por', 'R.E. 1234-LO', 'Alc. 13,5% vol'],
    ['Mis en bouteille au château', 'Contient des sulfites', 'Produit de France'],
    ['Vino Tinto', 'Gran Reserva', 'Cosecha 2012'],
    ['Product of Spain', 'Contains sulphites', '750 ml'],
    ['GRAN VINO', 'RESERVA ESPECIAL'],
  ]) {
    samples.push({ id: `legal:${lines[0]}`, family: 'negatif-legal', text: lines.join('\n'), truth: null });
  }

  FICTIONAL_PRODUCERS.forEach((producer, i) => {
    const appellation = FICTIONAL_APPELLATIONS[i % FICTIONAL_APPELLATIONS.length];
    const country = /Bodega|Celler|Finca|Viñedos|Señorío|Castillo|Pago/.test(producer) ? 'ES' : 'FR';
    samples.push({
      id: `fictif:${producer}`,
      family: 'negatif-fictif',
      text: [producer.toUpperCase(), appellation, vintageLine(country, 2016), ...legalFor(country)].join('\n'),
      truth: null,
    });
  });

  for (const [name, appellation] of COMPOUND_NAMES) {
    samples.push({ id: `compose:${name}`, family: 'negatif-compose', text: [name.toUpperCase(), appellation, '2015', ...LEGAL_FR].join('\n'), truth: null });
    samples.push({ id: `compose-sans-appellation:${name}`, family: 'negatif-compose', text: [name.toUpperCase(), '2015'].join('\n'), truth: null });
  }

  // Spiritueux (#255) : lexique, titre alcoométrique seul, vocabulaire espagnol.
  for (const lines of SPIRIT_LABELS) {
    samples.push({ id: `spiritueux:${lines.join(' ')}`, family: 'spiritueux', text: lines.join('\n'), truth: null });
  }

  for (const [lines, appellation] of OTHER_CUVEES) {
    samples.push({ id: `autre-cuvee:${lines.join(' ')}`, family: 'negatif-autre-cuvee', text: [...lines, appellation, 'COSECHA 2014', ...LEGAL_ES].join('\n'), truth: null });
  }

  return samples;
}

/** Même analyse que `OcrService.scanLabel` pour un texte seul (sans code-barres ni Ollama). */
export function decideText(text: string): Identification {
  const lines = splitLines(text);
  const appellation = detectAppellation(lines);
  return identifyWine({
    text,
    appellation,
    producerLine: detectProducerLine(lines, appellation),
    barcode: null,
    barcodeWine: null,
    product: null,
    outOfScope: false,
    engine: 'tesseract',
  });
}

export interface CorpusMeasure {
  family: string;
  total: number;
  confirmer: number;
  corriger: number;
  sabstenir: number;
  /** « confirmer » sur un autre vin que la vérité (ou sans vérité). */
  wrongConfirm: number;
  /** Bon vin confirmé, ou proposé parmi les candidats. */
  rightWineProposed: number;
}

export function measureCorpus(samples: CorpusSample[]): { byFamily: CorpusMeasure[]; total: CorpusMeasure; failures: string[] } {
  const byFamily = new Map<string, CorpusMeasure>();
  const total: CorpusMeasure = { family: 'total', total: 0, confirmer: 0, corriger: 0, sabstenir: 0, wrongConfirm: 0, rightWineProposed: 0 };
  const failures: string[] = [];
  for (const sample of samples) {
    const result = decideText(sample.text);
    const measure = byFamily.get(sample.family) ?? { family: sample.family, total: 0, confirmer: 0, corriger: 0, sabstenir: 0, wrongConfirm: 0, rightWineProposed: 0 };
    for (const m of [measure, total]) {
      m.total += 1;
      if (result.decision.outcome === 'confirmer') m.confirmer += 1;
      else if (result.decision.outcome === 'corriger') m.corriger += 1;
      else m.sabstenir += 1;
      const confirmedId = result.confirmed ? result.wine?.wineId : null;
      if (result.decision.outcome === 'confirmer' && confirmedId !== sample.truth) m.wrongConfirm += 1;
      if (sample.truth && (confirmedId === sample.truth || result.candidates.some((c) => c.wineId === sample.truth))) m.rightWineProposed += 1;
    }
    if (result.decision.outcome === 'confirmer' && (result.confirmed ? result.wine?.wineId : null) !== sample.truth) {
      failures.push(`${sample.id} → ${result.wine?.wineId} (${result.decision.code})`);
    }
    byFamily.set(sample.family, measure);
  }
  return { byFamily: [...byFamily.values()], total, failures };
}
