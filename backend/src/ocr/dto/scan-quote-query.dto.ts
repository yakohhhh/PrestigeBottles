import { IsIn, IsOptional, Length, Matches } from 'class-validator';
import { BOTTLE_FORMATS } from '../../market/market-source.interface';

/**
 * Cote d'une cuvée choisie après le scan (#209) : identifiant du vin
 * (slug du référentiel), millésime et format.
 */
export class ScanQuoteQueryDto {
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'wineId doit être un identifiant du référentiel' })
  @Length(1, 200)
  wineId!: string;

  @Matches(/^(NV|\d{4})$/, { message: 'millesime doit être une année à 4 chiffres ou "NV"' })
  millesime!: string;

  @IsOptional()
  @IsIn(Object.keys(BOTTLE_FORMATS))
  format?: string;
}
