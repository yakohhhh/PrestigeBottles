import type { Metadata } from "next";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié | PrestigeBottles",
  description: "Réinitialisez le mot de passe de votre compte PrestigeBottles.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
