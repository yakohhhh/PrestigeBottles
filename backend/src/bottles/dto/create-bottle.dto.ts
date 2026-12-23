import { Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';
import {
  BOTTLE_FORMAT_CODES,
  BottleFormatCode,
  CreateBottleInput,
  MAX_BOTTLE_QUANTITY,
  MAX_EMPLACEMENT_LENGTH,
  REGIONS,
  Region,
  SCAN_OUTCOMES,
  ScanOutcome,
  WINE_COLORS,
  WineColor,
} from '../../shared/types';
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

  /** Même borne que le formulaire (1 à 999, #256) ; la table accepte jusqu'à 10 000. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_BOTTLE_QUANTITY, { message: `quantite ne peut pas dépasser ${MAX_BOTTLE_QUANTITY} bouteilles` })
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

  /** Code-barres EAN/UPC lu au scan (8, 12, 13 ou 14 chiffres). */
  @IsOptional()
  @Matches(/^(\d{8}|\d{12,14})$/, { message: 'barcode doit contenir 8, 12, 13 ou 14 chiffres' })
  barcode?: string;

  /** Format de la bouteille (absent = 75 cl). */
  @IsOptional()
  @IsIn(BOTTLE_FORMAT_CODES)
  format?: BottleFormatCode;

  /** Emplacement en cave (texte libre) ; vide en modification = effacé. */
  @IsOptional()
  @IsString()
  @Length(0, MAX_EMPLACEMENT_LENGTH)
  emplacement?: string;

  /** Facteurs d'état & provenance (#71) — saisis au scan ou en édition. */
  @IsOptional()
  @ValidateNested()
  @Type(() => BottleConditionDto)
  condition?: BottleConditionDto;

  // ── Trace du scan (#209), création uniquement ─────────────────────────────

  /** Décision affichée avant l'ajout : confirmer, corriger ou s'abstenir. */
  @IsOptional()
  @IsIn(SCAN_OUTCOMES)
  scanDecision?: ScanOutcome;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  scanDecisionReason?: string;

  /** Vin du référentiel retenu (slug). */
  @IsOptional()
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'scanWineId doit être un identifiant du référentiel' })
  @Length(1, 200)
  scanWineId?: string;

  @IsOptional()
  @Matches(/^(tesseract|ppocr|ollama:[\w.:/-]{1,100})$/, { message: 'scanEngine doit valoir tesseract, ppocr ou ollama:<modèle>' })
  scanEngine?: string;

  /** L'utilisateur a modifié la proposition du scan. */
  @IsOptional()
  @IsBoolean()
  scanCorrected?: boolean;
}

/** Champs de la trace du scan : fixés à la création, jamais modifiés ensuite. */
export const SCAN_RECORD_FIELDS = ['scanDecision', 'scanDecisionReason', 'scanWineId', 'scanEngine', 'scanCorrected'] as const;
