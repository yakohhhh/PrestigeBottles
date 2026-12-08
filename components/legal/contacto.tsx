import { ContactEmail, LegalPage } from "@/components/landing/legal-page";
import type { Locale } from "@/i18n/locale";
import { legalTitle } from "@/lib/legal";

/** Adresse de contact (LSSI art. 10.1 a) ; point de contact unique du DSA, art. 11 et 12, si Q3 du #207 le confirme). */
export function Contacto({ locale }: { locale: Locale }) {
  if (locale === "es") {
    return (
      <LegalPage locale="es" title={legalTitle("/contact", "es")}>
        <h2>Escríbenos</h2>
        <p>
          <ContactEmail locale="es" />
        </p>
        <p>
          Para cualquier pregunta sobre el servicio, para ejercer tus derechos sobre tus datos o para retirar tu
          consentimiento a los correos promocionales. Para descargar tus datos o borrar tu cuenta no hace falta
          escribirnos: hazlo en Perfil › Mis datos.
        </p>
        <h2>Punto de contacto único</h2>
        <p>
          Esta misma dirección es el punto de contacto para las autoridades y para los usuarios previsto en los
          artículos 11 y 12 del Reglamento (UE) 2022/2065 de servicios digitales. Idiomas: español y francés.
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage locale="fr" title={legalTitle("/contact", "fr")}>
      <h2>Nous écrire</h2>
      <p>
        <ContactEmail locale="fr" />
      </p>
      <p>
        Pour toute question sur le service, pour exercer vos droits sur vos données ou pour retirer votre consentement
        aux e-mails promotionnels. Pour télécharger vos données ou supprimer votre compte, inutile de nous écrire :
        rendez-vous dans Profil › Mes données.
      </p>
      <h2>Point de contact unique</h2>
      <p>
        Cette même adresse est le point de contact des autorités et des utilisateurs prévu aux articles 11 et 12 du
        règlement (UE) 2022/2065 sur les services numériques. Langues : espagnol et français.
      </p>
    </LegalPage>
  );
}
