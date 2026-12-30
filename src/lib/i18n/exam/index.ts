/**
 * Catalogue des refus de l'examen blanc (stabilisation S5e) — chargé avec la route
 * `/examen/$examId`, pas avec l'application. Pourquoi : `../exam.types.ts`. Trois langues
 * d'un coup (moins d'un kilo-octet), comme `keep/` : un refus s'affiche sans attendre le réseau.
 */
import { useI18n } from "../hooks";
import type { ExamErrorTranslations, ExamListTranslations } from "../exam.types";
import type { Locale } from "../types";
import { arExamErrors, arExamList } from "./ar";
import { enExamErrors, enExamList } from "./en";
import { frExamErrors, frExamList } from "./fr";

const examErrorCatalogs: Record<Locale, ExamErrorTranslations> = {
  ar: arExamErrors,
  en: enExamErrors,
  fr: frExamErrors,
};

/** Les refus de l'examen dans la langue de l'interface. */
export function useExamErrorsT(): ExamErrorTranslations {
  return examErrorCatalogs[useI18n().locale];
}

const examListCatalogs: Record<Locale, ExamListTranslations> = {
  ar: arExamList,
  en: enExamList,
  fr: frExamList,
};

/** Le rangement par classe et la carte du Hall, dans la langue de l'interface. */
export function useExamListT(): ExamListTranslations {
  return examListCatalogs[useI18n().locale];
}
