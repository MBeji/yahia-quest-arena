// L'EXPIRATION D'UN JETON SE COMPTE SUR L'HORLOGE DE L'APPAREIL — pas sur celle du serveur.
//
// CE QUE LA MESURE A MONTRÉ (stabilisation 2026-12, axe S1). 103 « Unauthorized: Invalid token »
// en trente jours pour 104 profils, presque tous d'un seul poste. Les journaux du service Auth ont
// tranché : ce poste envoyait un jeton expiré depuis vingt-deux minutes, et `client_errors` le
// montrait convaincu d'en avoir encore pour cinquante-sept. Son horloge retarde d'une heure — un
// fuseau mal réglé, le cas ordinaire d'un PC familial.
//
// POURQUOI ÇA SUFFIT À CASSER LA SESSION. Le service Auth rend `expires_at`, un instant ABSOLU lu
// sur SON horloge. auth-js le compare ensuite à `Date.now()` — celle de l'appareil — partout où il
// décide : `getSession()` (faut-il rafraîchir ?), le ticker d'`autoRefreshToken`, la reprise au
// retour d'onglet. Une horloge en retard d'une heure fait donc croire, pendant une heure entière
// après la mort du jeton, qu'il est encore bon : chaque chargement de page part avec un jeton que
// le serveur refuse. Une horloge en AVANCE fait l'inverse : tout jeton neuf paraît déjà périmé, et
// chaque appel déclenche un rafraîchissement.
//
// LE CORRECTIF. La seule grandeur qui ne dépend d'aucune horloge murale est une DURÉE :
// `expires_in`, « ce jeton vit encore tant de secondes ». On la pose sur l'horloge de l'appareil au
// moment où le jeton arrive — `expires_at = maintenant(appareil) + expires_in` — et toutes les
// comparaisons d'auth-js redeviennent justes, quel que soit le décalage. C'est exactement ce que
// fait auth-js quand le serveur ne rend pas `expires_at` (`_sessionResponse`) ; on le lui fait faire
// toujours.
//
// CE QUE ÇA NE COUVRE PAS, et qui reste rattrapé par `auth-attacher` : une session DÉJÀ stockée
// avec l'instant du serveur (jusqu'à son prochain rafraîchissement) ; le retour d'une connexion
// Google, dont la session arrive dans le fragment d'URL et non par `fetch` (jusqu'à son premier
// rafraîchissement, une heure plus tard) ; une horloge que l'on corrige en cours de session. Le
// rattrapage réactif reste donc en place — il devient l'exception.
//
// Le branchement sur le client est dans `auth-fetch.ts`.
//
// N'importe rien : ce module est lu par le client du navigateur, il doit rester inerte à l'import.

/**
 * Le corps d'une réponse Auth, avec `expires_at` recalé sur l'horloge de l'appareil.
 *
 * Rend LE MÊME objet quand il n'y a rien à recaler (pas une session, ou durée illisible) : l'appelant
 * s'en sert pour ne pas reconstruire une réponse qu'il n'a pas touchée.
 */
export function alignExpiryToDeviceClock(body: unknown, nowMs: number): unknown {
  const session = body as { access_token?: unknown; expires_in?: unknown } | null;
  // Un corps qui n'est pas un objet n'a ni jeton ni durée : les deux lectures rendent `undefined`.
  return session &&
    typeof session.access_token === "string" &&
    typeof session.expires_in === "number" &&
    session.expires_in > 0
    ? { ...session, expires_at: Math.round(nowMs / 1000) + session.expires_in }
    : body;
}
