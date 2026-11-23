import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateBottleDto, SCAN_RECORD_FIELDS } from './create-bottle.dto';

/** Modification d'une bouteille : la trace du scan (#209) reste celle de la création. */
export class UpdateBottleDto extends PartialType(OmitType(CreateBottleDto, SCAN_RECORD_FIELDS)) {}
