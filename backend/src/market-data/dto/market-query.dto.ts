import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import type { ListAuctionsParams, ListMarketWinesParams, WineTypeCode } from '../contract';
import { WINE_TYPE_CODES } from '../normalize';
import { WINE_REGIONS, type WineRegionCode } from '../types';
import { REGION_COUNTRIES, type RegionCountry } from '../../shared/regions';

/** `?eligibleOnly=false` : `@Type(() => Boolean)` convertirait "false" en `true`. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export const MARKET_WINE_SORT_FIELDS = ['estimateMid', 'trend12mPct', 'lastSaleAt', 'wineName', 'vintage', 'liquidityScore'] as const;
const SOURCE_ID = /^[a-z0-9-]{2,60}$/;

/** `GET /market/wines` : filtres de la vue `market_wines` (paramètres inconnus refusés). */
export class ListMarketWinesQueryDto implements ListMarketWinesParams {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  search?: string;

  @IsOptional()
  @IsIn(WINE_REGIONS)
  region?: WineRegionCode;

  @IsOptional()
  @IsIn(WINE_TYPE_CODES)
  wineType?: WineTypeCode;

  @IsOptional()
  @IsString()
  @Matches(/^(NV|\d{4})$/)
  vintage?: string;

  /** Défaut `true` : uniquement les bouteilles dont la valeur de référence atteint 50 €. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  eligibleOnly?: boolean = true;

  @IsOptional()
  @IsIn(MARKET_WINE_SORT_FIELDS)
  sortBy?: (typeof MARKET_WINE_SORT_FIELDS)[number];

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

/** `GET /market/auctions` : résultats d'enchères (vue `auction_results`). */
export class ListAuctionsQueryDto implements ListAuctionsParams {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @IsOptional()
  @IsIn(WINE_REGIONS)
  region?: WineRegionCode;

  /** Toutes les régions d'un pays ; ignoré si `region` est fourni. */
  @IsOptional()
  @IsIn(REGION_COUNTRIES)
  country?: RegionCountry;

  @IsOptional()
  @IsIn(WINE_TYPE_CODES)
  wineType?: WineTypeCode;

  @IsOptional()
  @IsString()
  @Matches(SOURCE_ID)
  sourceId?: string;

  /** Date ISO (incluse). */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;
}

/** `GET /market/sync-runs` (admin). */
export class ListSyncRunsQueryDto {
  @IsOptional()
  @IsString()
  @Matches(SOURCE_ID)
  sourceId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 50;
}
