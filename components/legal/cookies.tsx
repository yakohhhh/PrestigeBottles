import Link from "next/link";
import { LegalPage } from "@/components/landing/legal-page";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "@/i18n/locale";
import { AGE_VERIFICATION_COOKIE, AGE_VERIFICATION_MAX_AGE } from "@/lib/age-verification";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";
import { COOKIE_CONSENT_MAX_AGE_DAYS, COOKIE_CONSENT_NAME } from "@/lib/cookie-consent";
import { legalTitle } from "@/lib/legal";
import { SUPABASE_COOKIE } from "@/lib/supabase/server";

const DAY = 24 * 60 * 60;

/** Noms et durées lus dans le code : la liste reste juste quand un cookie change. */
const COOKIES = [
  {
    names: `${SUPABASE_COOKIE}, ${SUPABASE_COOKIE}.0, ${SUPABASE_COOKIE}-code-verifier…`,
    purpose: {
      es: "Mantener tu sesión iniciada y verificar los enlaces de confirmación y de recuperación.",
      fr: "Garder votre session ouverte et vérifier les liens de confirmation et de réinitialisation.",
    },
    days: SESSION_MAX_AGE_SECONDS / DAY,
    inactivity: true,
  },
  {
    names: SESSION_COOKIE,
    purpose: {
      es: "Sesión del modo de demostración, sin base de datos (no se usa en producción).",
      fr: "Session du mode démonstration, sans base de données (inutilisé en production).",
    },
    days: SESSION_MAX_AGE_SECONDS / DAY,
  },
  {
    names: LOCALE_COOKIE,
    purpose: { es: "Recordar el idioma que elegiste.", fr: "Retenir la langue que vous avez choisie." },
    days: LOCALE_COOKIE_MAX_AGE / DAY,
  },
  {
    names: AGE_VERIFICATION_COOKIE,
    purpose: {
      es: "Recordar que declaraste ser mayor de edad.",
      fr: "Retenir que vous avez déclaré être majeur.",
    },
    days: AGE_VERIFICATION_MAX_AGE / DAY,
  },
  {
    names: COOKIE_CONSENT_NAME,
    purpose: {
      es: "Recordar que ya viste el aviso sobre cookies.",
      fr: "Retenir que vous avez vu l'information sur les cookies.",
    },
    days: COOKIE_CONSENT_MAX_AGE_DAYS,
  },
] as const;

const TEXT = {
  es: {
    intro:
      "Solo usamos cookies técnicas o de preferencias, necesarias para el servicio que nos pides. No usamos cookies de análisis ni de publicidad, y ningún tercero instala cookies en el sitio. Por eso no necesitan tu consentimiento.",
    cookiesTitle: "Cookies",
    name: "Nombre",
    purpose: "Finalidad",
    duration: "Duración",
    days: (days: number, inactivity?: boolean) => `${days} días${inactivity ? " sin actividad" : ""}`,
    storageTitle: "Almacenamiento en el navegador",
    storage: [
      "Preferencias de accesibilidad (modo de lectura y tamaño del texto): hasta que las borres.",
      "Aviso de accesibilidad ya mostrado: hasta que cierres la pestaña.",
      "Carrito: solo si la tienda está activa, lo que hoy no ocurre.",
    ],
    manageTitle: "Cómo gestionarlas",
    manage:
      "El botón «Preferencias de cookies», abajo a la derecha, vuelve a mostrar el aviso. También puedes borrar las cookies desde tu navegador; si borras las de la sesión, se cerrará.",
    privacy: "política de privacidad",
    more: "Más información sobre tus datos en la",
  },
  fr: {
    intro:
      "Nous n'utilisons que des cookies techniques ou de préférences, nécessaires au service que vous demandez. Aucun cookie de mesure d'audience ni de publicité, et aucun tiers ne dépose de cookie sur le site. C'est pourquoi ils ne nécessitent pas votre consentement.",
    cookiesTitle: "Cookies",
    name: "Nom",
    purpose: "Finalité",
    duration: "Durée",
    days: (days: number, inactivity?: boolean) => `${days} jours${inactivity ? " sans activité" : ""}`,
    storageTitle: "Stockage dans le navigateur",
    storage: [
      "Préférences d'accessibilité (mode de lecture et taille du texte) : jusqu'à ce que vous les effaciez.",
      "Message d'accessibilité déjà affiché : jusqu'à la fermeture de l'onglet.",
      "Panier : seulement si la boutique est active, ce qui n'est pas le cas aujourd'hui.",
    ],
    manageTitle: "Les gérer",
    manage:
      "Le bouton « Préférences cookies », en bas à droite, réaffiche le bandeau. Vous pouvez aussi effacer les cookies depuis votre navigateur ; effacer ceux de la session vous déconnecte.",
    privacy: "politique de confidentialité",
    more: "Plus d'informations sur vos données dans la",
  },
} as const;

/** LSSI art. 22.2 et guide cookies de l'AEPD : cookies exemptés, listés avec leur finalité et leur durée. */
export function CookiesPolicy({ locale }: { locale: Locale }) {
  const text = TEXT[locale];
  return (
    <LegalPage locale={locale} title={legalTitle("/cookies", locale)}>
      <h2>{text.cookiesTitle}</h2>
      <p>{text.intro}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">{text.name}</th>
            <th scope="col">{text.purpose}</th>
            <th scope="col">{text.duration}</th>
          </tr>
        </thead>
        <tbody>
          {COOKIES.map((cookie) => (
            <tr key={cookie.names}>
              <td className="font-mono break-all">{cookie.names}</td>
              <td>{cookie.purpose[locale]}</td>
              <td>{text.days(cookie.days, "inactivity" in cookie && cookie.inactivity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{text.storageTitle}</h2>
      <ul>
        {text.storage.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h2>{text.manageTitle}</h2>
      <p>{text.manage}</p>
      <p>
        {text.more} <Link href="/privacidad">{text.privacy}</Link>.
      </p>
    </LegalPage>
  );
}
