import { vi } from 'vitest';
import { UNKNOWN_LIQUIDITY, UNKNOWN_TREND } from '../../market/liquidity';
import type { MarketValuation, MarketValuationService } from '../../market/market-valuation.service';
import type { OpenFoodFactsClient } from '../../market-data/connectors/open-food-facts';
import type { LocalBarcodeIndex } from '../barcode-index';
import { OcrService } from '../ocr.service';

/** Valorisation du moteur pour une 75 cl (ventes ramenées à l'équivalent 75 cl). */
export function marketValuation(mid: number | null, comparables = 4): MarketValuation {
  const insufficient = mid === null;
  return {
    basis: insufficient ? 'donnees-insuffisantes' : 'ventes-comparables',
    currency: 'EUR',
    estimatedLow: insufficient ? null : Math.round(mid * 0.9),
    estimatedMid: mid,
    estimatedHigh: insufficient ? null : Math.round(mid * 1.1),
    comparablesUsed: [],
    sources: insufficient ? [] : ['Source-A', 'Source-B'],
    asOf: '2026-11-12T00:00:00.000Z',
    conditionImpact: { multiplier: 1, adjustments: [] },
    stats: {
      comparablesCount: insufficient ? 0 : comparables,
      lotsCount: insufficient ? 0 : comparables,
      housesCount: insufficient ? 0 : 2,
      sourcesCount: insufficient ? 0 : 2,
      dispersionRatio: null,
      medianAgeDays: null,
    },
    marketConfidence: { score: insufficient ? 0 : 72, level: insufficient ? 'faible' : 'eleve', reasons: [], reasonCodes: [] },
    decision: insufficient ? 'abstention' : 'confirmee',
    explanation: [],
    explanationCodes: [],
    methodVersion: 'test',
    liquidity: UNKNOWN_LIQUIDITY,
    trend12m: UNKNOWN_TREND,
    ...(insufficient ? { insufficientReason: 'Données insuffisantes : aucune vente comparable conclue trouvée (minimum 3).' } : {}),
  };
}

export function stubMarket(mid: number | null = null) {
  const estimate = vi.fn(async () => marketValuation(mid));
  return { market: { estimate } as unknown as MarketValuationService, estimate };
}

/**
 * Service OCR dont la lecture Tesseract est remplacée par un texte fixé :
 * aucun modèle, aucun réseau. `null` simule des modèles indisponibles.
 */
export function ocrWithText(
  market: MarketValuationService,
  text: string | null,
  options: { barcodeIndex?: LocalBarcodeIndex; openFoodFacts?: OpenFoodFactsClient } = {},
): OcrService {
  const service = new OcrService(market, undefined, options.openFoodFacts, options.barcodeIndex);
  vi.spyOn(service as unknown as { readWithTesseract: (image: Buffer) => Promise<string | null> }, 'readWithTesseract')
    .mockResolvedValue(text);
  return service;
}
