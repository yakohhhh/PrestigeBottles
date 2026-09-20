"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";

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

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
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

    // 1. Création du compte (app/api/register/route.ts)
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: values.email,
        password: values.password,
        name: values.name || undefined,
      }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;

      // 409 : email déjà pris → on rattache l'erreur au champ concerné plutôt
      // que de l'afficher en haut du formulaire, l'utilisateur voit
      // directement quoi corriger.
      if (response.status === 409) {
        form.setError("email", {
          message: payload?.error ?? "Un compte existe déjà avec cet email.",
        });
        form.setFocus("email");
        return;
      }

      setFormError(
        payload?.error ?? "La création du compte a échoué. Veuillez réessayer.",
      );
      return;
    }

    // 2. Connexion automatique dans la foulée : demander à l'utilisateur de
    // ressaisir ses identifiants juste après l'inscription serait inutile.
    const result = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (!result || result.error) {
      // Cas limite : le compte est bien créé mais la connexion échoue.
      // On ne renvoie surtout pas vers /register, ce qui donnerait un 409.
      router.push("/login");
      return;
    }

    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <AuthCard
      eyebrow="Rejoignez-nous"
      title="Créer un compte"
      description="Quelques secondes suffisent pour estimer votre cave."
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
        <GoogleButton callbackUrl={callbackUrl} label="S'inscrire avec Google" disabled={isPending} />

        <div className="relative">
          <Separator />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-3 text-xs uppercase tracking-wider text-muted-foreground">
            ou
          </span>
        </div>

        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Nom{" "}
                    <span className="font-normal text-muted-foreground">
                      (facultatif)
                    </span>
                  </FormLabel>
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

            <SubmitButton isPending={isPending} pendingLabel="Création du compte en cours…">
              Créer mon compte
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
