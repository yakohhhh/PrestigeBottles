"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/validations/auth";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export function ForgotPasswordForm({ available = false, linkInvalid = false }: { available?: boolean; linkInvalid?: boolean }) {
  const t = useTranslations("auth");
  const backToLogin = (
    <Link href="/login" className="inline-flex items-center gap-1.5 rounded font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-2">
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      {t("forgot.backToLogin")}
    </Link>
  );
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
        eyebrow={t("forgot.eyebrow")}
        title={t("forgot.title")}
        description={t("forgot.notAvailable")}
        footer={backToLogin}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("forgot.useProfile")}
          </p>
          <Button type="button" variant="wine" className="w-full" disabled>
            {t("forgot.submit")}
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
        setFormError(t("errors.tooManyRequests"));
      } else {
        setFormError(t("forgot.unavailable"));
      }
    } catch {
      setFormError(t("errors.network"));
    }
  }

  return (
    <AuthCard
      eyebrow={t("forgot.eyebrow")}
      title={t("forgot.title")}
      description={t("forgot.description")}
      footer={backToLogin}
    >
      <div className="space-y-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {linkInvalid && !sent && !formError ? (
          <FormAlert>{t("forgot.linkInvalid")}</FormAlert>
        ) : null}
        {sent ? (
          // Même message que le compte existe ou non : aucune information sur les comptes.
          <p role="status" className="rounded-md border border-status-good/30 bg-status-good/10 p-4 text-sm leading-relaxed text-foreground">
            {t("forgot.sent")}
          </p>
        ) : null}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("emailLabel")}</FormLabel>
                  <FormControl>
                    <Input {...field} type="email" inputMode="email" autoComplete="email" placeholder={t("emailPlaceholder")} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <SubmitButton isPending={form.formState.isSubmitting} pendingLabel={t("forgot.pending")}>
              {t("forgot.submit")}
            </SubmitButton>
          </form>
        </Form>
      </div>
    </AuthCard>
  );
}
