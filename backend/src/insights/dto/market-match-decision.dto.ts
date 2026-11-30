import { IsIn, IsUUID } from 'class-validator';
import type { MarketMatchDecision } from '../../market/match-status';

export const MARKET_MATCH_DECISIONS: readonly MarketMatchDecision[] = ['confirmer', 'infirmer'];

/** Décision du membre sur le rapprochement proposé pour sa bouteille (#254). */
export class MarketMatchDecisionDto {
  /** Millésime du référentiel proposé, tel qu'affiché sur la fiche. */
  @IsUUID('all', { message: 'wineVintageId doit être un UUID' })
  wineVintageId!: string;

  @IsIn(MARKET_MATCH_DECISIONS)
  decision!: MarketMatchDecision;
}
