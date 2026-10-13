import { NavBar } from "@/components/ui/tubelight-navbar";
import { AccessibilityPopup } from "@/components/ui/accessibility-popup";

const navItems = [
  { name: 'Dashboard', url: '/dashboard' },
  { name: 'Portfolio', url: '#' },
  { name: 'Catalogue', url: '/products' },
  { name: 'Valuation', url: '#' },
  { name: 'Reports', url: '#' },
  { name: 'Methodology', url: '#' },
];

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <NavBar items={navItems} />
      <AccessibilityPopup />
      {children}
    </div>
  );
}
