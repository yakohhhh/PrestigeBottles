import { SiteHeader } from "@/components/landing/site-header";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <SiteHeader />
      <AccessibilityPopup />
      {children}
    </div>
  );
}
