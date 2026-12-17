import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { RegisterForm } from "./register-form";
import { googleAvailable } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.meta");
  return { title: t("registerTitle"), description: t("registerDescription"), alternates: { canonical: "/register" } };
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; redirect?: string | string[] }>;
}) {
  const params = await searchParams;

  return <RegisterForm callbackUrl={safeCallbackUrl(params.callbackUrl ?? params.redirect)} googleEnabled={await googleAvailable()} />;
}
