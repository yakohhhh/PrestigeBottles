import { SiteHeader } from "@/components/landing/site-header";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";
import { CONTENT_ID, SkipLink } from "@/components/ui/skip-link";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <SkipLink label="Aller au contenu" />
      <SiteHeader />
      <AccessibilityPopup />
      <div id={CONTENT_ID} tabIndex={-1} className="focus:outline-none">
        {children}
      </div>
    </div>
  );
}
