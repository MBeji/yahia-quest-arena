// Feature: Quest (exercise flow)
// Public API — import from "@/features/quest"

export {
  getSubject,
  getExercise,
  startExerciseSession,
  submitAttempt,
  revealHint,
} from "./quest.server";
export { getChapterLesson, getManuelPageUrls, getSubjectParcours } from "./quest.lesson.server";
export type { ManuelPage } from "./quest.lesson.server";
export { checkAnswersPublic, scoreQuizPublic } from "./quest.practice.server";
export { getExerciseParcours } from "./quest.parcours.server";
export type { ExerciseParcours } from "./quest.parcours.server";
// Module ÉTROIT (comme `quest.training`) : le verdict par question ne doit pas
// tirer tout `quest.server` dans le chunk qui l'importe.
export { checkQuestion } from "./quest.check.server";
export { reportSessionDeparture } from "./quest.guard.server";
// Module sans import d'exécution — le lire ne doit PAS tirer le module serveur dans le
// chunk `index` du client (régression de budget, étude 17). Codes des portes : S5e.
export { startGateCode, startGateOutcome } from "./start-gate-codes";
export type { StartGateCode } from "./start-gate-codes";
export { computeNextExerciseId } from "./next-exercise";
export { noXpReason } from "./no-xp-reason";
export { exerciseRouteFor } from "./exercise-route";
// Chargé UNIQUEMENT par un `import()` dynamique depuis `__root.tsx` : il tire
// `quest.server` et `quest-draft`, qui n'ont rien à faire dans le chunk index.
export { registerQuestOutboxSender } from "./quest-outbox";
export { getAttemptProgress } from "./quest.progress.server";
