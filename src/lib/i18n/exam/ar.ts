import type { ExamErrorTranslations } from "../exam.types";

export const arExamErrors: ExamErrorTranslations = {
  notFound: "هذا الامتحان غير متاح.",
  empty: "لم يعد في هذا الامتحان أيّ اختبار — سيُنشر من جديد قريبًا.",
  alreadyRanked: "لقد اجتزت هذا الامتحان مع الترتيب. يمكنك إعادته للتمرّن.",
  sessionNotFound: "لم يتم العثور على هذه الورقة.",
  finished: "سُلِّمت هذه الورقة من قبل.",
  notFinished: "يُفتح الإصلاح بعد تسليم الورقة.",
  deadlinePassed: "انتهى الوقت — سُلِّمت ورقتك كما هي.",
};
