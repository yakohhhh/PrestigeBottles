"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";

import { loginSchema, type LoginValues } from "@/lib/validations/auth";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { GoogleButton } from "@/components/auth/google-button";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";

// Erreurs renvoyées par NextAuth dans l'URL (échec d'un flux OAuth).
function oauthErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  if (code === "OAuthAccountNotLinked") {
    return "Un compte existe déjà avec cette adresse email. Connectez-vous avec votre mot de passe.";
  }
  return "La connexion a échoué. Veuillez réessayer.";
}

export function LoginForm({
  callbackUrl,
  oauthError,
}: {
  callbackUrl: string;
  oauthError?: string;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(
    oauthErrorMessage(oauthError),
  );

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    // Valide au blur puis en direct une fois le champ touché : moins agressif
    // qu'une validation à chaque frappe dès le départ.
    mode: "onTouched",
  });

  const isPending = form.formState.isSubmitting;

  async function onSubmit(values: LoginValues) {
    setFormError(null);

    // redirect: false — sans ça, NextAuth redirigerait lui-même vers une page
    // d'erreur et on perdrait la possibilité d'afficher le message dans le
    // formulaire.
    const result = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (!result || result.error) {
      // Message volontairement générique : préciser si c'est l'email ou le mot
      // de passe qui est faux permettrait d'énumérer les comptes existants.
      setFormError("Email ou mot de passe incorrect.");
      form.setValue("password", "");
      form.setFocus("password");
      return;
    }

    router.push(callbackUrl);
    // Indispensable : rafraîchit les Server Components pour qu'ils voient la
    // nouvelle session (sans ça, le layout garderait l'état "déconnecté").
    router.refresh();
  }

  return (
    <AuthCard
      eyebrow="Espace membre"
      title="Connexion"
      description="Accédez à la valorisation de votre cave."
      footer={
        <>
          Pas encore de compte&nbsp;?{" "}
          <Link
            href="/register"
            className="font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Créer un compte
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleButton callbackUrl={callbackUrl} disabled={isPending} />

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
                      autoFocus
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
                  <div className="flex items-center justify-between">
                    <FormLabel>Mot de passe</FormLabel>
                    <Link
                      href="/forgot-password"
                      className="rounded text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      Mot de passe oublié&nbsp;?
                    </Link>
                  </div>
                  <FormControl>
                    <PasswordInput {...field} autoComplete="current-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <SubmitButton isPending={isPending} pendingLabel="Connexion en cours…">
              Se connecter
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
