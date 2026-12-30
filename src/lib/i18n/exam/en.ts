import type { ExamErrorTranslations, ExamListTranslations } from "../exam.types";

export const enExamErrors: ExamErrorTranslations = {
  notFound: "This exam isn't available.",
  empty: "This exam has no papers left — it will be published again soon.",
  alreadyRanked: "You've already sat this exam for ranking. You can retake it as practice.",
  sessionNotFound: "This paper can't be found.",
  finished: "This paper has already been handed in.",
  notFinished: "The answers open once your paper is handed in.",
  deadlinePassed: "Time's up — your paper was handed in as it stood.",
};

export const enExamList: ExamListTranslations = {
  groupSeveral: "Papers covering several subjects",
  noneForClass: "No mock exam for your class yet.",
  otherClasses: "Exams for other classes ({n})",
  jumpToSubject: "Go to a subject",
  hallTitle: "Bac mock exams",
  hallProgress: "Papers handed in: {done} of {n}",
  hallNext: "Next to sit",
  hallAllDone: "You have sat them all. You can retake them as practice.",
  hallSeeAll: "See all exams",
};
