/**
 * LES PORTES DU DÉMARRAGE D'UNE MISSION, dites par un CODE stable (stabilisation S5e).
 *
 * `start_exercise_session` lève un jeton par porte ; `startExerciseSession` le rend tel quel
 * au client, qui choisit l'écran de verrou et ses textes dans la langue de l'élève
 * (`quest-labels.ts`). Avant, le serveur rendait une phrase française et le client la
 * reconnaissait par son texte (« Parcours premium », « quiz de compréhension ») : une phrase
 * retouchée cassait l'écran, et la phrase s'affichait en français sous une interface arabe.
 *
 * Module SANS import, à dessein : la route connectée le lit, et tirer `quest.server.ts`
 * dans le client ferait grossir le chunk `index` (même règle que `recall-messages.ts`).
 */
import type { StartOutcome } from "./player-types";

export const START_GATE_CODES = [
  "PARCOURS_COMING_SOON",
  "PARCOURS_LOCKED",
  "QUIZ_LOCKED",
  "RECALL_LOCKED",
  "RECALL_NOT_ELIGIBLE",
] as const;

export type StartGateCode = (typeof START_GATE_CODES)[number];

/** Le code de porte que porte cette erreur, ou `null` si c'est une vraie panne. */
export function startGateCode(error: unknown): StartGateCode | null {
  const message = error instanceof Error ? error.message : "";
  return (START_GATE_CODES as readonly string[]).includes(message)
    ? (message as StartGateCode)
    : null;
}

/** L'écran de verrou que commande ce code. */
export function startGateOutcome(code: StartGateCode): Exclude<StartOutcome, { ok: true }> {
  switch (code) {
    case "PARCOURS_COMING_SOON":
      return { ok: false, kind: "premium", comingSoon: true };
    case "PARCOURS_LOCKED":
      return { ok: false, kind: "premium", comingSoon: false };
    case "QUIZ_LOCKED":
      return { ok: false, kind: "quiz" };
    case "RECALL_LOCKED":
      return { ok: false, kind: "recall", reason: "locked" };
    case "RECALL_NOT_ELIGIBLE":
      return { ok: false, kind: "recall", reason: "not-eligible" };
  }
}
