import type { MarketConnector } from '../types';
import { EbayConnector } from './ebay.connector';
import { FaitsPublicsConnector } from './faits-publics.connector';
import { FrankfurterConnector } from './frankfurter.connector';
import { GlobalWineScoreConnector } from './global-wine-score.connector';
import { LicensedFeedConnector, LICENSED_FEED_SOURCES } from './licensed-feed.connector';
import { LivexConnector } from './liv-ex.connector';
import { LwinConnector } from './lwin.connector';
import { OpenPricesConnector } from './open-prices.connector';
import { PrestigeBottlesConnector } from './prestige-bottles.connector';
import { WikidataConnector } from './wikidata.connector';
import { WineSearcherConnector } from './wine-searcher.connector';

/**
 * Connecteurs synchronisables. `open-food-facts` (recherche à la demande) et
 * `import-manuel` (envoi administrateur) n'ont pas de synchronisation.
 * Dans une même phase, l'ordre de cette liste est l'ordre d'exécution :
 * `faits-publics` (sans réseau hors taux BCE) passe en tête des prix.
 */
export function createConnectors(): MarketConnector[] {
  return [
    new FrankfurterConnector(),
    new WikidataConnector(),
    new LwinConnector(),
    new GlobalWineScoreConnector(),
    new FaitsPublicsConnector(),
    new WineSearcherConnector(),
    new OpenPricesConnector(),
    new LivexConnector(),
    new EbayConnector(),
    ...LICENSED_FEED_SOURCES.map((id) => new LicensedFeedConnector(id)),
    new PrestigeBottlesConnector(),
  ];
}

export { EbayConnector } from './ebay.connector';
export { FAITS_PUBLICS_SOURCE_ID, FaitsPublicsConnector, fxSeriesWindows } from './faits-publics.connector';
export { FrankfurterClient, FrankfurterConnector } from './frankfurter.connector';
export { GlobalWineScoreConnector } from './global-wine-score.connector';
export { LicensedFeedConnector, LICENSED_FEED_SOURCES } from './licensed-feed.connector';
export { LivexConnector } from './liv-ex.connector';
export { LwinConnector } from './lwin.connector';
export { OpenFoodFactsClient } from './open-food-facts';
export { mapOpenPricesItems, OpenPricesConnector } from './open-prices.connector';
export { PrestigeBottlesConnector } from './prestige-bottles.connector';
export { WikidataConnector } from './wikidata.connector';
export { WineSearcherConnector } from './wine-searcher.connector';
