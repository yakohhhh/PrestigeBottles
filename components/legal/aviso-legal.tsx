import Link from "next/link";
import { ContactEmail, LegalPage } from "@/components/landing/legal-page";
import { SourceAttribution } from "@/components/source-attribution";
import { sourceAttributions } from "@/backend/src/market-data/registry";
import type { Locale } from "@/i18n/locale";
import { legalTitle } from "@/lib/legal";

/** LSSI art. 10.1 a) à g) : une section par point, renseigné ou « no aplica » motivé. */
export function AvisoLegal({ locale }: { locale: Locale }) {
  const sources = sourceAttributions().map(({ id, attribution }) => (
    <SourceAttribution key={id} attribution={attribution} lang={locale} className="text-sm" />
  ));

  if (locale === "es") {
    return (
      <LegalPage locale="es" title={legalTitle("/aviso-legal", "es")}>
        <h2>Titular del sitio</h2>
        <p>
          Prestige Bottles es un proyecto de estudiantes de Epitech en fase piloto. Todavía no existe una sociedad
          constituida: el nombre del titular del servicio y su domicilio están pendientes de designación.
        </p>
        <p>
          Correo electrónico: <ContactEmail locale="es" />. Otras vías en la <Link href="/contact">página de contacto</Link>.
        </p>
        <h2>Inscripción registral</h2>
        <p>No aplica por ahora: ninguna sociedad está inscrita en el Registro Mercantil ni en otro registro público.</p>
        <h2>Autorización administrativa</h2>
        <p>
          No consta que el servicio, una valoración indicativa y gratuita de vinos, esté sujeto a autorización
          administrativa previa. Prestige Bottles no vende bebidas alcohólicas ni ningún otro producto.
        </p>
        <h2>Profesión regulada</h2>
        <p>No aplica: las valoraciones no son peritajes ni tasaciones de un profesional colegiado.</p>
        <h2>Número de identificación fiscal</h2>
        <p>Pendiente: se publicará cuando se designe el titular del servicio.</p>
        <h2>Precios</h2>
        <p>
          El servicio es gratuito. Las cotizaciones que se muestran son valores de mercado indicativos, no precios de
          venta.
        </p>
        <h2>Códigos de conducta</h2>
        <p>Ninguno: Prestige Bottles no está adherido a ningún código de conducta.</p>
        <h2>Alojamiento</h2>
        <p>
          Vercel Inc. (servidores en Dublín, Irlanda) y Supabase Inc. (base de datos en Irlanda). Más detalles en la{" "}
          <Link href="/privacidad">política de privacidad</Link>.
        </p>
        <h2>Fuentes de datos</h2>
        {sources}
        <h2>Acceso reservado a mayores de edad</h2>
        <p>El acceso al sitio está reservado a mayores de 18 años.</p>
      </LegalPage>
    );
  }

  return (
    <LegalPage locale="fr" title={legalTitle("/aviso-legal", "fr")}>
      <h2>Éditeur du site</h2>
      <p>
        Prestige Bottles est un projet d&apos;étudiants d&apos;Epitech en phase pilote. Aucune société n&apos;est encore
        constituée : le nom du titulaire du service et son adresse ne sont pas encore désignés.
      </p>
      <p>
        E-mail : <ContactEmail locale="fr" />. Autres moyens sur la <Link href="/contact">page de contact</Link>.
      </p>
      <h2>Immatriculation</h2>
      <p>Sans objet pour l&apos;instant : aucune société n&apos;est inscrite au registre du commerce ni à un autre registre public.</p>
      <h2>Autorisation administrative</h2>
      <p>
        Rien n&apos;indique que le service, une estimation indicative et gratuite de vins, soit soumis à une autorisation
        administrative préalable. Prestige Bottles ne vend ni boissons alcoolisées ni aucun autre produit.
      </p>
      <h2>Profession réglementée</h2>
      <p>Sans objet : les estimations ne sont ni des expertises ni des évaluations faites par un professionnel inscrit à un ordre.</p>
      <h2>Numéro d&apos;identification fiscale</h2>
      <p>En attente : il sera publié quand le titulaire du service sera désigné.</p>
      <h2>Prix</h2>
      <p>Le service est gratuit. Les cotes affichées sont des valeurs de marché indicatives, pas des prix de vente.</p>
      <h2>Codes de conduite</h2>
      <p>Aucun : Prestige Bottles n&apos;adhère à aucun code de conduite.</p>
      <h2>Hébergement</h2>
      <p>
        Vercel Inc. (serveurs à Dublin, Irlande) et Supabase Inc. (base de données en Irlande). Détails dans la{" "}
        <Link href="/privacidad">politique de confidentialité</Link>.
      </p>
      <h2>Sources de données</h2>
      {sources}
      <h2>Accès réservé aux personnes majeures</h2>
      <p>L&apos;accès au site est réservé aux personnes de plus de 18 ans.</p>
    </LegalPage>
  );
}
