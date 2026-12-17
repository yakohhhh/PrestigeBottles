"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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
function oauthErrorKey(code: string | undefined) {
  if (!code) return null;
  if (code === "confirmation_failed") return "confirmationFailed" as const;
  if (code === "OAuthAccountNotLinked") return "accountNotLinked" as const;
  return "failed" as const;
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
  const t = useTranslations("auth");
  const oauthKey = oauthErrorKey(oauthError);
  const [formError, setFormError] = useState<string | null>(oauthKey && t(`login.${oauthKey}`));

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
          setFormError(t("login.invalidCredentials"));
          form.setValue("password", "");
          form.setFocus("password");
        } else if (response.status === 403) {
          setFormError(t("login.unconfirmed"));
        } else if (response.status === 429) {
          setFormError(t("errors.tooManyAttempts"));
        } else {
          setFormError(t("errors.unavailable"));
        }
        return;
      }
      // Rattache au compte le panier constitué avant la connexion (#29).
      notifyAuthChange();
      router.push(safeCallbackUrl(callbackUrl));
      router.refresh();
    } catch {
      setFormError(t("errors.network"));
    }
  }

  return (
    <AuthCard
      eyebrow={t("login.eyebrow")}
      title={t("login.title")}
      description={t("login.description")}
      footer={
        <>
          {t("login.noAccount")}{" "}
          <Link
            href="/register"
            className="font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t("login.createAccount")}
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleButton enabled={googleEnabled} callbackUrl={callbackUrl} />

        <div className="flex items-center gap-3" aria-hidden="true">
          <Separator className="flex-1" />
          <span className="label font-mono text-muted-foreground">{t("or")}</span>
          <Separator className="flex-1" />
        </div>

        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
                      autoFocus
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
                  <div className="flex items-center justify-between">
                    <FormLabel>{t("passwordLabel")}</FormLabel>
                    <Link
                      href="/forgot-password"
                      className="rounded text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      {t("login.forgot")}
                    </Link>
                  </div>
                  <FormControl>
                    <PasswordInput {...field} autoComplete="current-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <SubmitButton isPending={isPending} pendingLabel={t("login.pending")}>
              {t("login.submit")}
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
