import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BottleConditionDto } from '../../bottles/dto/bottle-condition.dto';
import { BottleFormatName, FORMAT_VOLUMES_ML, MIN_BOTTLE_PRICE_EUR, WINE_TYPES, WineType } from '../../shared/eligibility';
import { REGIONS, Region } from '../../shared/types';

/** Visuel servi par l'application (`/…`) ou URL HTTPS ; jamais `//hôte` ni `/\hôte`. */
export const LISTING_IMAGE_PATTERN = /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/;

export const BOTTLE_FORMAT_NAMES = Object.keys(FORMAT_VOLUMES_ML) as BottleFormatName[];

/** Statuts possibles à la création : brouillon (défaut) ou publiée directement. */
export const CREATE_LISTING_STATUSES = ['brouillon', 'active'] as const;

/**
 * Annonce d'un membre : vins et champagnes uniquement (`wineType`), 50 €
 * minimum par bouteille (mêmes bornes que `marketplace_listings`). Corps JSON
 * déjà typé : aucune conversion implicite des nombres.
 */
export class CreateListingDto {
  @IsString()
  @Length(1, 200)
  title!: string;

  @IsString()
  @Matches(/^(NV|\d{4})$/, { message: 'vintage doit être une année à 4 chiffres ou "NV"' })
  vintage!: string;

  @IsOptional()
  @IsIn(REGIONS)
  region?: Region;

  @IsIn(WINE_TYPES, { message: `wineType doit être l'une des valeurs : ${WINE_TYPES.join(', ')} (spiritueux exclus)` })
  wineType!: WineType;

  @IsOptional()
  @IsIn(BOTTLE_FORMAT_NAMES)
  format?: BottleFormatName;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_BOTTLE_PRICE_EUR, { message: `priceEur doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} € (seuil minimum du site)` })
  @Max(10_000_000)
  priceEur!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(LISTING_IMAGE_PATTERN, { each: true, message: 'chaque image doit être une URL HTTPS ou un chemin commençant par /' })
  images?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => BottleConditionDto)
  condition?: BottleConditionDto;

  /** Bouteille de la cave du vendeur (vérifiée côté service). */
  @IsOptional()
  @IsUUID()
  cellarBottleId?: string;

  /** Millésime du référentiel `wine_vintages`. */
  @IsOptional()
  @IsUUID()
  wineVintageId?: string;

  @IsOptional()
  @IsIn(CREATE_LISTING_STATUSES)
  status?: (typeof CREATE_LISTING_STATUSES)[number];
}
