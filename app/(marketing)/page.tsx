import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  // Titre complet : le gabarit du layout racine (« %s | PrestigeBottles ») ne s'applique pas.
  title: { absolute: "Prestige Bottles | Valorisation de caves à vin sur le marché réel" },
  alternates: { canonical: "/" },
  description:
    "Estimez votre cave à vin sur les prix réels du marché secondaire : fourchette de prix, Score de Confiance et Score de Liquidité, bouteille par bouteille.",
};

export default function HomePage() {
  return <LandingPage />;
}
