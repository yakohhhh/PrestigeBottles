import { z } from "zod";

// Source de vérité de la validation côté client.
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
  .min(1, "L'adresse email est requise.")
  .max(254, "L'adresse email est trop longue.")
  .email("Format d'adresse email invalide.");

export const loginSchema = z.object({
  email,
  // Pas de contrainte de longueur à la connexion : un compte créé avant un
  // durcissement de la règle doit toujours pouvoir se connecter.
  password: z.string().min(1, "Le mot de passe est requis.").max(72, "Le mot de passe est trop long."),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Le nom est requis.")
      .max(100, "Le nom ne peut pas dépasser 100 caractères."),
    email,
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
      )
      .max(72, "Le mot de passe ne peut pas dépasser 72 caractères."),
    confirmPassword: z.string().min(1, "Veuillez confirmer votre mot de passe."),
    // boolean + refine plutôt que z.literal(true) : le type inféré reste
    // `boolean`, ce qui permet d'avoir `false` en valeur par défaut du
    // formulaire sans erreur de typage.
    acceptTerms: z
      .boolean()
      .refine((checked) => checked === true, {
        message: "Vous devez accepter les conditions d'utilisation.",
      }),
    // #206 : aligné sur RegisterDto (@Equals(true)).
    adultDeclaration: z
      .boolean()
      .refine((checked) => checked === true, {
        message: "Vous devez déclarer avoir 18 ans ou plus.",
      }),
    marketingConsent: z.boolean(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas.",
    // Rattache l'erreur au champ de confirmation plutôt qu'au formulaire,
    // pour que le message s'affiche sous le bon input.
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
      )
      .max(72, "Le mot de passe ne peut pas dépasser 72 caractères."),
    confirmPassword: z.string().min(1, "Veuillez confirmer votre mot de passe."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
