import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsOptional } from 'class-validator';
import { CreateListingDto } from './create-listing.dto';

/** Statuts qu'un vendeur peut poser lui-même (`vendue` : administrateur seulement). */
export const SELLER_SETTABLE_STATUSES = ['brouillon', 'active', 'reservee', 'retiree'] as const;

/** Mise à jour partielle par le vendeur ; transitions contrôlées par le service. */
export class UpdateListingDto extends PartialType(OmitType(CreateListingDto, ['status'] as const)) {
  @IsOptional()
  @IsIn(SELLER_SETTABLE_STATUSES, { message: 'status doit être brouillon, active, reservee ou retiree' })
  status?: (typeof SELLER_SETTABLE_STATUSES)[number];
}
