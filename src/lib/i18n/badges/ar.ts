import type { BadgeTranslations } from "../badge.types";

export const arBadges: BadgeTranslations = {
  badgeCollection: {
    families: {
      debut: "الخطوات الأولى",
      serie: "السلاسل",
      maitrise: "الإتقان",
      arene: "الحلبة",
      saison: "الموسم",
    },
    labels: {
      first_quest: { name: "أوّل مهمّة", condition: "إنهاء أوّل مهمّة" },
      level_10: { name: "الرتبة 10", condition: "بلوغ المستوى 10" },
      streak_7: { name: "شعلة 7 أيّام", condition: "المواظبة 7 أيّام متتالية" },
      streak_30: { name: "الشعلة الأسطوريّة", condition: "المواظبة 30 يومًا متتاليًا" },
      perfect_score: { name: "نتيجة كاملة", condition: "الحصول على 100٪ في مهمّة" },
      speed_demon: {
        name: "عفريت السرعة",
        condition: "إنهاء مهمّة بنجاح في أقلّ من 60 ثانية",
      },
      math_blitz: {
        name: "برق الحساب",
        condition: "الحصول على 95٪ أو أكثر في مهمّة رياضيات",
      },
      math_master: {
        name: "سيّد الرياضيات",
        condition: "النجاح في 10 مهمّات رياضيات بنسبة 80٪ أو أكثر",
      },
      polyglot: {
        name: "متعدّد اللغات",
        condition: "النجاح في مهمّة بكلّ لغة من ثلاث لغات محتوى مختلفة",
      },
      boss_slayer: { name: "قاهر الزعماء", condition: "اجتياز 10 طوابق من القبو إجمالًا" },
      collector: { name: "جامع الكنوز", condition: "امتلاك 5 أغراض مختلفة" },
      rich_kid: { name: "الوريث الثريّ", condition: "بلوغ 500 عملة" },
      league_podium: {
        name: "منصّة الدوري",
        condition: "إنهاء أسبوع دوري في الذهب أو البلاتين أو الألماس",
      },
      event_rentree: {
        name: "العودة المدرسيّة 2026",
        condition: "إنجاز تحدّي العودة المدرسيّة خلال فترته",
      },
      event_synthese: {
        name: "الفروض التأليفيّة",
        condition: "النجاح في 3 مهمّات بنسبة 90٪ خلال أسبوعَي الفروض التأليفيّة",
      },
      event_ramadan: {
        name: "رمضان 1448",
        condition: "إنجاز 3 مهمّات خلال أسبوعَي تحدّي رمضان",
      },
      event_revisions: {
        name: "مراجعات ماي",
        condition: "النجاح في 5 مهمّات بنسبة 90٪ خلال أسبوعَي مراجعات ماي",
      },
      first_seal: {
        name: "الختم الأوّل",
        condition: "نيل أوّل ختم مادّة",
      },
      subject_elite: {
        name: "مادّة النخبة",
        condition: "نيل ختم ⭐⭐⭐⭐ لمادّة — كلّ فصولها متقَنة",
      },
      parcours_covered: {
        name: "قسم مغطّى",
        condition: "نيل ختم ⭐ في كلّ مواد القسم",
      },
    },
    familyProgress: "{n}/{total}",
    locked: "لم يُفتح بعد",
    collectionProgress: "الأوسمة: {n} من {total}",
  },
};
