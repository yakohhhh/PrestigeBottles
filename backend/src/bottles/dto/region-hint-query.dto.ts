import { IsOptional, IsString, Length } from 'class-validator';

/** Nom (et appellation) saisis à la main : région déduite du référentiel (#256). */
export class RegionHintQueryDto {
  @IsString()
  @Length(1, 200)
  nom!: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  appellation?: string;
}
