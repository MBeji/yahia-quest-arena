/**
 * LES REFUS DE L'EXAMEN BLANC (stabilisation S5e). Sortis de `TranslationKeys` avec leurs
 * valeurs (`exam/{fr,en,ar}.ts`), comme `keep.types.ts` : les catalogues `i18n-fr` et
 * `i18n-ar` sont au plafond de leur budget, et ces sept phrases ne servent qu'à la route
 * `/examen/$examId` — elles voyagent avec elle, pas avec chaque page.
 *
 * Une clé par code stable que lève `exam.server.ts` (`MOCK_EXAM_*`, `exam-error-codes.ts`).
 */
export type ExamErrorTranslations = {
  notFound: string;
  empty: string;
  alreadyRanked: string;
  sessionNotFound: string;
  finished: string;
  notFinished: string;
  deadlinePassed: string;
};
