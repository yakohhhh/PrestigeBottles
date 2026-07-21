"use client";

import { SessionProvider } from "next-auth/react";

// SessionProvider est un composant client : il expose la session à toute l'app
// via le hook useSession() (utilisé par le front pour afficher l'user connecté).
export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
