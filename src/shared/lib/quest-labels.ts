// Per-quest localized labels keyed by the EXERCISE's content language (ar/fr/en),
// which can differ from the UI locale (e.g. an Arabic subject viewed in a French
// UI). Kept out of the quest route to keep that file under the max-lines cap.

export type QuestContentLang = "ar" | "fr" | "en";

/**
 * Recall mode (étude 17, R-12) — the "extra characters" bar shown under the
 * recall input. STATICALLY defined per content language, NEVER derived from the
 * expected answer (a per-answer bar would leak its letters — same anti-leak
 * posture as R-1). Arabic chips render in RTL order at the call site. English
 * needs no bar (its answers use plain ASCII); an empty palette hides it.
 */
export const RECALL_CHAR_BAR: Record<QuestContentLang, string[]> = {
  fr: ["à", "â", "ç", "é", "è", "ê", "ë", "î", "ï", "ô", "û", "ù", "œ"],
  ar: ["أ", "إ", "آ", "ء", "ؤ", "ئ", "ة", "ى"],
  en: [],
};

/**
 * Clavier d'appoint arabe (étude 20 lot 5) — l'alphabet ENTIER, pas seulement
 * les caractères rares de la barre ci-dessus.
 *
 * Pourquoi il existe : la barre de caractères suppose qu'on a déjà un clavier
 * arabe et qu'il ne manque que la hamza. La session de production du
 * 2026-07-15 a montré l'inverse — un enfant de 6 ans tapait « NAMLA » en
 * lettres latines parce qu'il n'avait AUCUN clavier arabe. Sans les 28 lettres,
 * la question lui reste inaccessible quoi qu'il sache.
 *
 * Il est proposé, jamais imposé : replié par défaut, il n'encombre pas celui
 * qui a déjà son clavier. Statique par construction — jamais dérivé de la
 * réponse, qu'il trahirait.
 */
export const AR_KEYPAD_ROWS: string[][] = [
  ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د"],
  ["ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط"],
  ["ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م"],
  ["ن", "ه", "و", "ي", "ة", "ى", "ء", "أ"],
];

/** Langues qui reçoivent le clavier d'appoint (aujourd'hui : l'arabe seul). */
export const KEYPAD_BY_LANG: Record<QuestContentLang, string[][]> = {
  ar: AR_KEYPAD_ROWS,
  fr: [],
  en: [],
};

export type QuestLabels = {
  lockedTitle: string;
  lockedBody: string;
  takeQuiz: string;
  review: string;
  back: string;
  quizPassedBanner: string;
  quizFailedBanner: string;
  quizTooFast: string;
  quizInstruction: string;
  eliteLockedTitle: string;
  /** Porte de parcours fermée (dormante en phase gratuite) — jamais « premium ». */
  parcoursLockedBody: string;
  parcoursComingSoonBody: string;
  numericPlaceholder: string;
  numericHint: string;
  numericInvalid: string;
  numericSign: string;
  orderingHint: string;
  matchingHint: string;
  moveUp: string;
  moveDown: string;
  multiHint: string;
  unsupportedTitle: string;
  unsupportedBody: string;
  // Recall mode (étude 17) — driven by the CONTENT language (an Arabic mission
  // shows its recall banner/placeholder in Arabic even in a French UI).
  recallBanner: string;
  recallPlaceholder: string;
  recallHint: string;
  recallKeypadShow: string;
  recallKeypadHide: string;
  recallInsertChar: string;
  recallLockedTitle: string;
  recallLockedBody: string;
  recallNotEligibleTitle: string;
  recallNotEligibleBody: string;
  recallReplayQcm: string;
  // Retour immédiat par question (levier 01). Registre de la LANGUE DE CONTENU,
  // comme les bannières de quiz : le verdict s'affiche contre la question, pas
  // dans la chrome de l'UI (une matière arabe corrige en arabe, UI française).
  feedbackCorrect: string;
  feedbackWrong: string;
  /** Sous un « pas tout à fait » du quiz, qui ne donne pas la bonne réponse : où la trouver. */
  feedbackQuizWrong: string;
  /** « Bonne réponse : {answer} » — {answer} est rendu par `getDisplayChoice`. */
  feedbackAnswerIs: string;
  feedbackContinue: string;
  feedbackFinish: string;
  // Garde d'exercice (`ExerciseGuardZone`) — la question masquée hors de la fenêtre,
  // puis ce que la sortie coûte. `{n}` = sorties comptées, `{max}` = seuil.
  guardAwayTitle: string;
  guardAwayBody: string;
  guardNoticeTitle: string;
  guardNoticeStay: string;
  guardNoticeCount: string;
  guardNoticeLast: string;
  guardNoticeNoReward: string;
  guardResume: string;
  guardFullscreenTitle: string;
  guardFullscreenBody: string;
  guardFullscreenResume: string;
};

