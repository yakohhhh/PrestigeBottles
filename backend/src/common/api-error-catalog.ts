/**
 * Catalogue des erreurs d'API et d'authentification (#204) : un `code` stable,
 * un statut HTTP et un texte par langue. Le corps d'une erreur vaut
 * `{ statusCode, code, params?, message }` ; `message` est dans la langue de la
 * requête (`lang()`), `code` et `params` ne dépendent jamais de la langue.
 *
 * Renommer un code casse les clients : en ajouter un nouveau plutôt.
 * Sans dépendance à Nest : lu aussi par `proxy.ts` et les routes Next. Pour
 * lever une erreur dans un service : `apiError()` (`api-errors.ts`).
 */
import { lang, type Lang } from './lang';

type Params = Record<string, string | number>;
interface Entry {
  status: number;
  fr: string;
  es: string;
}

/** `{nom}` : remplacé par le paramètre du même nom. */
const CATALOG = {
  // ── Génériques : une erreur levée sans code prend celui de son statut ──
  'requete-invalide': { status: 400, fr: 'Demande invalide', es: 'Solicitud no válida' },
  'non-authentifie': { status: 401, fr: 'Non authentifié', es: 'Sesión no iniciada' },
  'acces-reserve': { status: 403, fr: 'Accès réservé', es: 'Acceso reservado' },
  introuvable: { status: 404, fr: 'Ressource introuvable', es: 'Recurso no encontrado' },
  'route-introuvable': { status: 404, fr: 'Cannot {methode} {chemin}', es: 'Cannot {methode} {chemin}' },
  conflit: { status: 409, fr: 'Cette action n\'est plus possible : rechargez la page', es: 'Esta acción ya no es posible: recarga la página' },
  'trop-volumineux': { status: 413, fr: 'Contenu trop volumineux', es: 'Contenido demasiado grande' },
  'type-non-supporte': { status: 415, fr: 'Type de contenu non pris en charge', es: 'Tipo de contenido no admitido' },
  'trop-de-requetes': { status: 429, fr: 'Trop de requêtes : patientez un instant', es: 'Demasiadas solicitudes: espera un momento' },
  'erreur-interne': { status: 500, fr: 'Erreur interne du serveur', es: 'Error interno del servidor' },
  'backend-indisponible': { status: 502, fr: 'Service momentanément injoignable', es: 'Servicio no accesible en este momento' },
  'service-indisponible': { status: 503, fr: 'Le service est temporairement indisponible. Veuillez réessayer plus tard.', es: 'El servicio no está disponible temporalmente. Inténtalo más tarde.' },

  // ── Validation ──
  'corps-invalide': { status: 400, fr: 'Corps de requête invalide', es: 'Cuerpo de la solicitud no válido' },
  'json-requis': { status: 400, fr: 'Un objet JSON valide est requis', es: 'Se requiere un objeto JSON válido' },
  'champs-requis': { status: 400, fr: 'Champs requis : {champs}', es: 'Campos obligatorios: {champs}' },
  'donnees-invalides': { status: 400, fr: 'Données invalides : {champs}', es: 'Datos no válidos: {champs}' },
  'identifiant-invalide': { status: 400, fr: 'Identifiant invalide', es: 'Identificador no válido' },
  'champ-vide': { status: 400, fr: '{champ} ne peut pas être vide', es: '{champ} no puede estar vacío' },
  'prix-min-max': { status: 400, fr: 'Le prix minimum doit être inférieur ou égal au prix maximum', es: 'El precio mínimo debe ser inferior o igual al precio máximo' },
  'donnees-refusees': { status: 400, fr: 'Données refusées : une contrainte de la base n’est pas respectée', es: 'Datos rechazados: no se respeta una restricción de la base de datos' },
  'valeur-deja-utilisee': { status: 409, fr: 'Cette valeur est déjà utilisée', es: 'Este valor ya está en uso' },

  // ── Compte et authentification ──
  'token-manquant': { status: 401, fr: 'Token manquant', es: 'Falta el token de sesión' },
  'token-invalide': { status: 401, fr: 'Token invalide ou expiré', es: 'Token no válido o caducado' },
  'origine-refusee': { status: 403, fr: 'Origine non autorisée', es: 'Origen no autorizado' },
  'identifiants-incorrects': { status: 401, fr: 'Email ou mot de passe incorrect', es: 'Correo electrónico o contraseña incorrectos' },
  'mot-de-passe-actuel-incorrect': { status: 401, fr: 'Mot de passe actuel incorrect', es: 'La contraseña actual no es correcta' },
  'mot-de-passe-requis': { status: 400, fr: 'Le mot de passe est requis', es: 'La contraseña es obligatoria' },
  'utilisateur-introuvable': { status: 404, fr: 'Utilisateur introuvable', es: 'Usuario no encontrado' },
  'email-non-confirme': { status: 403, fr: 'Confirmez votre adresse email avant de vous connecter.', es: 'Confirma tu correo electrónico antes de iniciar sesión.' },
  // Volontairement neutre : ni le code ni le texte ne disent qu'un compte existe.
  'compte-impossible': { status: 409, fr: 'Impossible de créer un compte avec cette adresse.', es: 'No se puede crear una cuenta con esta dirección.' },
  // Codes publiés avant ce catalogue (#203), lus par l'inscription : inchangés.
  weak_password: { status: 400, fr: 'Mot de passe trop faible : choisissez un mot de passe plus long et moins courant.', es: 'Contraseña demasiado débil: elige una más larga y menos común.' },
  same_password: { status: 400, fr: 'Le nouveau mot de passe doit être différent de l’actuel.', es: 'La nueva contraseña debe ser distinta de la actual.' },
  'majorite-requise': { status: 400, fr: 'La déclaration de majorité est requise', es: 'Se requiere la declaración de mayoría de edad' },
  'compte-verrouille': { status: 429, fr: 'Trop de tentatives échouées. Réessayez dans {minutes} minute(s).', es: 'Demasiados intentos fallidos. Inténtalo de nuevo en {minutes} minuto(s).' },
  'trop-de-tentatives': { status: 429, fr: 'Trop de tentatives. Veuillez patienter.', es: 'Demasiados intentos. Espera un momento.' },
  'trop-de-reinitialisations': { status: 429, fr: 'Trop de demandes de réinitialisation. Réessayez plus tard.', es: 'Demasiadas solicitudes de restablecimiento. Inténtalo más tarde.' },
  'lien-reinitialisation-requis': { status: 403, fr: 'Ouvrez le lien de réinitialisation reçu par e-mail pour choisir un nouveau mot de passe.', es: 'Abre el enlace de restablecimiento recibido por correo para elegir una nueva contraseña.' },
  'reinitialisation-indisponible': { status: 503, fr: 'La réinitialisation par e-mail n\'est pas disponible dans ce mode.', es: 'El restablecimiento por correo no está disponible en este modo.' },
  'google-indisponible': { status: 503, fr: 'La connexion Google est temporairement indisponible.', es: 'El acceso con Google no está disponible temporalmente.' },
  'authentification-indisponible': { status: 503, fr: 'Authentification temporairement indisponible', es: 'Autenticación no disponible temporalmente' },
  'authentification-refusee': { status: 400, fr: 'Impossible de terminer cette demande.', es: 'No se puede completar esta solicitud.' },
  'suppression-compte-indisponible': { status: 503, fr: 'La suppression du compte est temporairement indisponible.', es: 'La eliminación de la cuenta no está disponible temporalmente.' },
  'langue-non-prise-en-charge': { status: 400, fr: 'Langue non prise en charge', es: 'Idioma no admitido' },

  // ── Cave, insights et rapports ──
  'bouteille-introuvable': { status: 404, fr: 'Bouteille introuvable', es: 'Botella no encontrada' },
  'trop-de-bouteilles': { status: 400, fr: 'Au plus {max} bouteilles par requête', es: 'Como máximo {max} botellas por solicitud' },
  'liste-bouteilles-invalide': { status: 400, fr: 'ids doit être une liste d\'identifiants de bouteilles séparés par des virgules', es: 'ids debe ser una lista de identificadores de botellas separados por comas' },
  'rapprochement-change': { status: 409, fr: 'Le rapprochement proposé pour cette bouteille a changé : rechargez la fiche', es: 'La correspondencia propuesta para esta botella ha cambiado: recarga la ficha' },
  'rapprochement-certain': { status: 409, fr: 'Ce rapprochement est certain : aucune confirmation n\'est nécessaire', es: 'Esta correspondencia es segura: no hace falta confirmarla' },
  'rapport-cave-vide': { status: 400, fr: 'Votre cave est vide : ajoutez au moins une bouteille pour générer un rapport.', es: 'Tu bodega está vacía: añade al menos una botella para generar un informe.' },
  'rapport-introuvable': { status: 404, fr: 'Rapport introuvable', es: 'Informe no encontrado' },
  'rapport-non-signable': { status: 409, fr: 'Le rapport est en statut « {statut} » : seul un rapport en attente d\'expert peut être contre-signé', es: 'El informe está en estado «{statut}»: solo se puede refrendar un informe pendiente de experto' },
  'rapport-deja-signe': { status: 409, fr: 'Le rapport vient d’être contre-signé par un autre expert', es: 'Otro experto acaba de refrendar el informe' },

  // ── Scan ──
  'image-requise': { status: 400, fr: 'Un fichier image est requis (champ: image)', es: 'Se requiere un archivo de imagen (campo: image)' },
  'image-trop-volumineuse': { status: 400, fr: 'Image trop volumineuse ({maxMo} Mo max)', es: 'Imagen demasiado grande (máx. {maxMo} MB)' },
  'image-refusee': { status: 400, fr: 'Photo refusée : envoyez une image JPG, PNG, WebP ou HEIC de moins de 4 Mo.', es: 'Foto rechazada: envía una imagen JPG, PNG, WebP o HEIC de menos de 4 MB.' },
  'image-illisible': { status: 400, fr: 'Image illisible ou format non supporté', es: 'Imagen ilegible o formato no admitido' },
  'image-heic-illisible': { status: 400, fr: 'Photo iPhone (HEIC) illisible : réglez l\'appareil photo sur «\u00a0Le plus compatible\u00a0» (Réglages > Appareil photo > Formats) ou envoyez la photo en JPEG.', es: 'Foto de iPhone (HEIC) ilegible: ajusta la cámara en «El más compatible» (Ajustes > Cámara > Formatos) o envía la foto en JPEG.' },
  'image-trop-grande': { status: 400, fr: 'Photo trop grande (plus de {maxMegapixels} millions de pixels) : envoyez-la en plus basse résolution.', es: 'Foto demasiado grande (más de {maxMegapixels} millones de píxeles): envíala con menor resolución.' },
  'millesime-invalide': { status: 400, fr: 'Le millésime doit être une année à 4 chiffres ou « NV »', es: 'La añada debe ser un año de 4 cifras o «NV»' },
  'format-inconnu': { status: 400, fr: 'Format inconnu : {format}', es: 'Formato desconocido: {format}' },
  'vin-absent-du-referentiel': { status: 404, fr: 'Vin {vin} absent du référentiel', es: 'El vino {vin} no está en el catálogo de referencias' },

  // ── Marché ──
  'millesime-introuvable': { status: 404, fr: 'Millésime introuvable', es: 'Añada no encontrada' },
  'code-barres-invalide': { status: 400, fr: 'Code-barres invalide (8, 12, 13 ou 14 chiffres)', es: 'Código de barras no válido (8, 12, 13 o 14 cifras)' },
  'open-food-facts-indisponible': { status: 503, fr: 'Open Food Facts momentanément indisponible', es: 'Open Food Facts no está disponible en este momento' },
  'source-inconnue': { status: 404, fr: 'Source inconnue : {source}', es: 'Fuente desconocida: {source}' },
  'source-non-synchronisable': { status: 400, fr: 'La source {source} ne se synchronise pas ({raison})', es: 'La fuente {source} no se sincroniza ({raison})' },
  'source-a-la-demande': { status: 400, fr: 'La source {source} ne se synchronise pas : consultation à la demande uniquement (conditions {source})', es: 'La fuente {source} no se sincroniza: solo consulta bajo demanda (condiciones de {source})' },
  'import-source-refusee': { status: 400, fr: 'Import impossible dans la source {source}', es: 'No se puede importar en la fuente {source}' },
  'import-indisponible': { status: 503, fr: 'Base de données non configurée : import indisponible', es: 'Base de datos sin configurar: importación no disponible' },
  'cron-non-configure': { status: 503, fr: 'CRON_SECRET non configuré', es: 'CRON_SECRET sin configurar' },
  'cron-non-autorise': { status: 401, fr: 'Non autorisé', es: 'No autorizado' },

  // ── Modules gelés (#210) : catalogue, annonces, stockage ──
  'produit-introuvable': { status: 404, fr: 'Produit introuvable', es: 'Producto no encontrado' },
  'slug-deja-utilise': { status: 409, fr: 'Le slug {slug} est déjà utilisé', es: 'El slug {slug} ya está en uso' },
  'categorie-non-autorisee': { status: 400, fr: 'Catégorie non autorisée : {categorie}. Le catalogue ne propose que des vins et des champagnes ({autorisees}).', es: 'Categoría no autorizada: {categorie}. El catálogo solo ofrece vinos y champanes ({autorisees}).' },
  'categorie-inconnue': { status: 400, fr: 'Catégorie inconnue : {categorie}', es: 'Categoría desconocida: {categorie}' },
  'sous-categorie-inconnue': { status: 400, fr: 'Sous-catégorie inconnue pour {categorie} : {sousCategorie}', es: 'Subcategoría desconocida para {categorie}: {sousCategorie}' },
  'prix-trop-bas': { status: 400, fr: 'Le prix doit être d\'au moins {min} € : le site ne vend pas de bouteille en dessous de ce seuil.', es: 'El precio debe ser de al menos {min} €: el sitio no vende botellas por debajo de ese umbral.' },
  'prix-barre-invalide': { status: 400, fr: 'compareAtPrice doit être supérieur au prix', es: 'compareAtPrice debe ser superior al precio' },
  'alcool-trop-eleve': { status: 400, fr: 'Degré d\'alcool trop élevé pour un vin ({max} % vol. maximum) : les spiritueux ne sont pas vendus.', es: 'Graduación demasiado alta para un vino (máximo {max} % vol.): no se venden destilados.' },
  'contenance-invalide': { status: 400, fr: 'La contenance doit être comprise entre {min} et {max} mL.', es: 'La capacidad debe estar entre {min} y {max} mL.' },
  'spiritueux-refuses': { status: 400, fr: 'Les spiritueux ne sont pas acceptés : uniquement des vins et des champagnes.', es: 'No se admiten destilados: solo vinos y champanes.' },
  'annonce-introuvable': { status: 404, fr: 'Annonce introuvable', es: 'Anuncio no encontrado' },
  'annonce-prix-trop-bas': { status: 400, fr: 'Prix trop bas : {min} € minimum par bouteille (équivalent 75 cl), soit {prix} € ici.', es: 'Precio demasiado bajo: mínimo {min} € por botella (equivalente a 75 cl), aquí {prix} €.' },
  'annonce-statut-public': { status: 400, fr: 'status doit être active, reservee ou vendue pour la liste publique', es: 'status debe ser active, reservee o vendue en la lista pública' },
  'annonce-vendue': { status: 409, fr: 'Une annonce vendue ne peut plus être modifiée', es: 'Un anuncio vendido ya no se puede modificar' },
  'annonce-reservee': { status: 409, fr: 'Annonce réservée : seul son statut peut changer (remettez-la en ligne ou retirez-la)', es: 'Anuncio reservado: solo puede cambiar su estado (vuelve a publicarlo o retíralo)' },
  'annonce-transition': { status: 409, fr: 'Transition impossible : {de} → {vers}', es: 'Transición imposible: {de} → {vers}' },
  'annonce-modifiee': { status: 409, fr: 'L’annonce a changé entre-temps : rechargez-la', es: 'El anuncio ha cambiado mientras tanto: recárgalo' },
  'annonce-a-retirer': { status: 409, fr: 'Retirez l’annonce avant de la supprimer (seuls les brouillons et les annonces retirées peuvent l’être)', es: 'Retira el anuncio antes de eliminarlo (solo se pueden eliminar borradores y anuncios retirados)' },
  'annonce-non-vendable': { status: 409, fr: 'Seule une annonce active ou réservée peut être vendue (statut actuel : {statut})', es: 'Solo se puede vender un anuncio activo o reservado (estado actual: {statut})' },
  'annonce-prix-vente-trop-bas': { status: 400, fr: 'soldPriceEur doit être d\'au moins {min} €', es: 'soldPriceEur debe ser de al menos {min} €' },
  'annonce-bouteille-absente': { status: 400, fr: 'cellarBottleId : cette bouteille n’est pas dans votre cave', es: 'cellarBottleId: esta botella no está en tu bodega' },
  'entrepot-inconnu': { status: 404, fr: 'Entrepôt {entrepot} inconnu', es: 'Almacén {entrepot} desconocido' },
  'garde-domicile-avec-entrepot': { status: 400, fr: 'warehouseId n\'a pas de sens pour une garde à domicile', es: 'warehouseId no tiene sentido para una guarda en casa' },
  'garde-entrepot-requis': { status: 400, fr: 'warehouseId est requis pour une garde « {type} »', es: 'warehouseId es obligatorio para una guarda «{type}»' },
  'garde-type-different': { status: 400, fr: 'L\'entrepôt {entrepot} est de type « {typeEntrepot} », pas « {type} »', es: 'El almacén {entrepot} es de tipo «{typeEntrepot}», no «{type}»' },
} as const satisfies Record<string, Entry>;

