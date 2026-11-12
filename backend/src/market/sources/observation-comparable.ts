import { sourceName } from '../../market-data/registry';
import type { SummaryObservation } from '../../market-data/store';
import { coteLotOf, netEur75cl, realizedPriceEur } from '../../market-data/summary';
import { BOTTLE_FORMATS, type BottleFormat, type ComparableSale } from '../market-source.interface';

/**
 * Observation de marché relue (mémoire ou Supabase) → vente comparable du
 * moteur des caves. Garde tout ce dont le calcul unique de la cote a besoin
 * (#194) : source, nature, prix net comparable, maison, vacation, pays,
 * devise. Même conversion que la synthèse de marché (`coteLotOf`) : la cote
 * d'une cave est celle de la page Marché.
 */
export function comparableFromObservation(observation: SummaryObservation, wine: string, millesime: string): ComparableSale {
  const format = observation.format in BOTTLE_FORMATS ? (observation.format as BottleFormat) : 'bouteille';
  return {
    source: sourceName(observation.sourceId),
    sourceId: observation.sourceId,
    kind: observation.kind,
    wine,
    millesime,
    priceEur: realizedPriceEur(observation),
    priceEur75cl: netEur75cl(observation),
    saleDate: String(observation.observedAt).slice(0, 10),
    format,
    ...(observation.provenance ? { provenance: observation.provenance } : {}),
    reference: observation.externalRef ?? observation.id,
    ...(observation.venue ? { venue: observation.venue } : {}),
    ...(observation.saleName ? { saleName: observation.saleName } : {}),
    ...(observation.country ? { country: observation.country } : {}),
    ...(observation.currency ? { currency: observation.currency } : {}),
    priceTaxBasis: coteLotOf(observation).priceTaxBasis ?? 'inconnu',
  };
}
