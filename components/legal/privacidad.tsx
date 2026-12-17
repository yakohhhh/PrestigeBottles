import Link from "next/link";
import { ContactEmail, LegalPage } from "@/components/landing/legal-page";
import type { Locale } from "@/i18n/locale";
import {
  FAILURE_WINDOW_MS,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  MAX_TRACKED,
  TRUSTED_CLIENT_TTL_MS,
} from "@/backend/src/auth/login-lockout";
import { legalTitle } from "@/lib/legal";
import { MAX_BUCKETS, WINDOW_SECONDS } from "@/backend/src/common/shared-rate-limit";

const AEPD_URL = "https://www.aepd.es";
const DPF_DECISION_URL = "https://www.boe.es/buscar/doc.php?id=DOUE-L-2023-81301";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/**
 * Conservation des tentatives de connexion lue dans le code (#321) : verrous
 * anti brute-force (`login-lockout.ts`) en mémoire du processus, compteurs de
 * requêtes (`shared-rate-limit.ts`) en mémoire et, pour la connexion, le scan
 * et l'IA, en base sous empreinte HMAC (`rate_limit_hits`, #211 ; lignes
 * effacées une heure après expiration, migration 20261207000200).
 */
function loginRetention(locale: Locale) {
  const number = new Intl.NumberFormat(locale);
  // Unité accordée par Intl (« 1 minute », « 15 minutes ») : juste quelle que soit la constante.
  const minutes = (ms: number) =>
    new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "long" }).format(ms / MINUTE);
  const days = (ms: number) =>
    new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" }).format(ms / DAY);
  return {
    attempts: MAX_FAILED_ATTEMPTS,
    window: minutes(FAILURE_WINDOW_MS),
    lockout: minutes(LOCKOUT_DURATION_MS),
    trusted: days(TRUSTED_CLIENT_TTL_MS),
    maxEntries: number.format(MAX_TRACKED),
    counterWindow: minutes(WINDOW_SECONDS * 1000),
    maxCounters: number.format(MAX_BUCKETS),
  };
}

/**
 * RGPD art. 13 et LOPDGDD art. 11, tirés du registre des traitements (#207,
 * docs/conformite/registre-traitements.md) : à tenir en phase avec lui.
 */
