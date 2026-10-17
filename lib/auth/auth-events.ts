/**
 * Signal « la session vient de changer » côté navigateur.
 *
 * La connexion et la déconnexion se font par navigation client
 * (`router.push`), sans rechargement : les composants montés une fois dans le
 * layout racine (le panier, #29) ne le verraient pas autrement.
 */
export const AUTH_CHANGE_EVENT = "pb:auth-change";

export function notifyAuthChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}
