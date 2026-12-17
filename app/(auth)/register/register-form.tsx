"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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

const legalLink = "text-wine underline underline-offset-2";

export function RegisterForm({ callbackUrl, googleEnabled = false }: { callbackUrl: string; googleEnabled?: boolean }) {
  const router = useRouter();
  const t = useTranslations("auth");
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
          form.setError("email", { message: "emailUnavailable" });
          form.setFocus("email");
        } else if (response.status === 429) {
          setFormError(t("errors.tooManyAttempts"));
        } else if (response.status === 400) {
          const payload = await response.json().catch(() => null);
          setFormError(t(payload?.code === "weak_password" ? "errors.weakPassword" : "register.checkInput"));
        } else {
          setFormError(t("register.unavailable"));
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
      setFormError(t("errors.network"));
    }
  }

  return (
    <AuthCard
      eyebrow={t("register.eyebrow")}
      title={t("register.title")}
      description={t("register.description")}
      footer={
        <>
          {t("register.hasAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t("register.signIn")}
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleButton label={t("google.signUp")} enabled={googleEnabled} callbackUrl={callbackUrl} />

        <div className="flex items-center gap-3" aria-hidden="true">
          <Separator className="flex-1" />
          <span className="label font-mono text-muted-foreground">{t("or")}</span>
          <Separator className="flex-1" />
        </div>

        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {confirmationSent && <p role="status" className="rounded-md border border-status-good/30 bg-status-good/10 p-4 text-sm leading-relaxed text-foreground">
          {t("register.confirmationSent")}
        </p>}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("register.nameLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value ?? ""}
                      autoComplete="name"
                      placeholder={t("register.namePlaceholder")}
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
                  <FormLabel>{t("emailLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder={t("emailPlaceholder")}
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
                  <FormLabel>{t("passwordLabel")}</FormLabel>
                  <FormControl>
                    <PasswordInput {...field} autoComplete="new-password" />
                  </FormControl>
                  <PasswordStrength value={passwordValue} />
                  <FormDescription>{t("passwordHint")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("confirmPasswordLabel")}</FormLabel>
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
                      {/* Ouverts dans un onglet : le formulaire garde sa saisie (#37). */}
                      {t.rich("register.acceptTerms", {
                        terms: (chunks) => <Link href="/terminos-de-uso" target="_blank" className={legalLink}>{chunks}</Link>,
                        privacy: (chunks) => <Link href="/privacidad" target="_blank" className={legalLink}>{chunks}</Link>,
                      })}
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
                    {/* Déclaration légale (#206) : en espagnol dans les deux langues. */}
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
                      {t("register.marketing")}
                    </FormLabel>
                  </div>
                </FormItem>
              )}
            />

            {/* Información básica, première couche de l'information RGPD (LOPDGDD art. 11, #37). */}
            <section aria-labelledby="register-basic-info" className="rounded-md border border-border px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <h2 id="register-basic-info" className="mb-1 font-medium text-foreground">{t("register.basicInfoTitle")}</h2>
              <p>
                {t.rich("register.basicInfo", {
                  b: (chunks) => <strong className="font-medium text-foreground">{chunks}</strong>,
                  privacy: (chunks) => <Link href="/privacidad" target="_blank" className={legalLink}>{chunks}</Link>,
                })}
              </p>
            </section>

            <SubmitButton isPending={isPending} pendingLabel={t("register.pending")}>
              {t("register.submit")}
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
