/**
 * Recall mode (étude 17) — le repli d'un `get_recall_questions` en échec. Les PORTES du
 * démarrage (rappel verrouillé, mission inéligible) ne passent plus par une phrase :
 * `startExerciseSession` rend un code stable (`start-gate-codes.ts`) que l'écran
 * traduit (stabilisation S5e).
 */
export const RECALL_NOT_ELIGIBLE_MESSAGE = "Cette mission ne peut pas être jouée en mode Rappel.";
