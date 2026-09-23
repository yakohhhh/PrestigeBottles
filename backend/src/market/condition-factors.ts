import { BottleCondition } from '../shared/types';

export interface ConditionAdjustment {
  factor: string;
  label: string;
  multiplier: number;
}

export interface ConditionImpact {
  /** Multiplicateur global appliqué à la valeur (produit des ajustements). */
  multiplier: number;
  /** Détail justifiable de chaque ajustement. */
  adjustments: ConditionAdjustment[];
}

// Pondérations documentées, inspirées des décotes/primes usuelles des maisons
// d'enchères (niveau, caisse d'origine, état d'étiquette, provenance).
const ULLAGE_MULTIPLIERS: Record<string, number> = {
  'dans-le-goulot': 1.0,
  'bas-goulot': 0.98,
  'haute-epaule': 0.93,
  'mi-epaule': 0.85,
  'basse-epaule': 0.7,
  'sous-epaule': 0.55,
};

const LABEL_MULTIPLIERS: Record<string, number> = {
  parfaite: 1.02,
  bonne: 1.0,
  marquee: 0.96,
  abimee: 0.9,
  illisible: 0.8,
};

const CAPSULE_MULTIPLIERS: Record<string, number> = {
  intacte: 1.0,
  'legerement-marquee': 0.98,
  corrodee: 0.93,
  endommagee: 0.85,
};

const STORAGE_MULTIPLIERS: Record<string, number> = {
  'cave-professionnelle': 1.05,
  'cave-naturelle': 1.0,
  'armoire-a-vin': 0.98,
  'domicile-non-controle': 0.88,
  inconnu: 0.95,
};

const OWC_MULTIPLIER = 1.08;

const FACTOR_LABELS: Record<string, string> = {
  ullage: 'Niveau de remplissage',
  owc: "Caisse bois d'origine (OWC)",
  labelCondition: 'État de l\'étiquette',
  capsuleCondition: 'État de la capsule',
  storageHistory: 'Historique de conservation',
  storageTemperature: 'Température de conservation',
};

/**
 * Impact de l'état/provenance sur la valeur (#71). Sans information, le
 * multiplicateur est neutre (1.0) : on ne pénalise pas l'absence de saisie,
 * c'est le score de confiance (#70) qui en tient compte.
 */
export function conditionImpact(condition?: BottleCondition): ConditionImpact {
  if (!condition) {
    return { multiplier: 1, adjustments: [] };
  }

  const adjustments: ConditionAdjustment[] = [];

  const push = (factor: string, value: string | undefined, table: Record<string, number>) => {
    if (value && table[value] !== undefined && table[value] !== 1) {
      adjustments.push({ factor, label: `${FACTOR_LABELS[factor]} : ${value}`, multiplier: table[value] });
    }
  };

  push('ullage', condition.ullage, ULLAGE_MULTIPLIERS);
  push('labelCondition', condition.labelCondition, LABEL_MULTIPLIERS);
  push('capsuleCondition', condition.capsuleCondition, CAPSULE_MULTIPLIERS);
  push('storageHistory', condition.storageHistory, STORAGE_MULTIPLIERS);

  if (condition.owc) {
    adjustments.push({ factor: 'owc', label: FACTOR_LABELS.owc, multiplier: OWC_MULTIPLIER });
  }

  if (condition.storageTemperature !== undefined) {
    // Une conservation durablement au-dessus de 18°C dégrade le vin.
    if (condition.storageTemperature > 20) {
      adjustments.push({
        factor: 'storageTemperature',
        label: `${FACTOR_LABELS.storageTemperature} : ${condition.storageTemperature}°C (trop élevée)`,
        multiplier: 0.85,
      });
    } else if (condition.storageTemperature > 18) {
      adjustments.push({
        factor: 'storageTemperature',
        label: `${FACTOR_LABELS.storageTemperature} : ${condition.storageTemperature}°C (élevée)`,
        multiplier: 0.95,
      });
    }
  }

  const multiplier = adjustments.reduce((acc, a) => acc * a.multiplier, 1);
  return { multiplier: Number(multiplier.toFixed(4)), adjustments };
}
