import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { CUSTODY_TYPES, CustodyType } from '../../shared/types';

export class AssignCustodyDto {
  @IsIn(CUSTODY_TYPES)
  type!: CustodyType;

  /** Requis pour entrepot-pro et sous-douane. */
  @IsOptional()
  @IsString()
  @Length(1, 100)
  warehouseId?: string;
}
