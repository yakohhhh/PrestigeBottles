import type { Metadata } from "next";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { Atkinson_Hyperlegible, Fraunces, Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { CartProvider } from "@/context/cart-context";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { isFeatureEnabled } from "@/lib/features";
import { getSiteUrl } from "@/lib/site-url";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { DEFAULT_OG_IMAGE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";
import "./globals.css";
import { openGraphLocale } from "@/components/dashboard/format";

// Trois voix (DIRECTION.md) : Fraunces pour les titres et chiffres clés, Geist pour
// l'interface, Geist Mono pour les étiquettes. Auto-hébergées par next/font.
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz", "SOFT"],
  variable: "--font-fraunces",
});
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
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
    default: `${SITE_NAME} | Valorisation de caves à vin`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "valorisation cave à vin",
    "estimation vin",
    "cave patrimoniale",
    "marché secondaire du vin",
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: openGraphLocale("fr"),
    siteName: SITE_NAME,
    title: `${SITE_NAME} | Valorisation de caves à vin`,
    description: SITE_DESCRIPTION,
    url: "/",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} | Valorisation de caves à vin`,
    description: SITE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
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
      <body className={`${fraunces.variable} ${geist.variable} ${geistMono.variable} ${atkinson.variable} font-sans`}>
        {/* Langue du parcours pilote (#203) ; `lang` est posé par les sous-arbres traduits. */}
        <NextIntlClientProvider>
          <AccessibilityProvider>
            <CartProvider>
              <TooltipProvider>{children}</TooltipProvider>
              {isFeatureEnabled("cart") && <CartDrawer />}
            </CartProvider>
            <AgeVerificationGate />
            <CookieConsentBanner />
            <Toaster />
          </AccessibilityProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
