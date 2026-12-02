import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";

// Le gabarit du layout racine ajoute le nom du site.
export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function ConfidentialitePage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <h2>Données collectées</h2>
      <p>Données de compte (email, nom), inventaire de cave et données de navigation nécessaires au service.</p>
      <h2>Finalités</h2>
      <p>Fourniture du service de valorisation, génération des rapports et, avec votre accord, envoi de la newsletter.</p>
      <h2>Vos droits (RGPD)</h2>
      <p>
        Vous disposez d&apos;un droit d&apos;accès, de rectification, d&apos;effacement et de portabilité de vos données.
        Contact du délégué à la protection des données à compléter.
      </p>
      <p>
        Une fois connecté, ouvrez « Mon profil » puis « Mes données » : « Exporter mes données » télécharge une copie au
        format JSON et « Supprimer mon compte » efface votre compte, après vérification de votre mot de passe.
      </p>
      <p>
        La suppression est immédiate et définitive dans notre base active, sans délai de rétractation : votre compte,
        vos données et les lignes du journal de connexion qui vous nomment sont effacés. Nous gardons seulement la date
        de la suppression, sans identifiant, et le titre et le prix des ventes conclues, sans lien avec votre compte. Si
        vous avez signé des rapports en tant qu&apos;expert pour d&apos;autres membres, votre nom et votre e-mail y
        restent, car les retirer invaliderait leur sceau. Les sauvegardes de notre hébergeur en gardent une copie
        jusqu&apos;à leur expiration.
      </p>
      <h2>Cookies</h2>
      <p>Les cookies non essentiels ne sont déposés qu&apos;après votre consentement via le bandeau dédié.</p>
    </LegalPage>
  );
}
