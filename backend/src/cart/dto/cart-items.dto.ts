import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from '../cart.types';

/**
 * Ligne de panier telle que le client la connaît. Prix, libellé et visuel
 * sont des instantanés pris à l'ajout : ils servent à l'affichage, le
 * checkout recalculera les montants à partir du catalogue.
 */
export class CartLineDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug invalide' })
  @Length(1, 160)
  slug!: string;

  @IsString()
  @Length(1, 200)
  nom!: string;

  @IsString()
  @Matches(/^(NV|\d{4})$/, { message: 'millesime doit etre une annee a 4 chiffres ou "NV"' })
  millesime!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  prix!: number;

  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantite!: number;

  @IsInt()
  @Min(1)
  @Max(100_000)
  stockMax!: number;

  /**
   * URL https ou chemin relatif au site ; jamais `//hote` ni `javascript:`.
   * Les antislashs sont refusés : un navigateur lit `/\\hote` comme `//hote`.
   */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(/^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/, { message: 'image invalide' })
  image?: string;
}

export class CartItemsDto {
  @IsArray()
  @ArrayMaxSize(MAX_CART_LINES)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items!: CartLineDto[];
}
