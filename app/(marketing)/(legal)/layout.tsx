import type { Metadata } from "next";
import { LegalFooter } from "@/components/legal/legal-footer";

// Textes provisoires, non relus par un juriste (#37, #207) : hors index jusqu'à la relecture consignée.
export const metadata: Metadata = { robots: { index: false, follow: true } };

/** Chaque page légale mène aux autres (#321). */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LegalFooter className="border-t border-line bg-paper" />
    </>
  );
}
