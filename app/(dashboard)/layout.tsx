import { NavBar } from "@/components/ui/tubelight-navbar";

const navItems = [
  { name: 'Dashboard', url: '/dashboard' },
  { name: 'Portfolio', url: '#' },
  { name: 'Bottles', url: '#' },
  { name: 'Valuation', url: '#' },
  { name: 'Reports', url: '#' },
  { name: 'Methodology', url: '#' },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
