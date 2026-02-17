import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/ui/tubelight-navbar";
import { 
  LayoutDashboard, 
  Briefcase, 
  Wine, 
  ChartLine, 
  FileText, 
  BookOpen 
} from 'lucide-react';

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "PrestigeBottles | Certified Wine Asset Valuation",
  description: "Turn your wine cellar into a defendable financial asset.",
};

const navItems = [
  { name: 'Dashboard', url: '/dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { name: 'Portfolio', url: '#', icon: <Briefcase className="w-4 h-4" /> },
  { name: 'Bottles', url: '#', icon: <Wine className="w-4 h-4" /> },
  { name: 'Valuation', url: '#', icon: <ChartLine className="w-4 h-4" /> },
  { name: 'Reports', url: '#', icon: <FileText className="w-4 h-4" /> },
  { name: 'Methodology', url: '#', icon: <BookOpen className="w-4 h-4" /> },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans`}>
          <NavBar items={navItems} />
          {children}
      </body>
    </html>
  );
}
