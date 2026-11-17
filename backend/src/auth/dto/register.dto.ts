import { Equals, IsBoolean, IsEmail, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
  @MaxLength(72)
  password!: string;

  @IsString()
  @Length(1, 100)
  name!: string;

  // #206 : « Declaro ser mayor de 18 años », sans date de naissance.
  @Equals(true, { message: 'La déclaration de majorité est requise' })
  adultDeclaration!: boolean;

  @IsOptional()
  @IsBoolean()
  marketingConsent?: boolean;
}
