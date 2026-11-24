import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";
import { SourceAttribution } from "@/components/source-attribution";
import { sourceAttributions } from "@/backend/src/market-data/registry";

// Le gabarit du layout racine ajoute le nom du site.
export const metadata: Metadata = { title: "Mentions légales" };

export default function MentionsLegalesPage() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur du site</h2>
      <p>Prestige Bottles — raison sociale, forme juridique, capital, siège social et numéro RCS à compléter.</p>
      <h2>Directeur de la publication</h2>
      <p>À compléter.</p>
      <h2>Hébergement</h2>
      <p>Nom, adresse et contact de l&apos;hébergeur à compléter.</p>
      <h2>Sources de données</h2>
      {/* Mentions exigées par les licences des sources (registre des sources, #274) */}
      {sourceAttributions().map(({ id, attribution }) => (
        <SourceAttribution key={id} attribution={attribution} className="text-sm" />
      ))}
      <h2>Vente d&apos;alcool</h2>
      <p>
        La vente d&apos;alcool est interdite aux mineurs de moins de 18 ans (article L3342-1 du Code de la santé
        publique). L&apos;accès au site est réservé aux personnes majeures.
      </p>
    </LegalPage>
  );
}
