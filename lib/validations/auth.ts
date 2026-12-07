import { z } from "zod";

// Source de vérité de la validation côté client. Les messages sont des clés de
// l'espace `validation` des catalogues (messages/{fr,es}.json), traduites par
// <FormMessage> (#203).
// ⚠️ Ces règles doivent rester alignées sur celles de backend/src/auth/dto/register.dto.ts
// (MIN_PASSWORD_LENGTH = 8). Une divergence produirait des erreurs 400 que le
// formulaire n'aurait pas anticipées.
export const MIN_PASSWORD_LENGTH = 8;

// L'ordre compte : Zod applique transformations et vérifications dans l'ordre
// de déclaration. Le trim/toLowerCase vient donc AVANT min() et email(), sinon
// une adresse saisie « gabin@exemple.fr » avec une espace de trop — fréquent en
// copier-coller ou avec la correction automatique mobile — serait rejetée comme
// invalide. La normalisation reproduit celle du backend
// (backend/src/auth/dto/register.dto.ts), pour que l'utilisateur valide exactement la
// valeur qui sera envoyée.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "emailRequired")
  .max(254, "emailTooLong")
  .email("emailInvalid");

export const loginSchema = z.object({
  email,
  // Pas de contrainte de longueur à la connexion : un compte créé avant un
  // durcissement de la règle doit toujours pouvoir se connecter.
  password: z.string().min(1, "passwordRequired").max(72, "passwordTooLong"),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "nameRequired")
      .max(100, "nameTooLong"),
    email,
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, "passwordTooShort")
      .max(72, "passwordTooLong"),
    confirmPassword: z.string().min(1, "confirmPasswordRequired"),
    // boolean + refine plutôt que z.literal(true) : le type inféré reste
    // `boolean`, ce qui permet d'avoir `false` en valeur par défaut du
    // formulaire sans erreur de typage.
    acceptTerms: z
      .boolean()
      .refine((checked) => checked === true, {
        message: "termsRequired",
      }),
    // #206 : aligné sur RegisterDto (@Equals(true)).
    adultDeclaration: z
      .boolean()
      .refine((checked) => checked === true, {
        message: "adultRequired",
      }),
    marketingConsent: z.boolean(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "passwordsMismatch",
    // Rattache l'erreur au champ de confirmation plutôt qu'au formulaire,
    // pour que le message s'affiche sous le bon input.
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, "passwordTooShort")
      .max(72, "passwordTooLong"),
    confirmPassword: z.string().min(1, "confirmPasswordRequired"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "passwordsMismatch",
    path: ["confirmPassword"],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
