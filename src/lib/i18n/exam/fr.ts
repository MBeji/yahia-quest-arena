import type { ExamErrorTranslations, ExamListTranslations } from "../exam.types";

export const frExamErrors: ExamErrorTranslations = {
  notFound: "Cet examen n'est pas disponible.",
  empty: "Cet examen n'a plus d'épreuve — il sera republié bientôt.",
  alreadyRanked: "Tu as déjà passé cet examen en mode classé. Tu peux le refaire en entraînement.",
  sessionNotFound: "Cette copie est introuvable.",
  finished: "Cette copie est déjà rendue.",
  notFinished: "Le corrigé s'ouvre une fois la copie rendue.",
  deadlinePassed: "Le temps est écoulé — ta copie a été rendue en l'état.",
};

export const frExamList: ExamListTranslations = {
  groupSeveral: "Épreuves à plusieurs matières",
  noneForClass: "Pas encore d'examen blanc pour ta classe.",
  otherClasses: "Examens des autres classes ({n})",
  jumpToSubject: "Aller à une matière",
  hallTitle: "Examens blancs du bac",
  hallProgress: "Copies rendues\u00A0: {done} sur {n}",
  hallNext: "À passer maintenant",
  hallAllDone: "Tu les as tous passés. Tu peux les refaire en entraînement.",
  hallSeeAll: "Voir tous les examens",
};
