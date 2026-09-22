import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Page 404 globale (#68). */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface-bg px-4 text-center">
      <p className="text-6xl font-bold text-wine">404</p>
      <h1 className="text-2xl font-semibold text-charcoal">Page introuvable</h1>
      <p className="max-w-md text-sm text-neutral-500">
        La page que vous cherchez n&apos;existe pas ou a été déplacée.
      </p>
      <div className="flex gap-3">
        <Button variant="wine" asChild>
          <Link href="/">Retour à l&apos;accueil</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Mon tableau de bord</Link>
        </Button>
      </div>
    </main>
  );
}
