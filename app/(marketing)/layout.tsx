import { NavBar } from "@/components/ui/tubelight-navbar";

const navItems = [
  { name: 'Dashboard', url: '/dashboard' },
  { name: 'Portfolio', url: '#' },
  { name: 'Bottles', url: '#' },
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
      {children}
    </div>
  );
}
