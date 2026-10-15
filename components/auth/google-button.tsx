"use client";

import { useId, useState } from "react";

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

export function GoogleButton({ label = "Continuer avec Google", enabled = false, callbackUrl = '/dashboard' }: { label?: string; enabled?: boolean; callbackUrl?: string }) {
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function signIn() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callbackUrl }) });
      const result = await response.json();
      if (!response.ok || typeof result.url !== 'string') throw new Error('OAuth unavailable');
      window.location.assign(result.url);
    } catch {
      setError('La connexion Google est indisponible. Veuillez réessayer plus tard.');
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full gap-2" disabled={!enabled || pending} onClick={signIn} aria-describedby={!enabled ? descriptionId : undefined}>
        <GoogleLogo />
        {pending ? 'Redirection vers Google…' : label}
      </Button>
      {!enabled && <p id={descriptionId} className="text-center text-xs text-muted-foreground">
        La connexion avec Google n&apos;est pas encore disponible.
      </p>}
      {error && <p role="alert" className="text-center text-xs text-destructive">{error}</p>}
    </div>
  );
}
