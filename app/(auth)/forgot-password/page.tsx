import type { Metadata } from "next";

import { usesSupabaseAuth } from "@/backend/src/auth/supabase-auth";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié",
  description: "Réinitialisez le mot de passe de votre compte PrestigeBottles.",
  alternates: { canonical: "/forgot-password" },
};

// La disponibilité dépend de la configuration lue à l'exécution (Supabase ou mode démo).
export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  const code = Array.isArray(error) ? error[0] : error;
  // `link_invalid` : posé par le callback ou le proxy quand le lien reçu ne peut
  // plus ouvrir de session de récupération.
  return <ForgotPasswordForm available={usesSupabaseAuth()} linkInvalid={code === "link_invalid"} />;
}
