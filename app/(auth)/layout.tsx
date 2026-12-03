import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { getSession } from "@/lib/auth/server";

export const metadata: Metadata = {
  // noindex : les pages d'auth n'ont aucune raison d'être référencées.
  robots: { index: false, follow: false },
};

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Un utilisateur déjà connecté n'a rien à faire sur /login ou /register.
  // Le proxy ne couvre que /dashboard : cette garde-là est donc bien nécessaire.
  const session = await getSession();
  if (session) redirect("/dashboard");

  return <AuthShell>{children}</AuthShell>;
}
