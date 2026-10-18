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
  ValidateNested,
} from 'class-validator';
import { CreateBottleInput, REGIONS, Region, WINE_COLORS, WineColor } from '../../shared/types';
import { BottleConditionDto } from './bottle-condition.dto';

export class CreateBottleDto implements CreateBottleInput {
  @IsString()
  @Length(1, 200)
  nom!: string;

  @IsString()
  @Length(1, 200)
  appellation!: string;

  @IsIn(REGIONS)
  region!: Region;

  @IsString()
  @Matches(/^(NV|\d{4})$/, {
    message: 'millesime doit etre une annee a 4 chiffres ou "NV"',
  })
  millesime!: string;

  /** Même borne que la table `cellar_bottles` (1 à 10 000). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  quantite!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10000000)
  valeurUnitaire!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  confiance!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  liquidite!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-100)
  @Max(1000)
  tendance12m!: number;

  @IsOptional()
  @IsIn(WINE_COLORS)
  color?: WineColor;

  /** Facteurs d'état & provenance (#71) — saisis au scan ou en édition. */
  @IsOptional()
  @ValidateNested()
  @Type(() => BottleConditionDto)
  condition?: BottleConditionDto;
}