export function buildQuestLabels(qlang: QuestContentLang): QuestLabels {
  return {
    lockedTitle: {
      ar: "🧠 أوّلًا اختبار فهم الدرس",
      fr: "🧠 D'abord le quiz du chapitre",
      en: "🧠 First, the chapter quiz",
    }[qlang],
    lockedBody: {
      // Relevé « première visite » (2026-11-12, C-1) : 4 657 pages de mission s'ouvrent sur cet
      // écran pour un visiteur neuf. La phrase dit ce qui OUVRE la mission et ce que ça coûte
      // (é31 R-20 : le gain, jamais la perte) — plus « réessaie » à qui n'a rien essayé.
      ar: "تُفتح هذه المهمّة حالما تنجح في اختبار فهم الدرس: بضعة أسئلة حول الدرس. يمكنك قراءة الدرس قبل ذلك.",
      fr: "Cette mission s'ouvre dès que tu réussis le quiz de compréhension du chapitre : quelques questions sur le cours. Tu peux lire le cours avant.",
      en: "This mission opens as soon as you pass the chapter's comprehension quiz: a few questions on the lesson. You can read the lesson first.",
    }[qlang],
    takeQuiz: {
      ar: "🧠 إجراء اختبار الفهم",
      fr: "🧠 Passer le quiz de compréhension",
      en: "🧠 Take the comprehension quiz",
    }[qlang],
    review: { ar: "📖 مراجعة الدرس", fr: "📖 Réviser le cours", en: "📖 Review the lesson" }[qlang],
    back: { ar: "العودة إلى المادة", fr: "Retour à la matière", en: "Back to subject" }[qlang],
    quizPassedBanner: {
      ar: "✅ تهانينا! لقد فهمت الدرس، وفُتحت لك التمارين.",
      fr: "✅ Bravo ! Tu as compris le cours, les exercices sont débloqués.",
      en: "✅ Well done! You understood the lesson — the exercises are unlocked.",
    }[qlang],
    quizFailedBanner: {
      ar: "❌ لم تبلغ 80% المطلوبة. عُد لقراءة الدرس جيّدًا ثمّ أعِد الاختبار.",
      fr: "❌ Tu n'as pas atteint les 80% requis. Relis bien le cours, puis refais le quiz.",
      en: "❌ You did not reach the required 80%. Re-read the lesson, then retake the quiz.",
    }[qlang],
    // Shown when a quiz reaches the score but was rushed (< 4s/question): the
    // chapter stays locked, mirroring the connected gate's anti-rush rule.
    quizTooFast: {
      ar: "⏱️ أجبت بسرعة كبيرة. خذ وقتك لقراءة كلّ سؤال، ثمّ أعِد المحاولة.",
      fr: "⏱️ Tu as répondu trop vite. Prends le temps de lire chaque question, puis réessaie.",
      en: "⏱️ You answered too fast. Take your time to read each question, then try again.",
    }[qlang],
    // Le quiz dit « juste » ou « faux » à chaque question, JAMAIS la bonne réponse
    // (20261229120000) : la consigne ne promet donc que le verdict. Affichée SOUS la question,
    // avant toute réponse, elle ne peut pas dire « réponse enregistrée » (relevé du 2026-11-12, C-6).
    quizInstruction: {
      ar: "أجب، وستعرف فورًا إن كانت إجابتك صحيحة.",
      fr: "Réponds : tu sauras tout de suite si c'est juste.",
      en: "Answer, and you'll know right away if it's correct.",
    }[qlang],
    eliteLockedTitle: {
      ar: "👑 تحدّي النخبة مقفل",
      fr: "👑 Défi élite verrouillé",
      en: "👑 Elite challenge locked",
    }[qlang],
    parcoursLockedBody: {
      ar: "هذا المسار غير مفتوح لك بعد.",
      fr: "Ce parcours n'est pas encore ouvert pour toi.",
      en: "This track isn't open to you yet.",
    }[qlang],
    parcoursComingSoonBody: {
      ar: "هذا المسار سيُتاح قريبًا.",
      fr: "Ce parcours sera bientôt disponible.",
      en: "This track is coming soon.",
    }[qlang],
    // Native numeric entry (Tier B — B1). Math notation stays LTR/Western digits
    // in every language (project rule), hence the Western example in Arabic too.
    numericPlaceholder: {
      ar: "إجابتك (عدد)",
      fr: "Ta réponse (nombre)",
      en: "Your answer (number)",
    }[qlang],
    numericHint: {
      ar: "اكتب عددًا — مثال: 3.14 أو -5",
      fr: "Saisis un nombre — ex. 3,14 ou -5",
      en: "Type a number — e.g. 3.14 or -5",
    }[qlang],
    numericInvalid: {
      ar: "أدخل عددًا صحيحًا أو عشريًّا فقط.",
      fr: "Entre uniquement un nombre (entier ou décimal).",
      en: "Enter a number only (integer or decimal).",
    }[qlang],
    // Le bouton « ± » : le pavé décimal d'iOS n'a pas de touche « moins ».
    numericSign: {
      ar: "تغيير الإشارة (موجب أو سالب)",
      fr: "Changer le signe (plus ou moins)",
      en: "Toggle the sign (plus or minus)",
    }[qlang],
    // Native drag-&-drop boards (Tier B — B2): ordering (arrange the steps) and
    // matching (align each right-hand item with its left-hand partner).
    orderingHint: {
      ar: "اسحب العناصر (أو استعمل الأسهم) لترتيبها في الترتيب الصحيح.",
      fr: "Fais glisser les éléments (ou utilise les flèches) pour les ranger dans le bon ordre.",
      en: "Drag the items (or use the arrows) to arrange them in the right order.",
    }[qlang],
    matchingHint: {
      ar: "أعد ترتيب العمود الثاني (سحب أو أسهم) حتى يقابل كلّ عنصر شريكه.",
      fr: "Réordonne la colonne de droite (glisser ou flèches) pour aligner chaque élément avec son partenaire.",
      en: "Reorder the second column (drag or arrows) so each item faces its partner.",
    }[qlang],
    moveUp: { ar: "تحريك لأعلى", fr: "Monter", en: "Move up" }[qlang],
    moveDown: { ar: "تحريك لأسفل", fr: "Descendre", en: "Move down" }[qlang],
    // Native multi-select (Tier B — B3): the explicit "select ALL" mention (US-3)
    // is the whole point — a checkbox list is fair only when this is unmistakable.
    multiHint: {
      ar: "⚠️ اختر كلّ الإجابات الصحيحة — قد يكون هناك أكثر من إجابة واحدة.",
      fr: "⚠️ Sélectionne TOUTES les bonnes réponses — il peut y en avoir plusieurs.",
      en: "⚠️ Select ALL the correct answers — there may be more than one.",
    }[qlang],
    // R-3 rollback posture: an item whose type this client can't render is shown
    // as cleanly unavailable (it scores as unanswered), never a crashed session.
    unsupportedTitle: {
      ar: "⚠️ سؤال غير متاح",
      fr: "⚠️ Question indisponible",
      en: "⚠️ Question unavailable",
    }[qlang],
    unsupportedBody: {
      ar: "هذا النوع من الأسئلة غير مدعوم في هذه النسخة. تقدّم إلى السؤال الموالي.",
      fr: "Ce type de question n'est pas encore pris en charge ici. Passe à la question suivante.",
      en: "This question type isn't supported here yet. Move on to the next question.",
    }[qlang],
    // Recall mode (étude 17). The header banner announces the stake before play
    // (no options, XP ×1,5); the input placeholder/hint frame the free-text
    // answer; the char-bar aria template names each inserted character; the two
    // lock screens mirror QuizLockScreen for the R-3 gates.
    recallBanner: {
      ar: "🧠 وضع الاسترجاع · بلا خيارات · نقاط الخبرة ×1.5",
      fr: "🧠 Mode Rappel · sans options · XP ×1,5",
      en: "🧠 Recall mode · no options · XP ×1.5",
    }[qlang],
    recallPlaceholder: {
      ar: "اكتب إجابتك",
      fr: "Tape ta réponse",
      en: "Type your answer",
    }[qlang],
    recallHint: {
      ar: "اكتب إجابتك ثمّ اضغط Enter للتحقّق.",
      fr: "Tape ta réponse, puis Entrée pour valider.",
      en: "Type your answer, then press Enter to validate.",
    }[qlang],
    // {char} is the character inserted by the tapped chip.
    recallKeypadShow: {
      ar: "لوحة المفاتيح العربية",
      fr: "Clavier arabe",
      en: "Arabic keyboard",
    }[qlang],
    recallKeypadHide: {
      ar: "إخفاء لوحة المفاتيح",
      fr: "Masquer le clavier",
      en: "Hide the keyboard",
    }[qlang],
    recallInsertChar: {
      ar: "إدراج {char}",
      fr: "insérer {char}",
      en: "insert {char}",
    }[qlang],
    recallLockedTitle: {
      ar: "🔒 وضع الاسترجاع مقفل",
      fr: "🔒 Mode Rappel verrouillé",
      en: "🔒 Recall mode locked",
    }[qlang],
    recallLockedBody: {
      ar: "أنجِز هذه المهمّة أوّلًا بنسبة 100% في نمط الاختيار من متعدّد لفتح وضع الاسترجاع.",
      fr: "Réussis d'abord cette mission à 100 % en QCM pour débloquer le mode Rappel.",
      en: "First complete this mission at 100% in multiple-choice to unlock recall mode.",
    }[qlang],
    recallNotEligibleTitle: {
      ar: "الاسترجاع غير متاح",
      fr: "Rappel indisponible",
      en: "Recall unavailable",
    }[qlang],
    recallNotEligibleBody: {
      ar: "لا يمكن لعب هذه المهمّة في وضع الاسترجاع.",
      fr: "Cette mission ne peut pas être jouée en mode Rappel.",
      en: "This mission can't be played in recall mode.",
    }[qlang],
    recallReplayQcm: {
      ar: "أعِد لعب المهمّة في نمط الاختيار من متعدّد",
      fr: "Rejouer la mission en QCM",
      en: "Replay the mission in multiple-choice",
    }[qlang],
    feedbackCorrect: {
      ar: "✅ إجابة صحيحة !",
      fr: "✅ Bonne réponse !",
      en: "✅ Correct!",
    }[qlang],
    feedbackWrong: {
      ar: "❌ ليس تمامًا.",
      fr: "❌ Pas tout à fait.",
      en: "❌ Not quite.",
    }[qlang],
    feedbackQuizWrong: {
      ar: "الجواب موجود في الدرس: يمكنك مراجعته ثم إعادة الاختبار.",
      fr: "La réponse est dans le cours : tu pourras le relire, puis refaire le quiz.",
      en: "The answer is in the lesson: you can reread it, then retake the quiz.",
    }[qlang],
    feedbackAnswerIs: {
      ar: "الإجابة الصحيحة : {answer}",
      fr: "Bonne réponse : {answer}",
      en: "Correct answer: {answer}",
    }[qlang],
    feedbackContinue: {
      ar: "متابعة",
      fr: "Continuer",
      en: "Continue",
    }[qlang],
    feedbackFinish: {
      ar: "إنهاء المهمة",
      fr: "Terminer la quête",
      en: "Finish the quest",
    }[qlang],
    guardAwayTitle: {
      ar: "السؤال مخفيّ",
      fr: "Question masquée",
      en: "Question hidden",
    }[qlang],
    guardAwayBody: {
      ar: "عُد إلى هذه النافذة لمواصلة التمرين.",
      fr: "Reviens sur cette fenêtre pour continuer l'exercice.",
      en: "Come back to this window to continue the exercise.",
    }[qlang],
    guardNoticeTitle: {
      ar: "لقد غادرت نافذة التمرين",
      fr: "Tu as quitté la fenêtre de l'exercice",
      en: "You left the exercise window",
    }[qlang],
    guardNoticeStay: {
      ar: "أثناء التمرين، ابقَ في هذه الصفحة: يُخفى السؤال حالما تغادرها.",
      fr: "Pendant un exercice, reste sur cette page : la question est masquée dès que tu en sors.",
      en: "During an exercise, stay on this page: the question is hidden as soon as you leave it.",
    }[qlang],
    guardNoticeCount: {
      ar: "خروج رقم {n} — عند الخروج رقم {max} لن تُحتسب هذه المحاولة: لا نقاط خبرة ولا قطع ولا نجمة ولا نجاح في الاختبار.",
      fr: "Sortie n° {n} — à la sortie n° {max}, cette partie ne compte plus : ni XP, ni pièces, ni étoile, ni quiz validé.",
      en: "Exit {n} — at exit {max}, this run stops counting: no XP, no coins, no star, no quiz passed.",
    }[qlang],
    guardNoticeLast: {
      ar: "خروج رقم {n} — خروج آخر ولن تُحتسب هذه المحاولة: لا نقاط خبرة ولا قطع ولا نجمة ولا نجاح في الاختبار.",
      fr: "Sortie n° {n} — encore une, et cette partie ne comptera plus : ni XP, ni pièces, ni étoile, ni quiz validé.",
      en: "Exit {n} — one more and this run stops counting: no XP, no coins, no star, no quiz passed.",
    }[qlang],
    guardNoticeNoReward: {
      ar: "خروج رقم {n} — لم تعد هذه المحاولة تُحتسب: لا نقاط خبرة ولا قطع ولا نجمة ولا نجاح في الاختبار. يمكنك إكمالها للتدرّب.",
      fr: "Sortie n° {n} — cette partie ne compte plus : ni XP, ni pièces, ni étoile, ni quiz validé. Tu peux la terminer pour t'entraîner.",
      en: "Exit {n} — this run no longer counts: no XP, no coins, no star, no quiz passed. You can finish it for practice.",
    }[qlang],
    guardResume: {
      ar: "متابعة التمرين",
      fr: "Reprendre l'exercice",
      en: "Resume the exercise",
    }[qlang],
    guardFullscreenTitle: {
      ar: "لقد غادرت وضع ملء الشاشة",
      fr: "Tu as quitté le plein écran",
      en: "You left full screen",
    }[qlang],
    guardFullscreenBody: {
      ar: "أثناء التمرين، لا يظهر السؤال إلا في وضع ملء الشاشة. مغادرته تُحتسب خروجًا.",
      fr: "Pendant un exercice, la question ne s'affiche qu'en plein écran. En sortir compte comme une sortie.",
      en: "During an exercise, the question only shows in full screen. Leaving it counts as an exit.",
    }[qlang],
    guardFullscreenResume: {
      ar: "العودة إلى ملء الشاشة",
      fr: "Revenir en plein écran",
      en: "Back to full screen",
    }[qlang],
  };
}
