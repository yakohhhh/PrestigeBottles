import { BadRequestException } from '@nestjs/common';

/**
 * #206 : déclaration de majorité simple et horodatée, sans date de naissance.
 * Une vérification forte reste obligatoire avant toute vente.
 */
export interface RegistrationConsent {
  adultDeclaredAt: string;
  marketingConsentAt: string | null;
}

export interface RegistrationChoices {
  adultDeclaration: boolean;
  marketingConsent?: boolean;
}

export function registrationConsent(choices: RegistrationChoices, now = new Date()): RegistrationConsent {
  // Le DTO le refuse déjà ; ce contrôle protège les appels internes.
  if (choices.adultDeclaration !== true) throw new BadRequestException('La déclaration de majorité est requise');
  const at = now.toISOString();
  return { adultDeclaredAt: at, marketingConsentAt: choices.marketingConsent === true ? at : null };
}

/** E-mails promotionnels : seulement les comptes déclarés majeurs ET consentants. */
export function canReceivePromotionalEmails(account: Partial<RegistrationConsent> | null | undefined): boolean {
  return Boolean(account?.adultDeclaredAt && account.marketingConsentAt);
}
