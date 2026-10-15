import type { Metadata } from "next";

import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { LoginForm } from "./login-form";
import { googleAvailable } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous pour accéder à la valorisation de votre cave.",
  alternates: { canonical: "/login" },
};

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
