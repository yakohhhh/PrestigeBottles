"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { resetPasswordSchema, type ResetPasswordValues } from "@/lib/validations/auth";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrength } from "@/components/auth/password-strength";
import { SubmitButton } from "@/components/auth/submit-button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const linkClass = "font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-2";

/**
 * Le lien reçu est à usage unique : pour en demander un autre, la session de
 * récupération est d'abord fermée (la page /forgot-password renvoie les
 * utilisateurs connectés vers le tableau de bord).
 */
async function requestNewLink() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/forgot-password");
}

export function ResetPasswordForm({ available = false }: { available?: boolean }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [done, setDone] = useState(false);
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
    mode: "onTouched",
  });
  const passwordValue = useWatch({ control: form.control, name: "password" });

  async function onSubmit(values: ResetPasswordValues) {
    setFormError(null);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: values.password }),
      });
      if (response.ok) {
        setDone(true);
        form.reset();
        return;
      }
      const payload = await response.json().catch(() => null);
      if (response.status === 429) {
        setFormError("Trop de tentatives. Veuillez patienter avant de réessayer.");
      } else if (response.status === 401 || response.status === 403) {
        setExpired(true);
        setFormError("Ce lien n'est plus valable. Demandez un nouveau lien de réinitialisation.");
      } else if (response.status === 400 && typeof payload?.message === "string") {
        setFormError(payload.message);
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
      title="Nouveau mot de passe"
      description={available ? "Choisissez le mot de passe de votre compte." : "La réinitialisation par e-mail n'est pas encore disponible."}
      footer={
        // Sans réinitialisation par e-mail (mode démo), ce bouton ne ferait que déconnecter.
        available && !done ? (
          <button type="button" onClick={requestNewLink} className={linkClass}>
            Demander un nouveau lien
          </button>
        ) : undefined
      }
    >
      {done ? (
        <p role="status" className="rounded-md border border-status-good/30 bg-status-good/10 p-4 text-sm leading-relaxed text-foreground">
          Votre mot de passe a été modifié.{" "}
          <Link href="/dashboard" className={linkClass}>Accéder à mon espace</Link>
        </p>
      ) : available ? (
        <div className="space-y-4">
          {formError ? <FormAlert>{formError}</FormAlert> : null}
          {expired ? (
            <button type="button" onClick={requestNewLink} className={linkClass}>
              Recevoir un nouveau lien
            </button>
          ) : null}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nouveau mot de passe</FormLabel>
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
              <SubmitButton isPending={form.formState.isSubmitting} pendingLabel="Enregistrement…">
                Enregistrer le mot de passe
              </SubmitButton>
            </form>
          </Form>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Si vous êtes connecté, vous pouvez changer votre mot de passe depuis votre profil.
        </p>
      )}
    </AuthCard>
  );
}
