import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { BottleFormatName, WINE_TYPES, WineType } from '../../shared/eligibility';
import { REGIONS, Region } from '../../shared/types';
import { LISTING_STATUSES, ListingStatus } from '../listing.types';
import { BOTTLE_FORMAT_NAMES } from './create-listing.dto';

export const LISTING_SORT_FIELDS = ['createdAt', 'priceEur', 'vintage'] as const;
export type ListingSortField = (typeof LISTING_SORT_FIELDS)[number];

export class ListListingsQueryDto {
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

  /** Recherche sur le titre et la description, sans accents ni casse. */
  @IsOptional()
  @IsString()
  @Length(1, 100)
  search?: string;

  @IsOptional()
  @IsIn(REGIONS)
  region?: Region;

  @IsOptional()
  @IsIn(WINE_TYPES)
  wineType?: WineType;

  @IsOptional()
  @IsString()
  @Matches(/^(NV|\d{4})$/)
  vintage?: string;

  @IsOptional()
  @IsIn(BOTTLE_FORMAT_NAMES)
  format?: BottleFormatName;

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

  /** Liste publique : `active` par défaut, `reservee` ou `vendue` ; « mes annonces » : tout statut. */
  @IsOptional()
  @IsIn(LISTING_STATUSES)
  status?: ListingStatus;

  @IsOptional()
  @IsIn(LISTING_SORT_FIELDS)
  sortBy?: ListingSortField = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}
