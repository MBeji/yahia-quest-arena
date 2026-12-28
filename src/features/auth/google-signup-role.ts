// LE CHOIX « PARENT » À TRAVERS L'ALLER-RETOUR CHEZ GOOGLE.
//
// L'inscription par e-mail porte le rôle choisi dans ses métadonnées (`handle_new_user` le lit).
// Google, lui, n'en transmet aucune : le compte naît toujours « élève », et un parent qui avait bien
// coché « Parent » se retrouvait dans l'assistant de choix de classe (constat du 2026-12-28).
//
// `sessionStorage`, et pas `localStorage` comme le retour au point de départ : l'aller-retour se fait
// dans le même onglet, et un choix laissé en route ne doit pas resservir demain à quelqu'un d'autre
// sur le même poste. Rien de sensible ici — la décision finale est au serveur (`declareParentRole`).
const STORAGE_KEY = "na9ra.googleParent.v1";

/** À appeler à CHAQUE départ chez Google : un départ « élève » efface un choix « parent » abandonné. */
export function rememberGoogleParentChoice(isParent: boolean): void {
  try {
    if (isParent) window.sessionStorage.setItem(STORAGE_KEY, "1");
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Stockage refusé (navigation privée) : l'assistant d'accueil repose la question, rien n'est perdu.
  }
}

/** Le choix gardé, et on l'oublie : il ne vaut que pour le retour qu'il attendait. */
export function consumeGoogleParentChoice(): boolean {
  try {
    const kept = window.sessionStorage.getItem(STORAGE_KEY) === "1";
    window.sessionStorage.removeItem(STORAGE_KEY);
    return kept;
  } catch {
    return false;
  }
}
