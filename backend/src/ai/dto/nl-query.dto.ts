import { IsString, Length } from 'class-validator';

export class NlQueryDto {
  @IsString()
  @Length(3, 300)
  question!: string;
}
