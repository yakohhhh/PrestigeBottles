import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MAX_JSON_BODY_BYTES } from '../../common/upload.constants';
import type { ImportRequest } from '../contract';

const SOURCE_ID = /^[a-z0-9-]{2,60}$/;

/** `POST /market/sync` (admin) : une source forcée, sinon les sources dues. */
export class TriggerSyncDto {
  @IsOptional()
  @IsString()
  @Matches(SOURCE_ID)
  sourceId?: string;
}

/**
 * `POST /market/import` (admin) : fichier au format modèle, transmis comme
 * texte dans un corps JSON. Le corps entier tient dans `MAX_JSON_BODY_BYTES`,
 * contrôlé aussi par l'écran d'import avant l'envoi.
 */
export class ImportRequestDto implements ImportRequest {
  @IsString()
  @Matches(SOURCE_ID)
  sourceId!: string;

  @IsIn(['csv', 'json'])
  format!: 'csv' | 'json';

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_JSON_BODY_BYTES)
  content!: string;
}