export type ApiErrorCode = keyof typeof CATALOG;
export const API_ERROR_CATALOG: Readonly<Record<ApiErrorCode, Entry>> = CATALOG;

type ParamNames<T extends string> = T extends `${string}{${infer Name}}${infer Rest}` ? Name | ParamNames<Rest> : never;
/** Paramètres d'un code, lus dans son texte français : un oubli ne compile pas. */
export type ApiErrorParams<C extends ApiErrorCode> = { [K in ParamNames<(typeof CATALOG)[C]['fr']>]: string | number };

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  params?: Params;
  message: string;
  /** Délai d'attente en secondes (429). */
  retryAfter?: number;
}

export interface ApiErrorOptions {
  /** Statut différent de celui du catalogue (ex. même erreur en 401 et 404). */
  status?: number;
  retryAfter?: number;
  /** Langue explicite, hors de `withLang` (proxy.ts). */
  lang?: Lang;
}

/** Arguments après le code : `params` obligatoire seulement si le texte en a. */
export type ApiErrorArgs<C extends ApiErrorCode> = [ParamNames<(typeof CATALOG)[C]['fr']>] extends [never]
  ? [params?: Record<string, never>, options?: ApiErrorOptions]
  : [params: ApiErrorParams<C>, options?: ApiErrorOptions];

