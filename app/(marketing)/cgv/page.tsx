import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";

// Le gabarit du layout racine ajoute le nom du site.
export const metadata: Metadata = { title: "Conditions générales de vente" };

export default function CgvPage() {
  return (
    <LegalPage title="Conditions générales de vente">
      <h2>Objet</h2>
      <p>Les présentes conditions encadrent l&apos;accès aux offres de valorisation et aux rapports Prestige Bottles.</p>
      <h2>Abonnements et paiement</h2>
      <p>Tarifs, modalités de paiement, de renouvellement et de résiliation à compléter.</p>
      <h2>Droit de rétractation</h2>
      <p>À compléter selon les articles L221-18 et suivants du Code de la consommation.</p>
      <h2>Valeur des estimations</h2>
      <p>Les valorisations sont indicatives et reposent sur les données du marché secondaire disponibles à leur date.</p>
    </LegalPage>
  );
}
