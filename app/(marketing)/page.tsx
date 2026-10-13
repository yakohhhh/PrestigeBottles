import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "Prestige Bottles | Valorisation certifiée de caves à vin",
  description:
    "Estimez votre cave à vin sur les prix réels du marché secondaire : Score de Confiance, Score de Liquidité et rapport certifié pour succession, assurance et patrimoine.",
};

export default function HomePage() {
  return <LandingPage />;
}
