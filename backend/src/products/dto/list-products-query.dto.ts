import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
import { REGIONS, Region } from '../../shared/types';
import { SLUG_PATTERN } from './create-product.dto';

export const PRODUCT_SORT_FIELDS = ['createdAt', 'price', 'name', 'vintage'] as const;
export type ProductSortField = (typeof PRODUCT_SORT_FIELDS)[number];

/** `?inStock=true|false` : `@Type(() => Boolean)` convertirait "false" en `true`. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class ListProductsQueryDto {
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

  /** Recherche sur le nom, la marque et la description. */
  @IsOptional()
  @IsString()
  @Length(1, 100)
  search?: string;

  /** Slug d'une catégorie racine (toutes ses sous-catégories) ou d'une sous-catégorie. */
  @IsOptional()
  @IsString()
  @Length(1, 80)
  @Matches(SLUG_PATTERN)
  category?: string;

  /** Marque exacte, sans tenir compte de la casse. */
  @IsOptional()
  @IsString()
  @Length(1, 120)
  brand?: string;

  @IsOptional()
  @IsIn(REGIONS)
  region?: Region;

  @IsOptional()
  @IsString()
  @Matches(/^(NV|\d{4})$/)
  vintage?: string;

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

  /** Uniquement les références disponibles (`stock > 0`). */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  inStock?: boolean;

  @IsOptional()
  @IsIn(PRODUCT_SORT_FIELDS)
  sortBy?: ProductSortField = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}
