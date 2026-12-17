import { describe, it, expect } from "vitest"
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  MIN_PASSWORD_LENGTH,
} from "@/lib/validations/auth"
import fr from "@/messages/fr.json"
import es from "@/messages/es.json"

/**
 * Messages d'erreur indexés par champ.
 *
 * Zod remonte TOUTES les erreurs d'un champ (un email vide échoue à la fois sur
 * min(1) et sur email()). zodResolver, lui, ne garde que la PREMIÈRE de chaque
 * champ — c'est donc celle-là, et elle seule, que l'utilisateur voit. Ce helper
 * reproduit ce choix pour que les tests portent sur le message réellement
 * affiché, dans sa version française (les schémas portent des clés, #203).
 */
function errorsOf(result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) {
  if (result.success || !result.error) return {}
  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const field = String(issue.path[0])
    if (!(field in errors)) errors[field] = fr.validation[issue.message as keyof typeof fr.validation] ?? issue.message
  }
  return errors
}

const validRegister = {
  name: "Gabin",
  email: "gabin@exemple.fr",
  password: "motdepasse1",
  confirmPassword: "motdepasse1",
  acceptTerms: true,
  adultDeclaration: true,
  marketingConsent: false,
}

describe("loginSchema", () => {
  it("accepts valid credentials", () => {
    const result = loginSchema.safeParse({
      email: "gabin@exemple.fr",
      password: "x",
    })
    expect(result.success).toBe(true)
  })

  it("rejects a malformed email", () => {
    const result = loginSchema.safeParse({ email: "pas-un-email", password: "x" })
    expect(result.success).toBe(false)
    expect(errorsOf(result).email).toMatch(/invalide/i)
  })

  it("rejects an empty password", () => {
    const result = loginSchema.safeParse({ email: "gabin@exemple.fr", password: "" })
    expect(result.success).toBe(false)
    expect(errorsOf(result).password).toMatch(/requis/i)
  })

  // Un compte créé avant un durcissement de la règle doit rester connectable :
  // la longueur minimale ne s'applique qu'à l'inscription.
  it("does not enforce a minimum length on login", () => {
    const result = loginSchema.safeParse({ email: "gabin@exemple.fr", password: "abc" })
    expect(result.success).toBe(true)
  })

  it("normalises the email like the backend does", () => {
    const result = loginSchema.safeParse({
      email: "  Gabin@Exemple.FR  ",
      password: "x",
    })
    expect(result.success && result.data.email).toBe("gabin@exemple.fr")
  })
})

describe("registerSchema", () => {
  it("accepts a valid payload", () => {
    expect(registerSchema.safeParse(validRegister).success).toBe(true)
  })

  it("rejects an empty name as required by the active API", () => {
    const result = registerSchema.safeParse({ ...validRegister, name: "" })
    expect(result.success).toBe(false)
  })

  // Doit rester aligné sur MIN_PASSWORD_LENGTH de backend/src/auth/dto/register.dto.ts :
  // une divergence produirait un 400 que le formulaire n'aurait pas anticipé.
  it(`rejects a password shorter than ${MIN_PASSWORD_LENGTH} characters`, () => {
    const short = "a".repeat(MIN_PASSWORD_LENGTH - 1)
    const result = registerSchema.safeParse({
      ...validRegister,
      password: short,
      confirmPassword: short,
    })
    expect(result.success).toBe(false)
    expect(errorsOf(result).password).toContain(String(MIN_PASSWORD_LENGTH))
    // Le seuil est écrit en toutes lettres dans les deux catalogues.
    expect(es.validation.passwordTooShort).toContain(String(MIN_PASSWORD_LENGTH))
  })

  it(`accepts a password of exactly ${MIN_PASSWORD_LENGTH} characters`, () => {
    const exact = "a".repeat(MIN_PASSWORD_LENGTH)
    const result = registerSchema.safeParse({
      ...validRegister,
      password: exact,
      confirmPassword: exact,
    })
    expect(result.success).toBe(true)
  })

  it("attaches the mismatch error to confirmPassword, not to the form", () => {
    const result = registerSchema.safeParse({
      ...validRegister,
      confirmPassword: "autrechose1",
    })
    expect(result.success).toBe(false)
    expect(errorsOf(result).confirmPassword).toMatch(/ne correspondent pas/i)
  })

  it("requires the terms checkbox", () => {
    const result = registerSchema.safeParse({ ...validRegister, acceptTerms: false })
    expect(result.success).toBe(false)
    expect(errorsOf(result).acceptTerms).toMatch(/conditions/i)
  })

  it("requires the majority declaration (#206)", () => {
    const result = registerSchema.safeParse({ ...validRegister, adultDeclaration: false })
    expect(result.success).toBe(false)
    expect(errorsOf(result).adultDeclaration).toMatch(/18 ans/i)
  })

  // bcrypt tronque silencieusement au-delà de 72 octets : mieux vaut refuser
  // que de laisser croire à l'utilisateur que la fin de son mot de passe compte.
  it("rejects a password longer than 72 characters", () => {
    const long = "a".repeat(73)
    const result = registerSchema.safeParse({
      ...validRegister,
      password: long,
      confirmPassword: long,
    })
    expect(result.success).toBe(false)
  })
})

describe("forgotPasswordSchema", () => {
  it("accepts a valid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "gabin@exemple.fr" }).success).toBe(true)
  })

  it("rejects an empty email", () => {
    const result = forgotPasswordSchema.safeParse({ email: "" })
    expect(result.success).toBe(false)
    expect(errorsOf(result).email).toMatch(/requise/i)
  })
})
