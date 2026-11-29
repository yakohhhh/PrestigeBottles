import { IsString, MaxLength, MinLength } from 'class-validator';

/** Jeton de rafraîchissement d'une session ouverte par l'application mobile. */
export class RefreshSessionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  refreshToken!: string;
}
