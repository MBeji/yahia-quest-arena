import type { ProgressTranslations } from "../progress.types";

/**
 * ⚠️ Chiffres OCCIDENTAUX (R-17) : le produit affiche « 3/4 », jamais « ٣/٤ ».
 * Les substitutions `{n}`, `{done}`, `{total}`, `{ready}` reçoivent donc des
 * nombres rendus par `String(n)`, et la phrase arabe est écrite pour les
 * accueillir tels quels.
 */
export const arProgress: ProgressTranslations = {
  progress: {
    chapterStars: {
      tier1: "الأساس",
      tier2: "التمرّن",
      tier3: "الزعيم",
      tier4: "النخبة",
      gaugeLabel: "النجوم: {star} من {total}",
      mastered: "متقَن ✓",
      masteredWithNew: "متقَن ✓ · ✨ الجديد: {n}",
      rungCount: "{done}/{total}",
      legend: "تنال النجمة {star} بالنجاح في كلّ المهمّات إلى غاية {tier}.",
      countedRule: "تُحتسب المهمّة من 60٪ فما فوق، شرط ألّا تستعجل.",
      none: "لا نجوم بعد",
    },
    newMissions: "✨ مهمّات جديدة: {n}",
    newChapter: "✨ فصل جديد",
    familyMissions: "مهمّات العائلة {done}/{total}",
    familyMissionsHint: "تمنحك نقاط خبرة؛ أمّا النجوم فتبقى للبرنامج الدراسيّ.",
    seal: {
      heading: "أختام المادّة",
      title: "ختم {stars}",
      none: "لا ختم بعد",
      earnedOn: "نِلته في {date}",
      next: "الختم القادم {stars}: الفصول الجاهزة {ready}/{total}",
      nextWithNew: "الختم القادم {stars}: الفصول الجاهزة {ready}/{total} (الجديدة: {n})",
      rule: "تفوز بختم عندما تنال كلّ فصول المادّة النجمة.",
    },
    effort: {
      heading: "عملك هنا",
      missions: "المهمّات الناجحة: {n}",
      xp: "{n} XP",
      chaptersStarted: "فصول بدأتها: {started}",
      chaptersMastered: "المتقَنة: {mastered}",
    },
    celebration: {
      starTitle: "نجمة الفصل!",
      starTitlePlural: "{n} من النجوم دفعة واحدة!",
      starBody: "نلت النجمة {star} في هذا الفصل. صارت لك إلى الأبد.",
      starMastered: "فصل متقَن: لم يبق فيه ما تفعله.",
      sealTitle: "ختم {stars}",
      sealBody: "كلّ فصول هذه المادّة نالت النجمة. الأمر مؤرّخ، ولا يُمحى.",
      sealHint: "المس للعودة إلى نتيجتك.",
    },
    anonPromise: "سجّل دخولك لتحتفظ بنجومك.",
    noXp: {
      tooFast: "⏱️ أجبت بسرعة كبيرة — لا نقاط خبرة. خذ وقتك لقراءة كل سؤال وفهمه.",
      leftWindow:
        "🚪 غادرت النافذة مرّات كثيرة — لا نقاط خبرة، وهذه المحاولة لا تُحتسب للنجوم ولا لاجتياز الاختبار. ابقَ في صفحة المهمّة من البداية إلى النهاية.",
      underThreshold:
        "🎯 أقلّ من {pct}٪ — لا نقاط خبرة. الإجابة العشوائية لا تفيد: ركّز على الفهم.",
      notImproved:
        "✅ سبق أن نجحت في هذه المهمّة — لا نقاط خبرة جديدة. تجاوز أفضل نتيجة لك فيها لتكسب من جديد.",
      fallback: "لم تكسب نقاط خبرة هذه المرّة.",
    },
  },
};
