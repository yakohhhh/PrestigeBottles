import type { ConnectorOutput, MarketConnector } from '../types';

/**
 * Ventes conclues sur Prestige Bottles : rien à télécharger, le déclencheur
 * SQL `record_platform_sale` écrit l'observation `vente_plateforme` au moment
 * de la vente. La synchronisation recalcule seulement les synthèses des
 * millésimes vendus depuis le dernier passage (voir MarketSyncService).
 */
export class PrestigeBottlesConnector implements MarketConnector {
  readonly id = 'prestige-bottles';
  readonly phase = 'interne' as const;

  isConfigured(): boolean {
    return true;
  }

  missingConfiguration(): string[] {
    return [];
  }

  async fetch(): Promise<ConnectorOutput> {
    return { itemsFetched: 0 };
  }
}
