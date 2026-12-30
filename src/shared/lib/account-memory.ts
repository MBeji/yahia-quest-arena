// CE QUE L'APPAREIL RETIENT D'UN COMPTE — et qu'une déconnexion VOULUE doit emporter.
//
// POURQUOI (stabilisation 2026-12, S1 — changement de compte sur un poste partagé). Trois mémoires
// de l'appareil portent ce qu'un élève connecté vient de faire, sans être rattachées à son compte :
//
//   * les brouillons de quête (`nn:quest-draft:v1:<exercice>:<variante>`) — le suivant qui ouvrait
//     la même quête retrouvait les réponses du précédent déjà cochées ;
//   * les tests de niveau retenus (`na9ra.placement.v1`) et leurs brouillons — « ton dernier
//     résultat » affichait la note du précédent ;
//   * l'endroit où chaque cours a été laissé (`na9ra.reading.v1`) — « reprendre » aurait proposé
//     au suivant la lecture du précédent.
//
// CE QUI DÉCIDE : LE GESTE, PAS LA FIN DE SESSION. Une session qui MEURT (expiration, révocation)
// n'emporte rien — l'élève se reconnecte et retrouve sa quête où il l'avait laissée, c'est tout
// l'intérêt du brouillon. Seule une déconnexion DEMANDÉE dit « je rends ce poste ».
//
// CE QUI RESTE, À DESSEIN :
//   * le test de niveau d'un visiteur SANS compte : rien ne l'efface avant sa connexion, où il se
//     rattache au compte (études 38-39) — on ne passe ici qu'à la déconnexion ;
//   * le code de suivi (`xp-scholars-suivi-code`) : un parent sans compte l'a gardé par une case
//     cochée, et « oublier ce code » est son geste à lui ;
//   * la file des soumissions (`nn:outbox:v1`) : une réponse validée ne se perd pas ;
//   * les mémoires qui ne disent rien d'une personne (portes de quiz, visite, astuces du guide).
//
// Les clés sont RECOPIÉES ici depuis les features qui écrivent ces mémoires (`placement-memory.ts`,
// `quest-draft.ts`) : ce module n'est chargé qu'à la déconnexion, et les y faire importer en ferait
// un fichier de plus sur chaque page. `account-memory.test.ts` écrit par les vraies fonctions des
// features puis oublie par ici — il tombe le jour où une clé change d'un seul côté.

/** Les tests de niveau que l'appareil retient. */
export const PLACEMENT_MEMORY_KEY = "na9ra.placement.v1";
/** Le brouillon d'un test de niveau en cours (`sessionStorage`). */
export const PLACEMENT_DRAFT_PREFIX = "na9ra.placement.draft.";
/** Le brouillon d'une quête en cours. */
export const QUEST_DRAFT_PREFIX = "nn:quest-draft:v1:";

/** La section où un cours a été laissé. */
export const READING_POSITION_KEY = "na9ra.reading.v1";

const ACCOUNT_BOUND = [
  PLACEMENT_MEMORY_KEY,
  PLACEMENT_DRAFT_PREFIX,
  QUEST_DRAFT_PREFIX,
  READING_POSITION_KEY,
];

function forgetIn(storage: Storage): void {
  for (const key of Object.keys(storage)) {
    if (ACCOUNT_BOUND.some((bound) => key.startsWith(bound))) storage.removeItem(key);
  }
}

/** Oublie ce que l'appareil retenait du compte qui se déconnecte. Ne lève jamais. */
export function forgetAccountMemories(): void {
  if (typeof window === "undefined") return;
  for (const read of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      forgetIn(read());
    } catch {
      // Stockage refusé : il n'y avait rien à oublier.
    }
  }
}
