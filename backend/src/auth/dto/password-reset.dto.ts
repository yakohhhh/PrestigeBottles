import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

/** Demande d'un lien de réinitialisation (#24). */
export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

/** Nouveau mot de passe choisi après ouverture du lien (mêmes règles qu'à l'inscription). */
export class ResetPasswordDto {
  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
  @MaxLength(72)
  newPassword!: string;
}
