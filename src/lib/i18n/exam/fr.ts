import type { ExamErrorTranslations } from "../exam.types";

export const frExamErrors: ExamErrorTranslations = {
  notFound: "Cet examen n'est pas disponible.",
  empty: "Cet examen n'a plus d'épreuve — il sera republié bientôt.",
  alreadyRanked: "Tu as déjà passé cet examen en mode classé. Tu peux le refaire en entraînement.",
  sessionNotFound: "Cette copie est introuvable.",
  finished: "Cette copie est déjà rendue.",
  notFinished: "Le corrigé s'ouvre une fois la copie rendue.",
  deadlinePassed: "Le temps est écoulé — ta copie a été rendue en l'état.",
};
