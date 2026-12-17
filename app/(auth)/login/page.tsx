import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { LoginForm } from "./login-form";
import { googleAvailable } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.meta");
  return { title: t("loginTitle"), description: t("loginDescription"), alternates: { canonical: "/login" } };
}

// Les searchParams sont lus côté serveur puis passés en props : ça évite
// useSearchParams() côté client, qui imposerait une frontière <Suspense>.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; redirect?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <LoginForm
      callbackUrl={safeCallbackUrl(params.callbackUrl ?? params.redirect)}
      oauthError={error}
      googleEnabled={await googleAvailable()}
    />
  );
}
