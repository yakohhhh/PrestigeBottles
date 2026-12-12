import { LegalFooter } from "@/components/legal/legal-footer";

/** Catalogue et fiches produit : pages publiques indexées, liées aux pages légales (LSSI art. 10, #321). */
export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LegalFooter className="border-t border-line bg-paper" />
    </>
  );
}
