import { IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import type { BottleMarketLookupRequest } from '../contract';

/** `POST /market/lookup` : bouteille de la cave à rechercher dans les sources. */
export class BottleLookupDto implements BottleMarketLookupRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @Matches(/^(\d{4}|NV)$/, { message: 'vintage doit être une année sur 4 chiffres ou NV' })
  vintage!: string;

  @IsOptional()
  @Matches(/^(\d{8}|\d{12,14})$/, { message: 'barcode doit contenir 8, 12, 13 ou 14 chiffres' })
  barcode?: string;

  /**
   * Millésime du référentiel retenu par le moteur (fiche bouteille) ; `null` :
   * aucun vin sûr retenu, pas de second rapprochement ; absent : rapprochement par nom.
   */
  @IsOptional()
  @IsUUID('all', { message: 'wineVintageId doit être un UUID' })
  wineVintageId?: string | null;
}
