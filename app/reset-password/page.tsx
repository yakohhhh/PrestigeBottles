import type { Metadata } from "next";

import { usesSupabaseAuth } from "@/backend/src/auth/supabase-auth";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Nouveau mot de passe | PrestigeBottles",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Atteinte via le lien de réinitialisation (#24) : le callback PKCE a ouvert une
 * session de récupération. Hors du groupe (auth), dont la mise en page renvoie
 * tout utilisateur connecté vers le tableau de bord. `proxy.ts` exige une session.
 */
export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-svh place-items-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <ResetPasswordForm available={usesSupabaseAuth()} />
      </div>
    </main>
  );
}
