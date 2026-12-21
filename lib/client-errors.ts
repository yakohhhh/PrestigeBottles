import { clientLocale } from "@/lib/client-locale";

/**
 * Textes d'erreur produits par le navigateur (#204) : réponse sans corps JSON
 * (refus de la plateforme, panne), photo refusée avant l'envoi. Les erreurs de
 * l'API portent déjà leur `code` et leur texte dans la langue de l'interface
 * (`backend/src/common/api-error-catalog.ts`). Module sans catalogue de
 * messages : `lib/api.ts` est chargé par toutes les pages.
 */
const TEXTS = {
  sessionExpired: { fr: "Session expirée : reconnectez-vous.", es: "Sesión caducada: vuelve a iniciar sesión." },
  notFound: { fr: "Élément introuvable.", es: "Elemento no encontrado." },
  tooLarge: { fr: "Envoi trop volumineux.", es: "Envío demasiado grande." },
  tooManyRequests: { fr: "Trop de requêtes : patientez un instant.", es: "Demasiadas solicitudes: espera un momento." },
  unavailable: { fr: "Le service ne répond pas. Réessayez dans un instant.", es: "El servicio no responde. Inténtalo de nuevo en un momento." },
  refused: { fr: "Demande refusée (erreur {status}).", es: "Solicitud rechazada (error {status})." },
  minPrice: { fr: "Le prix doit être d'au moins {min} €.", es: "El precio debe ser de al menos {min} €." },
  scanTooHeavy: {
    fr: "Photo trop lourde pour l'envoi : reprenez-la en plus basse résolution ou faites une capture d'écran de l'étiquette.",
    es: "Foto demasiado pesada para el envío: vuelve a hacerla con menor resolución o haz una captura de pantalla de la etiqueta.",
  },
  scanRefused: {
    fr: "Photo refusée : envoyez une image JPG, PNG, WebP ou HEIC de moins de 4 Mo.",
    es: "Foto rechazada: envía una imagen JPG, PNG, WebP o HEIC de menos de 4 MB.",
  },
  scanSession: {
    fr: "Session expirée : reconnectez-vous, puis relancez le scan.",
    es: "Sesión caducada: vuelve a iniciar sesión y repite el escaneo.",
  },
  scanFailed: { fr: "Le scan a échoué (erreur {status}) : réessayez dans un instant.", es: "El escaneo ha fallado (error {status}): inténtalo de nuevo en un momento." },
  scanUnreadable: { fr: "Réponse du scan invalide : aucune étiquette exploitable", es: "Respuesta del escaneo no válida: ninguna etiqueta utilizable" },
  photoFormat: { fr: "Choisissez une photo au format JPG, PNG, WebP ou HEIC (iPhone).", es: "Elige una foto en formato JPG, PNG, WebP o HEIC (iPhone)." },
  photoTooHeavy: {
    fr: "Photo trop lourde ({size}) : {max} au maximum. Reprenez la photo en plus basse résolution ou faites une capture d'écran de l'étiquette.",
    es: "Foto demasiado pesada ({size}): {max} como máximo. Vuelve a hacer la foto con menor resolución o haz una captura de pantalla de la etiqueta.",
  },
  photoHeicTooHeavy: {
    fr: "Photo iPhone trop lourde ({size}) et illisible par ce navigateur : réglez l'appareil photo sur «\u00a0Le plus compatible\u00a0» (Réglages > Appareil photo > Formats), ou ouvrez le site dans Safari.",
    es: "Foto de iPhone demasiado pesada ({size}) e ilegible para este navegador: ajusta la cámara en «El más compatible» (Ajustes > Cámara > Formatos) o abre el sitio en Safari.",
  },
} as const;

export function clientError(key: keyof typeof TEXTS, params: Record<string, string | number> = {}): string {
  return TEXTS[key][clientLocale()].replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ""));
}

/** Texte d'un échec HTTP dont le corps n'est pas lisible. */
export function statusError(status: number): string {
  if (status === 401) return clientError("sessionExpired");
  if (status === 404) return clientError("notFound");
  if (status === 413) return clientError("tooLarge");
  if (status === 429) return clientError("tooManyRequests");
  if (status >= 500) return clientError("unavailable");
  return clientError("refused", { status });
}
