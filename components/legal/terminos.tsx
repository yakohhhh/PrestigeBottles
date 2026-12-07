import Link from "next/link";
import { LegalPage } from "@/components/landing/legal-page";
import type { Locale } from "@/i18n/locale";
import { legalTitle } from "@/lib/legal";

/**
 * Conditions du service gratuit, à la place des CGV tant que rien n'est vendu (#37).
 * Couvre LSSI art. 27 (étapes, archivage, correction, langues) et 28 (accusé de
 * l'acceptation : e-mail de confirmation), et les restrictions du DSA art. 14 et 17.
 */
export function Terminos({ locale }: { locale: Locale }) {
  if (locale === "es") {
    return (
      <LegalPage locale="es" title={legalTitle("/terminos-de-uso", "es")}>
        <h2>Objeto</h2>
        <p>
          Prestige Bottles es un servicio gratuito, en fase piloto, para inventariar una bodega y obtener una valoración
          indicativa de sus vinos a partir de ventas cerradas publicadas.
        </p>
        <h2>Tu cuenta</h2>
        <p>
          Para usar el servicio debes ser mayor de 18 años y dar un correo electrónico válido. La cuenta es personal:
          guarda tu contraseña. Puedes borrar la cuenta en cualquier momento en Perfil › Mis datos.
        </p>
        <h2>Cómo se crea la cuenta</h2>
        <ul>
          <li>Rellenas el formulario de registro, aceptas estos términos y declaras ser mayor de edad.</li>
          <li>Te enviamos un correo que confirma tu aceptación y contiene el enlace para activar la cuenta.</li>
          <li>
            Antes de enviar el formulario puedes revisar y corregir cada campo: el formulario señala los errores.
            Después, puedes cambiar tu nombre y tu contraseña en tu perfil.
          </li>
          <li>
            No archivamos un documento contractual aparte: la fecha de creación de tu cuenta registra tu aceptación, y
            estos términos quedan publicados en esta página con su fecha de versión. Puedes imprimirlos o guardarlos.
          </li>
          <li>Idiomas: español y francés.</li>
        </ul>
        <h2>Valor indicativo</h2>
        <p>
          Las cotizaciones son estimaciones indicativas calculadas a partir de ventas comparables. No son una tasación, ni
          un peritaje, ni una oferta de compra. Cuando no hay ventas comparables suficientes, no mostramos ninguna cifra
          («datos insuficientes»). Antes de vender, asegurar o repartir una bodega, contrasta el valor con un
          profesional.
        </p>
        <h2>Ninguna venta</h2>
        <p>Prestige Bottles no vende vinos ni ningún otro producto y no interviene en ventas entre usuarios.</p>
        <h2>Lo que registras</h2>
        <p>
          Eres responsable de lo que registras (botellas, fotos, notas). Tu bodega solo es visible para ti. No registres
          contenido ilícito. Podemos retirar un contenido ilícito o contrario a estos términos; si lo hacemos, te
          explicaremos el motivo y podrás responder a través de la <Link href="/contact">página de contacto</Link>.
        </p>
        <h2>Disponibilidad</h2>
        <p>
          Es un piloto: el servicio puede cambiar, interrumpirse o cerrarse. Si cerramos, te avisaremos por correo antes
          para que puedas descargar tus datos.
        </p>
        <h2>Tus derechos como consumidor</h2>
        <p>
          Nada en estos términos limita los derechos que te reconoce la normativa de protección de los consumidores.
          Conservas la protección de las normas imperativas del país donde resides y puedes acudir a los tribunales de tu
          domicilio.
        </p>
        <h2>Cambios</h2>
        <p>
          Si cambiamos estos términos, publicaremos la nueva versión con su fecha y te avisaremos por correo antes de que
          se aplique.
        </p>
        <h2>Datos personales</h2>
        <p>
          Ver la <Link href="/privacidad">política de privacidad</Link> y la{" "}
          <Link href="/cookies">política de cookies</Link>.
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage locale="fr" title={legalTitle("/terminos-de-uso", "fr")}>
      <h2>Objet</h2>
      <p>
        Prestige Bottles est un service gratuit, en phase pilote, pour inventorier une cave et obtenir une estimation
        indicative de ses vins à partir de ventes conclues publiées.
      </p>
      <h2>Votre compte</h2>
      <p>
        Pour utiliser le service, vous devez avoir plus de 18 ans et fournir une adresse e-mail valide. Le compte est
        personnel : gardez votre mot de passe pour vous. Vous pouvez supprimer le compte à tout moment dans Profil › Mes
        données.
      </p>
      <h2>Création du compte</h2>
      <ul>
        <li>Vous remplissez le formulaire d&apos;inscription, acceptez ces conditions et déclarez être majeur.</li>
        <li>Nous vous envoyons un e-mail qui confirme votre acceptation et contient le lien d&apos;activation du compte.</li>
        <li>
          Avant d&apos;envoyer le formulaire, vous pouvez relire et corriger chaque champ : le formulaire signale les
          erreurs. Ensuite, vous pouvez changer votre nom et votre mot de passe dans votre profil.
        </li>
        <li>
          Nous n&apos;archivons pas de document contractuel à part : la date de création de votre compte enregistre votre
          acceptation, et ces conditions restent publiées sur cette page avec leur date de version. Vous pouvez les
          imprimer ou les enregistrer.
        </li>
        <li>Langues : espagnol et français.</li>
      </ul>
      <h2>Valeur indicative</h2>
      <p>
        Les cotes sont des estimations indicatives calculées à partir de ventes comparables. Ce ne sont ni une évaluation
        officielle, ni une expertise, ni une offre d&apos;achat. Quand les ventes comparables manquent, aucun chiffre
        n&apos;est affiché (« données insuffisantes »). Avant de vendre, d&apos;assurer ou de partager une cave, faites
        vérifier la valeur par un professionnel.
      </p>
      <h2>Aucune vente</h2>
      <p>Prestige Bottles ne vend ni vins ni aucun autre produit et n&apos;intervient dans aucune vente entre utilisateurs.</p>
      <h2>Ce que vous enregistrez</h2>
      <p>
        Vous êtes responsable de ce que vous enregistrez (bouteilles, photos, notes). Votre cave n&apos;est visible que de
        vous. N&apos;enregistrez aucun contenu illicite. Nous pouvons retirer un contenu illicite ou contraire à ces
        conditions ; dans ce cas, nous vous en expliquons le motif et vous pouvez répondre via la{" "}
        <Link href="/contact">page de contact</Link>.
      </p>
      <h2>Disponibilité</h2>
      <p>
        C&apos;est un pilote : le service peut changer, s&apos;interrompre ou fermer. En cas de fermeture, nous vous
        prévenons par e-mail à l&apos;avance pour que vous puissiez télécharger vos données.
      </p>
      <h2>Vos droits de consommateur</h2>
      <p>
        Rien dans ces conditions ne limite les droits que vous reconnaît le droit de la consommation. Vous gardez la
        protection des règles impératives de votre pays de résidence et pouvez saisir les tribunaux de votre domicile.
      </p>
      <h2>Modifications</h2>
      <p>
        Si nous modifions ces conditions, nous publierons la nouvelle version avec sa date et vous préviendrons par
        e-mail avant son application.
      </p>
      <h2>Données personnelles</h2>
      <p>
        Voir la <Link href="/privacidad">politique de confidentialité</Link> et la{" "}
        <Link href="/cookies">politique de cookies</Link>.
      </p>
    </LegalPage>
  );
}
