import { IsNumber, Max, Min } from 'class-validator';
import { MIN_BOTTLE_PRICE_EUR } from '../../shared/eligibility';

/** Vente conclue, enregistrée par un administrateur. */
export class MarkSoldDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_BOTTLE_PRICE_EUR, { message: `soldPriceEur doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} €` })
  @Max(10_000_000)
  soldPriceEur!: number;
}
