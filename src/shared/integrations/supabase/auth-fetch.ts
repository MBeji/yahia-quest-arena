// LE `fetch` DU CLIENT SUPABASE — il regarde passer les réponses du service Auth, et rien d'autre.
//
// Deux soins, tous deux nés d'une mesure (stabilisation 2026-12, S1) :
//   1. une session rendue voit son expiration recalée sur l'horloge de l'APPAREIL
//      (`device-clock.ts` — l'horloge en retard d'une heure, 103 « Invalid token ») ;
//   2. un rafraîchissement REFUSÉ est retenu (`session-end.ts`), pour que la garde de l'espace
//      connecté dise « ta session a expiré » au lieu de renvoyer à la connexion sans un mot.
//
// Tout le reste traverse intact — même objet `Response`, corps non lu : une lecture PostgREST, une
// réponse Auth sans session, une panne. Un seul enrobage pour les deux soins : ce module part dans
// le bundle d'entrée de chaque page, dont le budget se compte à l'octet près.
import { alignExpiryToDeviceClock } from "./device-clock";
import { noteRefreshRefused } from "./session-end";

export function withAuthResponseCare(baseFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await baseFetch(input, init);
    const href = input instanceof Request ? input.url : String(input);
    if (!href.includes("/auth/v1/")) return response;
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
  };
}
