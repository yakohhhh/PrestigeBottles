"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { notifyAuthChange } from "@/lib/auth/auth-events";
import { safeCallbackUrl } from "@/lib/safe-callback-url";

import { registerSchema, type RegisterValues } from "@/lib/validations/auth";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { GoogleButton } from "@/components/auth/google-button";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrength } from "@/components/auth/password-strength";
import { SubmitButton } from "@/components/auth/submit-button";

export function RegisterForm({ callbackUrl, googleEnabled = false }: { callbackUrl: string; googleEnabled?: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
      adultDeclaration: false,
      marketingConsent: false,
    },
    mode: "onTouched",
  });

  const isPending = form.formState.isSubmitting;
  // useWatch plutôt que form.watch() : ce dernier renvoie une fonction que le
  // React Compiler ne peut pas mémoïser, ce qui lui fait abandonner la
  // compilation de tout le composant.
  const passwordValue = useWatch({ control: form.control, name: "password" });

  async function onSubmit(values: RegisterValues) {
    setFormError(null);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          password: values.password,
          adultDeclaration: values.adultDeclaration,
          marketingConsent: values.marketingConsent,
          callbackUrl,
        }),
      });
      if (!response.ok) {
        if (response.status === 409) {
          form.setError("email", { message: "Impossible de créer un compte avec cette adresse." });
          form.setFocus("email");
        } else if (response.status === 429) {
          setFormError("Trop de tentatives. Veuillez patienter avant de réessayer.");
        } else if (response.status === 400) {
          const payload = await response.json().catch(() => null);
          setFormError(typeof payload?.message === "string" ? payload.message : "Vérifiez les informations saisies.");
        } else {
          setFormError("La création du compte est indisponible. Veuillez réessayer plus tard.");
        }
        return;
      }
      const result = await response.json();
      if (result.requiresEmailConfirmation) {
        setConfirmationSent(true);
        form.reset();
        return;
      }
      // Compte ouvert et connecté : le panier constitué avant l'inscription lui
      // est rattaché (#29), comme à la connexion.
      notifyAuthChange();
      router.push(safeCallbackUrl(callbackUrl));
      router.refresh();
    } catch {
      setFormError("Impossible de contacter le serveur. Réessayez plus tard.");
    }
  }

  return (
    <AuthCard
      eyebrow="Rejoignez-nous"
      title="Créer un compte"
      description="Quelques secondes, puis votre première estimation."
      footer={
        <>
          Vous avez déjà un compte&nbsp;?{" "}
          <Link
            href="/login"
            className="font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Se connecter
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleButton label="S'inscrire avec Google" enabled={googleEnabled} callbackUrl={callbackUrl} />

        <div className="flex items-center gap-3" aria-hidden="true">
          <Separator className="flex-1" />
          <span className="label font-mono text-muted-foreground">ou</span>
          <Separator className="flex-1" />
        </div>

        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {confirmationSent && <p role="status" className="rounded-md border border-status-good/30 bg-status-good/10 p-4 text-sm leading-relaxed text-foreground">
          Consultez votre boîte mail pour confirmer votre adresse. Ouvrez le lien dans ce même navigateur, puis connectez-vous. Si le compte existe déjà, utilisez la connexion.
        </p>}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nom</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value ?? ""}
                      autoComplete="name"
                      placeholder="Jean Dupont"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Adresse email</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="vous@exemple.fr"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mot de passe</FormLabel>
                  <FormControl>
                    <PasswordInput {...field} autoComplete="new-password" />
                  </FormControl>
                  <PasswordStrength value={passwordValue} />
                  <FormDescription>8 caractères minimum.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirmer le mot de passe</FormLabel>
                  <FormControl>
                    <PasswordInput {...field} autoComplete="new-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="acceptTerms"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-start gap-2.5">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        onBlur={field.onBlur}
                        className="mt-0.5"
                      />
                    </FormControl>
                    <FormLabel className="text-sm font-normal leading-snug text-muted-foreground">
                      J&apos;accepte les conditions d&apos;utilisation et la
                      politique de confidentialité.
                    </FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="adultDeclaration"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-start gap-2.5">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        onBlur={field.onBlur}
                        className="mt-0.5"
                      />
                    </FormControl>
                    <FormLabel lang="es" className="text-sm font-normal leading-snug text-muted-foreground">
                      Declaro ser mayor de 18 años.
                    </FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="marketingConsent"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-start gap-2.5">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        onBlur={field.onBlur}
                        className="mt-0.5"
                      />
                    </FormControl>
                    <FormLabel className="text-sm font-normal leading-snug text-muted-foreground">
                      J&apos;accepte de recevoir des e-mails promotionnels (facultatif).
                    </FormLabel>
                  </div>
                </FormItem>
              )}
            />

            <SubmitButton isPending={isPending} pendingLabel="Création du compte en cours…">
              Créer mon compte
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
