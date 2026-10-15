import { PartialType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto';

/** Mise à jour partielle : seuls les champs fournis sont modifiés. */
export class UpdateProductDto extends PartialType(CreateProductDto) {}
