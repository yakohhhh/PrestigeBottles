import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { REGIONS, Region, WINE_COLORS, WineColor } from '../../shared/types';

export const BOTTLE_SORT_FIELDS = ['addedAt', 'valeurUnitaire', 'nom', 'millesime', 'quantite'] as const;
export type BottleSortField = (typeof BOTTLE_SORT_FIELDS)[number];

export class ListBottlesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  /** Recherche plein texte sur le nom et l'appellation. */
  @IsOptional()
  @IsString()
  @Length(1, 100)
  search?: string;

  @IsOptional()
  @IsIn(REGIONS)
  region?: Region;

  @IsOptional()
  @IsIn(WINE_COLORS)
  color?: WineColor;

  @IsOptional()
  @IsString()
  @Matches(/^(NV|\d{4})$/)
  millesime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  priceMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  priceMax?: number;

  @IsOptional()
  @IsIn(BOTTLE_SORT_FIELDS)
  sortBy?: BottleSortField = 'addedAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}
