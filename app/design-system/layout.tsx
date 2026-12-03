import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Système de design",
  robots: { index: false, follow: false },
};

export default function DesignSystemLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-svh bg-paper text-ink">
      <header className="sticky top-0 z-50 bg-night text-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <p className="font-display text-lg tracking-tight">
            Prestige <span className="italic">Bottles</span>
            <span className="label ml-3 hidden font-mono text-gold sm:inline">Système de design</span>
          </p>
          <Link
            href="/dashboard"
            className="label rounded-sm font-mono text-paper/70 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            ← Tableau de bord
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">{children}</main>
    </div>
  );
}
