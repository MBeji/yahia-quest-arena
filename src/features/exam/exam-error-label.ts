import type { ExamErrorTranslations } from "@/lib/i18n/exam.types";
import { translatedError, type ErrorLabels } from "@/shared/lib/error-message";
import { examErrorCode, type ExamErrorCode } from "./exam-error-codes";

const KEY: Record<ExamErrorCode, keyof ExamErrorTranslations> = {
  MOCK_EXAM_NOT_FOUND: "notFound",
  MOCK_EXAM_EMPTY: "empty",
  MOCK_EXAM_ALREADY_RANKED: "alreadyRanked",
  MOCK_EXAM_SESSION_NOT_FOUND: "sessionNotFound",
  MOCK_EXAM_FINISHED: "finished",
  MOCK_EXAM_NOT_FINISHED: "notFinished",
  MOCK_EXAM_DEADLINE_PASSED: "deadlinePassed",
};

/**
 * Ce que l'élève lit quand un appel de l'examen a échoué (stabilisation S5e) : le refus
 * nommé dans sa langue, ou — pour une panne, dont le serveur ne rend qu'un libellé générique
 * français — le libellé de l'écran (`translatedError` : session morte, réseau, cadence).
 */
export function examErrorLabel(
  error: unknown,
  copy: ExamErrorTranslations,
  labels: ErrorLabels,
): string {
  const code = examErrorCode(error);
  return code ? copy[KEY[code]] : translatedError(error, labels);
}