/** Corps JSON d'une erreur, texte dans la langue de la requête. */
export function apiErrorBody<C extends ApiErrorCode>(code: C, ...[params, options = {}]: ApiErrorArgs<C>): ApiErrorBody {
  const entry = API_ERROR_CATALOG[code];
  const values = (params ?? {}) as Params;
  const message = entry[options.lang ?? lang()].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
  return {
    statusCode: options.status ?? entry.status,
    code,
    ...(Object.keys(values).length ? { params: values } : {}),
    message,
    ...(options.retryAfter === undefined ? {} : { retryAfter: options.retryAfter }),
  };
}

const GENERIC_BY_STATUS: Readonly<Record<number, ApiErrorCode>> = {
  400: 'requete-invalide', 401: 'non-authentifie', 403: 'acces-reserve', 404: 'introuvable', 409: 'conflit',
  413: 'trop-volumineux', 415: 'type-non-supporte', 422: 'requete-invalide', 429: 'trop-de-requetes',
  500: 'erreur-interne', 502: 'backend-indisponible', 503: 'service-indisponible', 504: 'backend-indisponible',
};

/**
 * Corps d'erreur homogène depuis n'importe quel corps d'exception : un corps
 * codé est gardé ; une erreur du framework (ParseUUIDPipe, ParseFilePipe,
 * ThrottlerGuard, route inconnue), en anglais et sans code, reçoit celui de sa
 * cause ou, à défaut, de son statut. Le texte d'origine n'est pas renvoyé.
 */
export function normalizeApiError(status: number, body: unknown): ApiErrorBody {
  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : { message: body };
  if (typeof raw.code === 'string') return { statusCode: status, ...raw } as ApiErrorBody;
  const retryAfter = typeof raw.retryAfter === 'number' ? raw.retryAfter : undefined;
  const options = { status, retryAfter };
  const message = raw.message;
  if (typeof message === 'string') {
    const route = status === 404 ? /^Cannot ([A-Z]+) (\S+)$/.exec(message) : null;
    if (route) return apiErrorBody('route-introuvable', { methode: route[1], chemin: route[2] }, options);
    if (status === 400 && /uuid is expected/i.test(message)) return apiErrorBody('identifiant-invalide', {}, options);
    if (status === 400 && /file (type|size)|expected (type|size)|File is required/i.test(message)) return apiErrorBody('image-refusee', {}, options);
  }
  const generic = GENERIC_BY_STATUS[status] ?? (status >= 500 ? 'erreur-interne' : 'requete-invalide');
  return (apiErrorBody as (code: ApiErrorCode, params: Params, options: ApiErrorOptions) => ApiErrorBody)(generic, {}, options);
}
