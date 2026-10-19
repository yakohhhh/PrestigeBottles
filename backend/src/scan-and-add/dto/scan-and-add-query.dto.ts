import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class ScanAndAddQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantite?: number;
}

/** Le client web envoie la quantité dans le multipart : même contrat validé. */
export class ScanAndAddBodyDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantite?: number;

  /** Valeur déclarée par le propriétaire (prix d'achat), jamais une cote de marché. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(10_000_000)
  valeurDeclaree?: number;
}

/**
 * Quantité effective d'un scan : champ multipart (client web) prioritaire,
 * puis query string (client mobile/API), défaut 1. Corrige la perte de la
 * quantité relevée en revue (PR #103, point 3).
 */
export function resolveScanQuantite(bodyQuantite?: number, queryQuantite?: number): number {
  return bodyQuantite ?? queryQuantite ?? 1;
}
