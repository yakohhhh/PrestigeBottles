import type { Metadata } from "next";

import { usesSupabaseAuth } from "@/backend/src/auth/supabase-auth";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié | PrestigeBottles",
  description: "Réinitialisez le mot de passe de votre compte PrestigeBottles.",
};

// La disponibilité dépend de la configuration lue à l'exécution (Supabase ou mode démo).
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm available={usesSupabaseAuth()} />;
}
