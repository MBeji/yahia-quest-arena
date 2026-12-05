// LA SESSION A ÉTÉ TERMINÉE PAR LE SERVEUR — le seul témoin possible, c'est la requête elle-même.
//
// POURQUOI CE MODULE EXISTE (stabilisation 2026-12, S1). Quand le service Auth REFUSE un
// rafraîchissement (session révoquée, déconnexion depuis un autre appareil, jeton de
// rafraîchissement périmé), auth-js efface la session et émet `SIGNED_OUT` — le même événement que
// pour une déconnexion ordinaire dans un autre onglet. La garde de l'espace connecté ne pouvait donc
// pas distinguer « la session est MORTE » de « quelqu'un s'est déconnecté » : elle renvoyait à la
// connexion sans un mot, et l'élève perdait la page où il était.
//
// La différence n'existe qu'à un endroit : la réponse HTTP du rafraîchissement. `auth-fetch.ts`
// l'observe au passage, sans y toucher, et la garde lit le résultat ici.
//
// N'importe rien : lu par le client du navigateur, il doit rester inerte à l'import.

/** Au-delà, le refus n'explique plus la fin de session qu'on observe. */
const RECENT_MS = 60_000;

let refusedAtMs = Number.NEGATIVE_INFINITY;

/** Retient qu'un rafraîchissement vient d'être refusé par le service Auth. */
export function noteRefreshRefused(nowMs: number = Date.now()): void {
  refusedAtMs = nowMs;
}

/**
 * La session vient-elle d'être terminée par le serveur (et non par un geste de l'utilisateur) ?
 * L'écart est pris en valeur absolue : une horloge qui recule ne fabrique pas un refus « récent »
 * de plusieurs heures.
 */
export function sessionEndedByServer(nowMs: number = Date.now()): boolean {
  return Math.abs(nowMs - refusedAtMs) < RECENT_MS;
}

/** Oublie le refus retenu — réservé aux tests. */
export function resetSessionEndForTests(): void {
  refusedAtMs = Number.NEGATIVE_INFINITY;
}
