import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DesignSystemLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface-bg">
      <header className="border-b border-surface-border bg-white sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-charcoal">
            PrestigeBottles Design System
          </h1>
          <Link
            href="/dashboard"
            className="text-sm text-slate hover:text-charcoal transition-colors"
          >
            &larr; Back to Dashboard
          </Link>
        </div>
      </header>
      <main className="container mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
