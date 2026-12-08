"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

// Champ mot de passe avec bascule afficher/masquer.
// Les props reçues (id, aria-describedby, aria-invalid injectés par
// <FormControl>) sont transmises à l'<input>, pas au conteneur : c'est ce qui
// garde le lien label ↔ champ ↔ message d'erreur intact pour les lecteurs
// d'écran.
function PasswordInput({
  className,
  ...props
}: React.ComponentProps<"input">) {
  const [visible, setVisible] = React.useState(false);
  const t = useTranslations("auth");

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pr-10", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        // aria-pressed communique l'état de la bascule ; aria-label donne à
        // l'action un nom lisible, l'icône seule n'en ayant aucun.
        aria-pressed={visible}
        aria-label={visible ? t("hidePassword") : t("showPassword")}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        // Le champ reste atteignable au clavier via Tab ; ce bouton vient juste
        // après, ce qui est l'ordre attendu.
        tabIndex={0}
      >
        {visible ? (
          <EyeOff className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export { PasswordInput };
