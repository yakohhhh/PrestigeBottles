import type { Metadata } from "next";

import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { RegisterForm } from "./register-form";
import { googleAvailable } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: "Créer un compte",
  description: "Créez votre compte PrestigeBottles et estimez la valeur de votre cave.",
  alternates: { canonical: "/register" },
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; redirect?: string | string[] }>;
}) {
  const params = await searchParams;

  return <RegisterForm callbackUrl={safeCallbackUrl(params.callbackUrl ?? params.redirect)} googleEnabled={await googleAvailable()} />;
}
