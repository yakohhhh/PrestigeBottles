"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { notifyAuthChange } from "@/lib/auth/auth-events";
import { safeCallbackUrl } from "@/lib/safe-callback-url";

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

// Codes publics contrôlés par notre callback ; aucun message brut du fournisseur.
function oauthErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  if (code === 'confirmation_failed') return "Le lien a expiré, a déjà été utilisé ou a été ouvert dans un autre navigateur. Réessayez depuis le navigateur utilisé pour vous inscrire.";
  if (code === "OAuthAccountNotLinked") {
    return "Un compte existe déjà avec cette adresse email. Connectez-vous avec votre mot de passe.";
  }
  return "La connexion a échoué. Veuillez réessayer.";
}

export function LoginForm({
  callbackUrl,
  oauthError,
  googleEnabled = false,
}: {
  callbackUrl: string;
  oauthError?: string;
  googleEnabled?: boolean;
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

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        if (response.status === 401) {
          setFormError("Email ou mot de passe incorrect.");
          form.setValue("password", "");
          form.setFocus("password");
        } else if (response.status === 403) {
          setFormError("Confirmez votre adresse email avec le lien reçu avant de vous connecter.");
        } else if (response.status === 429) {
          setFormError("Trop de tentatives. Veuillez patienter avant de réessayer.");
        } else {
          setFormError("Le service est temporairement indisponible. Veuillez réessayer plus tard.");
        }
        return;
      }
      // Rattache au compte le panier constitué avant la connexion (#29).
      notifyAuthChange();
      router.push(safeCallbackUrl(callbackUrl));
      router.refresh();
    } catch {
      setFormError("Impossible de contacter le serveur. Réessayez plus tard.");
    }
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
        <GoogleButton enabled={googleEnabled} callbackUrl={callbackUrl} />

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
