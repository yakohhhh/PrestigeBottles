"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

// Logo Google en SVG inline : la CSP du projet (lib/security-headers.ts)
// n'autorise pas images tierces depuis google.com, et un SVG inline évite
// en plus une requête réseau.
function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.26a12 12 0 0 0 0 10.77l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.1C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

export function GoogleButton({
  callbackUrl = "/dashboard",
  label = "Continuer avec Google",
  disabled,
}: {
  callbackUrl?: string;
  label?: string;
  disabled?: boolean;
}) {
  const [isPending, setIsPending] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full gap-2"
      // On ne remet jamais isPending à false en cas de succès : la navigation
      // vers Google fait disparaître la page. Le spinner reste donc affiché
      // pendant toute la redirection, ce qui est le comportement voulu.
      onClick={() => {
        setIsPending(true);
        void signIn("google", { callbackUrl }).catch(() => setIsPending(false));
      }}
      disabled={disabled || isPending}
      aria-busy={isPending}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <GoogleLogo />
      )}
      {label}
    </Button>
  );
}
