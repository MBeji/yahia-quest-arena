import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/shared/integrations/supabase/auth-middleware";
import { isRateLimited } from "@/shared/lib/rate-limit";
import { logger } from "@/shared/lib/logger";

// ---------- Garde d'exercice : une sortie de fenêtre, déclarée au retour ----------
/**
 * Compte une sortie de fenêtre dans la SESSION de la partie (migration
 * 20261129100000). Le lecteur l'appelle quand l'élève revient dans la fenêtre
 * après une absence comptée (`src/shared/lib/exercise-guard.ts`).
 *
 * Meilleure tentative, jamais une panne : cet appel part pendant que l'élève joue,
 * et rien de ce qui lui arrive ne doit casser l'écran. Une erreur, un plafond de
 * débit ou une partie déjà rendue rendent `focusLosses: null` — le lecteur garde
 * alors son compte local. Le total rendu est celui du serveur : il survit au
 * rechargement, et c'est lui que `submit_exercise_attempt` lit pour la récompense.
 */
export const reportSessionDeparture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        sessionId: z.guid(),
        // La RPC borne de toute façon la durée à l'horloge du serveur.
        awaySeconds: z.number().int().min(0).max(86_400),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ focusLosses: number | null }> => {
    const { supabase, userId } = context;

    // Une sortie comptée dure au moins quelques secondes : trente par minute est déjà
    // hors de tout usage, et ferme la surface à un balayage.
    if (await isRateLimited(supabase, `session_departure_${userId}`, 30, 60_000)) {
      return { focusLosses: null };
    }

    const { data: rows, error } = await supabase.rpc("record_session_departure", {
      p_session_id: data.sessionId,
      p_away_seconds: data.awaySeconds,
    });

    if (error) {
      logger.warn("quest.reportSessionDeparture: record failed", {
        sessionId: data.sessionId,
        error: error.message,
      });
      return { focusLosses: null };
    }

    return { focusLosses: rows?.[0]?.focus_losses ?? null };
  });
