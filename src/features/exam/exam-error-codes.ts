/**
 * LES REFUS DE L'EXAMEN BLANC, dits par un CODE stable (stabilisation S5e).
 *
 * Les RPC `*_mock_exam*` lèvent un jeton `MOCK_EXAM_*` ; `exam.server.ts` le rend tel quel
 * au client, qui le traduit (`exam-error-label.ts`, catalogue `@/lib/i18n/exam`). Avant, le
 * serveur rendait une phrase française, montrée en français quelle que soit la langue.
 *
 * Module SANS import : le serveur et le client le lisent tous les deux.
 */
export const EXAM_ERROR_CODES = [
  "MOCK_EXAM_NOT_FOUND",
  "MOCK_EXAM_EMPTY",
  "MOCK_EXAM_ALREADY_RANKED",
  "MOCK_EXAM_SESSION_NOT_FOUND",
  "MOCK_EXAM_FINISHED",
  "MOCK_EXAM_NOT_FINISHED",
  "MOCK_EXAM_DEADLINE_PASSED",
] as const;

export type ExamErrorCode = (typeof EXAM_ERROR_CODES)[number];

/** Le code que porte le message brut d'une RPC (le jeton, éventuellement avec un contexte). */
export function examErrorCodeIn(message: string): ExamErrorCode | null {
  return EXAM_ERROR_CODES.find((code) => message.includes(code)) ?? null;
}

/** Le code que porte une erreur reçue d'une server fn de l'examen, ou `null`. */
export function examErrorCode(error: unknown): ExamErrorCode | null {
  const message = error instanceof Error ? error.message : "";
  return (EXAM_ERROR_CODES as readonly string[]).includes(message)
    ? (message as ExamErrorCode)
    : null;
}
