"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, MailCheck } from "lucide-react";

import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from "@/lib/validations/auth";
import { Input } from "@/components/ui/input";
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
import { SubmitButton } from "@/components/auth/submit-button";

export function ForgotPasswordForm() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  const isPending = form.formState.isSubmitting;

  async function onSubmit(values: ForgotPasswordValues) {
    setFormError(null);

    // TODO(#24) — En attente de la route backend `POST /api/auth/forgot-password`.
    // Le ticket #23 ne fournit ni envoi d'email ni table de jetons de
    // réinitialisation : ce flux n'est donc PAS fonctionnel de bout en bout.
    // Le remplacement se fera ici, sans changement d'interface :
    //
    //   const response = await fetch("/api/auth/forgot-password", {
    //     method: "POST",
    //     headers: { "Content-Type": "application/json" },
    //     body: JSON.stringify({ email: values.email }),
    //   });
    //   if (!response.ok) { setFormError("…"); return; }
    //
    // ⚠️ Côté API, répondre 200 même si l'email est inconnu, et faire l'envoi
    // en arrière-plan : un 404 permettrait d'énumérer les comptes.
    try {
      await new Promise((resolve) => setTimeout(resolve, 600));
      setSubmittedEmail(values.email);
    } catch {
      setFormError("L'envoi a échoué. Veuillez réessayer.");
    }
  }

  const backToLogin = (
    <Link
      href="/login"
      className="inline-flex items-center gap-1.5 font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      Retour à la connexion
    </Link>
  );

  if (submittedEmail) {
    return (
      <AuthCard
        eyebrow="Réinitialisation"
        title="Vérifiez votre boîte mail"
        footer={backToLogin}
      >
        <div className="space-y-5">
          <div className="flex size-12 items-center justify-center rounded-full bg-olive/10">
            <MailCheck className="size-6 text-olive" aria-hidden="true" />
          </div>

          {/* Message volontairement non-énumérant : il ne confirme jamais
              qu'un compte existe pour cette adresse. */}
          <FormAlert variant="success">
            Si un compte est associé à{" "}
            <strong className="font-semibold">{submittedEmail}</strong>, un lien
            de réinitialisation vient d&apos;être envoyé.
          </FormAlert>

          <p className="text-sm text-muted-foreground">
            Le lien expire au bout d&apos;une heure. Pensez à vérifier vos
            courriers indésirables.
          </p>

          <button
            type="button"
            onClick={() => {
              setSubmittedEmail(null);
              form.reset();
            }}
            className="rounded text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Essayer avec une autre adresse
          </button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      eyebrow="Réinitialisation"
      title="Mot de passe oublié"
      description="Saisissez votre adresse email : nous vous enverrons un lien pour définir un nouveau mot de passe."
      footer={backToLogin}
    >
      <div className="space-y-5">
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

            <SubmitButton isPending={isPending} pendingLabel="Envoi en cours…">
              Envoyer le lien
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
