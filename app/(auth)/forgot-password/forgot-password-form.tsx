"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/validations/auth";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const backToLogin = (
  <Link href="/login" className="inline-flex items-center gap-1.5 rounded font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-2">
    <ArrowLeft className="size-3.5" aria-hidden="true" />
    Retour à la connexion
  </Link>
);

export function ForgotPasswordForm({ available = false, linkInvalid = false }: { available?: boolean; linkInvalid?: boolean }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  if (!available) {
    return (
      <AuthCard
        eyebrow="Réinitialisation"
        title="Mot de passe oublié"
        description="La réinitialisation par e-mail n'est pas encore disponible."
        footer={backToLogin}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Si vous êtes déjà connecté, vous pouvez changer votre mot de passe depuis votre profil.
          </p>
          <Button type="button" variant="wine" className="w-full" disabled>
            Envoyer un lien de réinitialisation
          </Button>
        </div>
      </AuthCard>
    );
  }

  async function onSubmit(values: ForgotPasswordValues) {
    setFormError(null);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (response.ok) {
        setSent(true);
        form.reset();
      } else if (response.status === 429) {
        setFormError("Trop de demandes. Veuillez patienter avant de réessayer.");
      } else {
        setFormError("La réinitialisation est temporairement indisponible. Réessayez plus tard.");
      }
    } catch {
      setFormError("Impossible de contacter le serveur. Réessayez plus tard.");
    }
  }

  return (
    <AuthCard
      eyebrow="Réinitialisation"
      title="Mot de passe oublié"
      description="Recevez un lien pour choisir un nouveau mot de passe."
      footer={backToLogin}
    >
      <div className="space-y-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {linkInvalid && !sent && !formError ? (
          <FormAlert>
            Ce lien de réinitialisation n&apos;est plus valable : il a expiré, a déjà servi ou a été ouvert dans un autre
            navigateur. Demandez-en un nouveau depuis le navigateur dans lequel vous ouvrirez l&apos;e-mail.
          </FormAlert>
        ) : null}
        {sent ? (
          // Même message que le compte existe ou non : aucune information sur les comptes.
          <p role="status" className="rounded-md border border-status-good/30 bg-status-good/10 p-4 text-sm leading-relaxed text-foreground">
            Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d&apos;être envoyé. Ouvrez le lien dans ce même navigateur ; il expire rapidement.
          </p>
        ) : null}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Adresse email</FormLabel>
                  <FormControl>
                    <Input {...field} type="email" inputMode="email" autoComplete="email" placeholder="vous@exemple.fr" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <SubmitButton isPending={form.formState.isSubmitting} pendingLabel="Envoi en cours…">
              Envoyer un lien de réinitialisation
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
