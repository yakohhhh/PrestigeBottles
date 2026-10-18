import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  // Titre complet : le gabarit du layout racine (« %s | PrestigeBottles ») ne s'applique pas.
  title: { absolute: "Prestige Bottles | Valorisation certifiée de caves à vin" },
  alternates: { canonical: "/" },
  description:
    "Estimez votre cave à vin sur les prix réels du marché secondaire : Score de Confiance, Score de Liquidité et rapport certifié pour succession, assurance et patrimoine.",
};

export default function HomePage() {
  return <LandingPage />;
}
