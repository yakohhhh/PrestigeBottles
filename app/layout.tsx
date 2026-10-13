import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Atkinson_Hyperlegible } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import {
  DEFAULT_OG_IMAGE,
  getSiteUrl,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "@/lib/site-config";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
});

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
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
    locale: "fr_FR",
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
    <html lang="fr">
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
