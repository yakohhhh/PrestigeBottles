import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Atkinson_Hyperlegible } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
});

export const metadata: Metadata = {
  title: "PrestigeBottles | Certified Wine Asset Valuation",
  description: "Turn your wine cellar into a defendable financial asset.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // A fresh CSP nonce requires rendering HTML for each request.
  await connection();
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <body className={`${inter.variable} ${atkinson.variable} font-sans`}>
        <AccessibilityProvider>
          <TooltipProvider>{children}</TooltipProvider>
          <AgeVerificationGate />
          <CookieConsentBanner />
          <Toaster />
        </AccessibilityProvider>
      </body>
    </html>
  );
}
