import type { Metadata } from "next";

// Textes provisoires, non relus par un juriste (#37, #207) : hors index jusqu'à la relecture consignée.
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
