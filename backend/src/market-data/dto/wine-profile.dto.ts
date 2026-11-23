import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { WINE_PROFILE_LANGUAGES, type WineProfileLanguage, type WineProfileRequest } from '../contract';

/** `GET /market/wine-profile` : bouteille de la cave à décrire (grapeminds, à la demande). */
export class WineProfileQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @Matches(/^(\d{4}|NV)$/, { message: 'vintage doit être une année sur 4 chiffres ou NV' })
  vintage!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  appellation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  producer?: string;

  /** Identifiant grapeminds choisi par le membre parmi les candidats. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  id?: number;

  /** Langue de l'utilisateur pour les textes grapeminds (`fr` par défaut). */
  @IsOptional()
  @IsIn(WINE_PROFILE_LANGUAGES, { message: `lang doit valoir ${WINE_PROFILE_LANGUAGES.join(', ')}` })
  lang?: WineProfileLanguage;
}

export function toWineProfileRequest(dto: WineProfileQueryDto): WineProfileRequest {
  return {
    name: dto.name.trim(),
    vintage: dto.vintage,
    ...(dto.appellation?.trim() ? { appellation: dto.appellation.trim() } : {}),
    ...(dto.producer?.trim() ? { producer: dto.producer.trim() } : {}),
    ...(dto.id ? { grapemindsId: dto.id } : {}),
    lang: dto.lang ?? 'fr',
  };
}
