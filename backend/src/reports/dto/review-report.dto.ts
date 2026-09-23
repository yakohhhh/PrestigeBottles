import { IsOptional, IsString, Length } from 'class-validator';

export class ReviewReportDto {
  /** Accréditation de l'expert (n° d'agrément, organisme). */
  @IsString()
  @Length(3, 200)
  accreditation!: string;

  @IsOptional()
  @IsString()
  @Length(1, 2000)
  comment?: string;
}
