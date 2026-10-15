import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Atkinson_Hyperlegible } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { CartProvider } from "@/context/cart-context";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { getSiteUrl } from "@/lib/site-url";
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
  // Sans metadataBase, toute URL relative de métadonnée (canonique, Open
  // Graph) fait échouer le build.
  metadataBase: new URL(getSiteUrl()),
  // `template` suffixe les titres des pages filles ; `default` sert aux
  // pages qui n'en définissent pas.
  title: {
    default: "PrestigeBottles | Certified Wine Asset Valuation",
    template: "%s | PrestigeBottles",
  },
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
    <html lang="fr">
      <body className={`${inter.variable} ${atkinson.variable} font-sans`}>
        <AccessibilityProvider>
          <CartProvider>
            <TooltipProvider>{children}</TooltipProvider>
            <CartDrawer />
          </CartProvider>
          <AgeVerificationGate />
          <CookieConsentBanner />
          <Toaster />
        </AccessibilityProvider>
      </body>
    </html>
  );
}
