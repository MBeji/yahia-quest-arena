// LE `fetch` DU CLIENT SUPABASE — il regarde passer les réponses du service Auth, et rien d'autre.
//
// Deux soins, tous deux nés d'une mesure (stabilisation 2026-12, S1) :
//   1. une session rendue voit son expiration recalée sur l'horloge de l'APPAREIL
//      (`device-clock.ts` — l'horloge en retard d'une heure, 103 « Invalid token ») ;
//   2. un rafraîchissement REFUSÉ est retenu (`session-end.ts`), pour que la garde de l'espace
//      connecté dise « ta session a expiré » au lieu de renvoyer à la connexion sans un mot.
//
// Tout le reste traverse intact — même objet `Response`, corps non lu : une lecture PostgREST, une
// réponse Auth sans session, une panne.
//
// ⚠️ CE MODULE EST CHARGÉ À LA DEMANDE (`import()` dans `client.ts`), et c'est voulu : le client
// Supabase vit dans le bundle d'entrée de chaque page, dont le budget se compte à l'octet près.
// Seul un appel au service Auth — connexion, rafraîchissement — fait venir ce fichier ; une lecture
// de catalogue ne le paie jamais.
import { alignExpiryToDeviceClock } from "./device-clock";
import { noteRefreshRefused } from "./session-end";

// La garde de l'espace connecté lit le refus PAR ICI : `session-end.ts` n'a ainsi qu'un seul
// importateur et voyage dans ce fichier, au lieu de coûter un fichier de plus à précharger.
export { sessionEndedByServer } from "./session-end";

/** Soigne UNE réponse du service Auth (`href` : l'adresse demandée). Ne lève jamais. */
export async function careForAuthResponse(response: Response, href: string): Promise<Response> {
  const { status } = response;
  if (!response.ok) {
    // Seul un refus PROUVÉ compte — un 4xx qui n'est pas un 429. Une panne de transport, un 5xx
    // ou une limitation de débit ne disent rien de la session : même partage que
    // `isTerminalRefreshFailure` (`auth-attacher.ts`).
    if (status < 500 && status !== 429 && href.includes("grant_type=refresh_token")) {
      noteRefreshRefused();
    }
    return response;
  }
  try {
    const body: unknown = await response.clone().json();
    const aligned = alignExpiryToDeviceClock(body, Date.now());
    return aligned === body
      ? response
      : new Response(JSON.stringify(aligned), { status, headers: response.headers });
  } catch {
    // Corps qui n'est pas du JSON : la réponse d'origine, intacte.
    return response;
  }
}
