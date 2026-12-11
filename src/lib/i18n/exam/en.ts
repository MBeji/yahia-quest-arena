import type { ExamErrorTranslations } from "../exam.types";

export const enExamErrors: ExamErrorTranslations = {
  notFound: "This exam isn't available.",
  empty: "This exam has no papers left — it will be published again soon.",
  alreadyRanked: "You've already sat this exam for ranking. You can retake it as practice.",
  sessionNotFound: "This paper can't be found.",
  finished: "This paper has already been handed in.",
  notFinished: "The answers open once your paper is handed in.",
  deadlinePassed: "Time's up — your paper was handed in as it stood.",
};
