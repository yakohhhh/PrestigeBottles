import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";

export function ForgotPasswordForm() {
  return (
    <AuthCard
      eyebrow="Réinitialisation"
      title="Mot de passe oublié"
      description="La réinitialisation par e-mail n'est pas encore disponible."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 rounded font-medium text-wine underline-offset-4 hover:underline focus-visible:outline-2">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Retour à la connexion
        </Link>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Si vous êtes déjà connecté, vous pouvez changer votre mot de passe depuis votre profil.
        </p>
        <Button type="button" variant="wine" className="w-full" disabled>
          Envoyer un lien de réinitialisation
        </Button>
      </div>
    </AuthCard>
  );
}
