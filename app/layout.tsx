import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/ui/tubelight-navbar";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "PrestigeBottles | Certified Wine Asset Valuation",
  description: "Turn your wine cellar into a defendable financial asset.",
};

const navItems = [
  { name: 'Dashboard', url: '/dashboard' },
  { name: 'Portfolio', url: '#' },
  { name: 'Bottles', url: '#' },
  { name: 'Valuation', url: '#' },
  { name: 'Reports', url: '#' },
  { name: 'Methodology', url: '#' },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans`}>
          <NavBar items={navItems} />
          {children}
      </body>
    </html>
  );
}
