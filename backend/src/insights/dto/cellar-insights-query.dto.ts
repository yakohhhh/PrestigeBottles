import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_INSIGHTS_PAGE_SIZE } from '../insights.service';

/** Pagination des valorisations de la cave (#257). */
export class CellarInsightsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INSIGHTS_PAGE_SIZE)
  pageSize?: number = 50;
}
