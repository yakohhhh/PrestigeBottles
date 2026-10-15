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
import { REGIONS, Region } from '../../shared/types';

/** Segment d'URL : minuscules, chiffres et tirets simples (`chateau-margaux-2015`). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * Visuel servi par l'application (`/…`) ou URL HTTPS. Les antislashs sont refusés :
 * un navigateur lit `/\\hôte` comme `//hôte`, une URL vers un autre domaine.
 */
const IMAGE_PATTERN = /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/;

/** Corps JSON déjà typé : aucune conversion implicite ("" deviendrait 0). */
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
  @Min(0)
  @Max(10_000_000)
  price!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  compareAtPrice?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(IMAGE_PATTERN, { each: true, message: 'chaque image doit être une URL HTTPS ou un chemin commençant par /' })
  images?: string[];

  @IsString()
  @Length(1, 80)
  @Matches(SLUG_PATTERN)
  category!: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  @Matches(SLUG_PATTERN)
  subcategory?: string;

  @IsString()
  @Length(1, 120)
  brand!: string;

  /** Contenance en millilitres (37,5 cl à Nabuchodonosor). */
  @IsInt()
  @Min(1)
  @Max(30_000)
  volume!: number;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(100)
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
