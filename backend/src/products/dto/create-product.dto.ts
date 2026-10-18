import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ELIGIBLE_ROOT_CATEGORIES, MIN_BOTTLE_PRICE_EUR } from '../../shared/eligibility';
import { REGIONS, Region } from '../../shared/types';

/** Segment d'URL : minuscules, chiffres et tirets simples (`chateau-margaux-2015`). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * Visuel servi par l'application (`/…`) ou URL HTTPS. Les antislashs sont refusés :
 * un navigateur lit `/\\hôte` comme `//hôte`, une URL vers un autre domaine.
 */
const IMAGE_PATTERN = /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/;

/**
 * Corps JSON déjà typé : aucune conversion implicite ("" deviendrait 0).
 * Périmètre du site : vins et champagnes, 50 € minimum, 22 % vol. maximum
 * (mêmes bornes que la table `products`).
 */
export class CreateProductDto {
  @IsString()
  @Length(1, 200)
  name!: string;

  /** Généré depuis le nom et le millésime s'il est absent. */
  @IsOptional()
  @IsString()
  @Length(1, 120)
  @Matches(SLUG_PATTERN, { message: 'slug doit contenir uniquement des minuscules, chiffres et tirets' })
  slug?: string;

  @IsString()
  @Length(1, 5000)
  description!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_BOTTLE_PRICE_EUR, { message: `price doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} € (seuil minimum du site)` })
  @Max(10_000_000)
  price!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_BOTTLE_PRICE_EUR, { message: `compareAtPrice doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} €` })
  @Max(10_000_000)
  compareAtPrice?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(IMAGE_PATTERN, { each: true, message: 'chaque image doit être une URL HTTPS ou un chemin commençant par /' })
  images?: string[];

  /** Catégorie racine : `vins` ou `champagnes` (spiritueux exclus). */
  @IsIn(ELIGIBLE_ROOT_CATEGORIES, { message: `category doit être l'une des valeurs : ${ELIGIBLE_ROOT_CATEGORIES.join(', ')}` })
  category!: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  @Matches(SLUG_PATTERN)
  subcategory?: string;

  @IsString()
  @Length(1, 120)
  brand!: string;

  /** Contenance en millilitres (18,7 cl à 30 L). */
  @IsInt()
  @Min(187, { message: 'volume doit être compris entre 187 et 30 000 mL' })
  @Max(30_000, { message: 'volume doit être compris entre 187 et 30 000 mL' })
  volume!: number;

  /** Au-delà de 22 % vol., il s'agit d'un spiritueux, exclu du site. */
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(22, { message: 'alcoholPercentage ne peut pas dépasser 22 % vol. (spiritueux exclus)' })
  alcoholPercentage!: number;

  @IsString()
  @Matches(/^(NV|\d{4})$/, { message: 'vintage doit être une année à 4 chiffres ou "NV"' })
  vintage!: string;

  @IsIn(REGIONS)
  region!: Region;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock!: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
