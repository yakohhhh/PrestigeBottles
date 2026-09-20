import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Atkinson_Hyperlegible } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessibilityProvider } from "@/context/accessibility-context";
import { AgeVerificationGate } from "@/components/age-verification-gate";
import "./globals.css";
import { Providers } from "./providers";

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
    <html lang="fr">
      <body className={`${inter.variable} ${atkinson.variable} font-sans`}>
        {/* Providers = SessionProvider : doit envelopper toute l'app pour que
            useSession() soit disponible partout, y compris dans le dashboard. */}
        <Providers>
          <AccessibilityProvider>
            <TooltipProvider>{children}</TooltipProvider>
            <AgeVerificationGate />
            <Toaster />
          </AccessibilityProvider>
        </Providers>
      </body>
    </html>
  );
}