export function Privacidad({ locale }: { locale: Locale }) {
  const retention = loginRetention(locale);
  if (locale === "es") {
    return (
      <LegalPage locale="es" title={legalTitle("/privacidad", "es")}>
        <h2>Responsable del tratamiento</h2>
        <p>
          Pendiente de designación: Prestige Bottles es un proyecto de estudiantes de Epitech sin sociedad constituida.
          Mientras tanto, puedes escribirnos a <ContactEmail locale="es" />. No hay delegado de protección de datos
          designado.
        </p>
        <h2>Qué datos tratamos y para qué</h2>
        <ul>
          <li>
            <strong>Tu cuenta</strong>: correo electrónico, nombre, contraseña (guardada cifrada por nuestro proveedor),
            fecha en que declaraste ser mayor de edad y, si lo aceptaste, fecha de tu consentimiento a los correos
            promocionales. Sirven para crear la cuenta, confirmar tu correo, iniciar sesión y recuperar la contraseña.
            Base jurídica: la ejecución del contrato (artículo 6.1.b del RGPD).
          </li>
          <li>
            <strong>Tu bodega</strong>: vinos, añadas, cantidades, estado, ubicación, valores y alertas que registras.
            Sirven para valorar tu bodega y seguir su evolución. Base jurídica: la ejecución del contrato.
          </li>
          <li>
            <strong>El escaneo de etiquetas</strong>: la foto se lee en nuestros servidores tras quitarle los metadatos
            (incluida la ubicación GPS) y no se guarda; solo conservamos el resultado. El código de barras, sin ningún
            dato tuyo, se consulta en Open Food Facts. Base jurídica: la ejecución del contrato.
          </li>
          <li>
            <strong>Los correos promocionales</strong>, solo si los aceptas. Por ahora no enviamos ninguno. Base
            jurídica: tu consentimiento (artículo 6.1.a del RGPD), que puedes retirar en cualquier momento
            escribiéndonos.
          </li>
          <li>
            <strong>La seguridad</strong>: dirección IP y correo de los intentos de conexión, para frenar los ataques
            contra las cuentas. Base jurídica: nuestro interés legítimo en proteger las cuentas (artículo 6.1.f del
            RGPD).
          </li>
          <li>
            <strong>Las cookies</strong>: ver la <Link href="/cookies">política de cookies</Link>.
          </li>
        </ul>
        <p>
          Para crear la cuenta son obligatorios el correo, la contraseña, el nombre y la declaración de que eres mayor
          de edad: sin ellos no podemos prestar el servicio, reservado a mayores de 18 años. Los correos promocionales
          son opcionales, y los datos de tu bodega son los que tú decidas registrar.
        </p>
        <h2>Proveedores y países</h2>
        <ul>
          <li>
            <strong>Supabase Inc.</strong> (Estados Unidos): base de datos, autenticación y correos de la cuenta. Datos
            alojados en Irlanda.
          </li>
          <li>
            <strong>Vercel Inc.</strong> (Estados Unidos): alojamiento de la aplicación. Servidores en Dublín (Irlanda);
            cada petición pasa por el punto de presencia de Vercel más cercano.
          </li>
          <li>
            <strong>Lectura de etiquetas (OCR)</strong>: en nuestros propios servidores, sin ningún tercero.
          </li>
        </ul>
        <p>No vendemos tus datos ni los cedemos a terceros.</p>
        <h2>Transferencias internacionales</h2>
        <p>
          Supabase y Vercel son empresas estadounidenses y pueden acceder a los datos desde Estados Unidos. Estas
          transferencias se basan en la{" "}
          <a href={DPF_DECISION_URL} target="_blank" rel="noopener noreferrer">
            decisión de adecuación (UE) 2023/1795
          </a>{" "}
          (Marco de Privacidad de Datos UE-EE. UU.) si las empresas están adheridas a él, lo que estamos verificando.
        </p>
        <h2>Cuánto tiempo los conservamos</h2>
        <ul>
          <li>Cuenta, bodega y alertas: hasta que borres tu cuenta.</li>
          <li>Foto del escaneo: no se guarda.</li>
          <li>
            Intentos de conexión: el bloqueo tras intentos fallidos se lleva solo en la memoria de nuestros servidores,
            que se borra cada vez que se reinician.
            Tras {retention.attempts} intentos fallidos en {retention.window}, la conexión se bloquea durante{" "}
            {retention.lockout}; tras un inicio de sesión correcto, reconocemos esa dirección IP para esa cuenta durante{" "}
            {retention.trusted}. Pasados esos plazos, la dirección IP y el correo no se borran enseguida: siguen en
            memoria hasta el siguiente reinicio, o hasta que se alcanzan {retention.maxEntries} registros, momento en
            que se purgan los caducados. Los contadores de peticiones por dirección IP caducan al cabo de{" "}
            {retention.counterWindow} (como máximo {retention.maxCounters}; los más antiguos se descartan). Para el inicio
            de sesión, el escaneo y las consultas a la IA, ese contador también se guarda en nuestra base de datos
            (Supabase) en forma de huella HMAC, sin la dirección IP ni el identificador en claro; se borra en la primera
            petición que llega más de una hora después de su caducidad.
          </li>
          <li>Registros técnicos de nuestros proveedores: 1 hora (Vercel) y 1 día (Supabase).</li>
        </ul>
        <p>
          Al borrar tu cuenta, tus datos y las líneas del registro de conexiones que te nombran se eliminan en el acto de
          nuestra base activa, y solo queda la fecha del borrado, sin identificador. Si usaste funciones hoy desactivadas,
          se conservan el título y el precio de una venta cerrada, sin vínculo con tu cuenta, y el nombre y el correo de
          un experto en los informes que firmó. Las copias de seguridad de nuestro proveedor de alojamiento conservan una
          copia hasta que caducan.
        </p>
        <h2>Tus derechos</h2>
        <p>
          Puedes acceder a tus datos, rectificarlos, suprimirlos, oponerte a su tratamiento, limitarlo, pedir su
          portabilidad y retirar tu consentimiento en cualquier momento. En Perfil › Mis datos puedes descargar tus datos
          y borrar tu cuenta; para lo demás, escríbenos a <ContactEmail locale="es" />.
        </p>
        <p>
          También puedes presentar una reclamación ante la{" "}
          <a href={AEPD_URL} target="_blank" rel="noopener noreferrer">
            Agencia Española de Protección de Datos
          </a>{" "}
          o ante la autoridad de protección de datos del país donde residas.
        </p>
        <h2>Menores</h2>
        <p>El servicio está reservado a mayores de 18 años.</p>
        <h2>Decisiones automatizadas</h2>
        <p>
          Las valoraciones se calculan automáticamente sobre tus botellas, no sobre ti: no elaboramos perfiles ni tomamos
          decisiones automatizadas con efectos jurídicos sobre ti.
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage locale="fr" title={legalTitle("/privacidad", "fr")}>
      <h2>Responsable du traitement</h2>
      <p>
        En attente de désignation : Prestige Bottles est un projet d&apos;étudiants d&apos;Epitech, sans société
        constituée. En attendant, vous pouvez nous écrire à <ContactEmail locale="fr" />. Aucun délégué à la protection
        des données n&apos;est désigné.
      </p>
      <h2>Données traitées et finalités</h2>
      <ul>
        <li>
          <strong>Votre compte</strong> : e-mail, nom, mot de passe (conservé chiffré par notre prestataire), date de votre
          déclaration de majorité et, si vous l&apos;avez accepté, date de votre consentement aux e-mails promotionnels.
          Ils servent à créer le compte, confirmer votre e-mail, vous connecter et réinitialiser le mot de passe. Base
          légale : l&apos;exécution du contrat (article 6.1.b du RGPD).
        </li>
        <li>
          <strong>Votre cave</strong> : vins, millésimes, quantités, état, emplacement, valeurs et alertes que vous
          enregistrez. Ils servent à estimer votre cave et à suivre son évolution. Base légale : l&apos;exécution du
          contrat.
        </li>
        <li>
          <strong>Le scan d&apos;étiquettes</strong> : la photo est lue sur nos serveurs après suppression de ses
          métadonnées (dont la position GPS) et n&apos;est pas conservée ; seul le résultat est gardé. Le code-barres, sans
          aucune donnée vous concernant, est recherché dans Open Food Facts. Base légale : l&apos;exécution du contrat.
        </li>
        <li>
          <strong>Les e-mails promotionnels</strong>, seulement si vous les acceptez. Aucun n&apos;est envoyé pour
          l&apos;instant. Base légale : votre consentement (article 6.1.a du RGPD), que vous pouvez retirer à tout moment
          en nous écrivant.
        </li>
        <li>
          <strong>La sécurité</strong> : adresse IP et e-mail des tentatives de connexion, pour freiner les attaques contre
          les comptes. Base légale : notre intérêt légitime à protéger les comptes (article 6.1.f du RGPD).
        </li>
        <li>
          <strong>Les cookies</strong> : voir la <Link href="/cookies">politique de cookies</Link>.
        </li>
      </ul>
      <p>
        L&apos;e-mail, le mot de passe, le nom et la déclaration de majorité sont obligatoires pour créer le compte :
        sans eux, nous ne pouvons pas fournir le service, réservé aux personnes majeures. Les e-mails promotionnels sont
        facultatifs, et les données de votre cave sont celles que vous choisissez d&apos;enregistrer.
      </p>
      <h2>Prestataires et pays</h2>
      <ul>
        <li>
          <strong>Supabase Inc.</strong> (États-Unis) : base de données, authentification et e-mails du compte. Données
          hébergées en Irlande.
        </li>
        <li>
          <strong>Vercel Inc.</strong> (États-Unis) : hébergement de l&apos;application. Serveurs à Dublin (Irlande) ;
          chaque requête passe par le point de présence Vercel le plus proche.
        </li>
        <li>
          <strong>Lecture des étiquettes (OCR)</strong> : sur nos propres serveurs, sans aucun tiers.
        </li>
      </ul>
      <p>Nous ne vendons pas vos données et ne les cédons à aucun tiers.</p>
      <h2>Transferts hors de l&apos;Union européenne</h2>
      <p>
        Supabase et Vercel sont des sociétés américaines et peuvent accéder aux données depuis les États-Unis. Ces
        transferts reposent sur la{" "}
        <a href={DPF_DECISION_URL} target="_blank" rel="noopener noreferrer">
          décision d&apos;adéquation (UE) 2023/1795
        </a>{" "}
        (cadre de protection des données UE–États-Unis) si ces sociétés y adhèrent, ce que nous vérifions.
      </p>
      <h2>Durées de conservation</h2>
      <ul>
        <li>Compte, cave et alertes : jusqu&apos;à la suppression de votre compte.</li>
        <li>Photo du scan : non conservée.</li>
        <li>
          Tentatives de connexion : le blocage après échecs est tenu uniquement dans la mémoire de nos serveurs, effacée
          à chaque redémarrage. Après{" "}
          {retention.attempts} échecs en {retention.window}, la connexion est bloquée {retention.lockout} ; après une
          connexion réussie, nous reconnaissons cette adresse IP pour ce compte pendant {retention.trusted}. Passé
          ces délais, l&apos;adresse IP et l&apos;e-mail ne sont pas effacés aussitôt : ils restent en mémoire
          jusqu&apos;au redémarrage suivant, ou jusqu&apos;à ce que {retention.maxEntries} enregistrements soient
          atteints, les enregistrements expirés étant alors purgés. Les compteurs de requêtes par adresse IP expirent au
          bout de {retention.counterWindow} (au plus {retention.maxCounters} ; les plus anciens sont écartés). Pour la
          connexion, le scan et les requêtes IA, ce compteur est aussi tenu dans notre base de données (Supabase) sous
          forme d&apos;empreinte HMAC, sans l&apos;adresse IP ni l&apos;identifiant en clair ; il est effacé à la première
          requête reçue plus d&apos;une heure après son expiration.
        </li>
        <li>Journaux techniques de nos prestataires : 1 heure (Vercel) et 1 jour (Supabase).</li>
      </ul>
      <p>
        À la suppression de votre compte, vos données et les lignes du journal de connexion qui vous nomment sont
        effacées immédiatement de notre base active, et seule la date de la suppression est gardée, sans identifiant. Si
        vous avez utilisé des fonctions aujourd&apos;hui désactivées, le titre et le prix d&apos;une vente conclue
        restent, sans lien avec votre compte, ainsi que le nom et l&apos;e-mail d&apos;un expert dans les rapports
        qu&apos;il a signés. Les sauvegardes de notre hébergeur en gardent une copie jusqu&apos;à leur expiration.
      </p>
      <h2>Vos droits</h2>
      <p>
        Vous pouvez accéder à vos données, les rectifier, les effacer, vous opposer à leur traitement, le limiter,
        demander leur portabilité et retirer votre consentement à tout moment. Dans Profil › Mes données, vous pouvez
        télécharger vos données et supprimer votre compte ; pour le reste, écrivez-nous à <ContactEmail locale="fr" />.
      </p>
      <p>
        Vous pouvez aussi déposer une réclamation auprès de l&apos;
        <a href={AEPD_URL} target="_blank" rel="noopener noreferrer">
          Agencia Española de Protección de Datos
        </a>{" "}
        ou de l&apos;autorité de protection des données de votre pays de résidence (en France, la CNIL).
      </p>
      <h2>Mineurs</h2>
      <p>Le service est réservé aux personnes de plus de 18 ans.</p>
      <h2>Décisions automatisées</h2>
      <p>
        Les estimations sont calculées automatiquement sur vos bouteilles, pas sur vous : nous ne faisons pas de
        profilage et ne prenons aucune décision automatisée produisant des effets juridiques à votre égard.
      </p>
    </LegalPage>
  );
}
