import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { usesSupabaseAuth } from "@/backend/src/auth/supabase-auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.meta");
  return { title: t("resetTitle"), robots: { index: false, follow: false } };
}

export const dynamic = "force-dynamic";

/**
 * Atteinte via le lien de réinitialisation (#24) : le callback PKCE a ouvert une
 * session de récupération. Hors du groupe (auth), dont la mise en page renvoie
 * tout utilisateur connecté vers le tableau de bord. `proxy.ts` exige une session.
 */
export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <ResetPasswordForm available={usesSupabaseAuth()} />
    </AuthShell>
  );
}
