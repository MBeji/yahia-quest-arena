// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Le lexique trilingue (docs/content-voice-and-composition.md §2) tenu par un test :
 * « un concept = un mot par langue, partout ». L'audit d'affichage (issue #1228) a
 * relevé des dérives qu'aucun gate ne voyait — `lexicon-drift-banned-terms`,
 * `ar-landing-banned-dungeon-word`, `suivi-public-parent-tunnel`. On relit ici les
 * SOURCES des catalogues : une valeur fautive est rouge où qu'elle soit rangée.
 */
const I18N_DIR = join(process.cwd(), "src", "lib", "i18n");
const SPLIT_DIRS = [
  "parent",
  "badges",
  "progress",
  "guide",
  "placement",
  "install",
  "keep",
  "exam",
  "invite",
  "link-child",
  "study",
];

function sources(locale: "fr" | "en" | "ar"): { file: string; values: string[] }[] {
  const files = [
    join(I18N_DIR, `${locale}.ts`),
    join(I18N_DIR, `${locale}-public.ts`),
    ...SPLIT_DIRS.filter((dir) => readdirSync(join(I18N_DIR, dir)).includes(`${locale}.ts`)).map(
      (dir) => join(I18N_DIR, dir, `${locale}.ts`),
    ),
  ];
  return files.map((file) => ({
    file,
    // Les VALEURS seulement (chaînes entre guillemets doubles) : les noms de clés
    // (`allianceCodeLabel`, `dashboard:`) et les commentaires ne sont pas du texte d'écran.
    values: [...readFileSync(file, "utf8").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]),
  }));
}

function offenders(locale: "fr" | "en" | "ar", banned: RegExp): string[] {
  return sources(locale).flatMap(({ file, values }) =>
    values
      .filter((value) => banned.test(value))
      .map((value) => `${file.slice(I18N_DIR.length + 1)}: ${value}`),
  );
}

describe("lexique — arabe", () => {
  it("« زنزانة » (cellule de prison), avec ou sans article, est banni : le donjon est « القبو »", () => {
    expect(offenders("ar", /زنزانة/)).toEqual([]);
  });

  it("le classement est « الترتيب », jamais « لوحة المتصدرين »", () => {
    expect(offenders("ar", /لوحة المتصدرين/)).toEqual([]);
  });

  it("un seul nom pour le code du tunnel parent : « رمز التحالف »", () => {
    expect(offenders("ar", /^رمز التلميذ$/)).toEqual([]);
  });

  it("un signe devant un nombre interpolé porte sa marque gauche-à-droite", () => {
    // Sans U+200E, « +{xp} » s'affiche « 50+ » dans une page arabe (bidi.ts, `plus`).
    expect(offenders("ar", /(?<!\\u200E)[+−]\{/)).toEqual([]);
  });

  it("une flèche « retour » en tête de libellé pointe à droite", () => {
    expect(offenders("ar", /^←/)).toEqual([]);
  });

  // Glossaire de l'interface (docs/stabilisation-2026-12/glossaire-interface.md) : les
  // graphies que la relecture de décembre 2026 a trouvées en concurrence avec le mot retenu.
  it.each([
    ["le donjon est « القبو », jamais « السرداب »", /السرداب/],
    ["le boss est « الزعيم », jamais « البوس » ni « الوحش »", /البوس|الوحش/],
    ["le pseudo est « اسم مستعار » ; « الكنية » (kunya) est un faux ami", /الكنية/],
    ["la mission s'écrit « مهمّة », pluriel « مهمّات »", /مهامّ?|مهمة|مهمات/],
    [
      "les pièces sont « عملات », jamais « قطع »",
      /(?<![\u0600-\u06FF])(?:ال)?قطع[ةا]?(?![\u0600-\u06FF])/,
    ],
    ["le bac s'écrit « الباكالوريا »", /البكالوريا/],
    ["« votre enfant » est « ابنكم » (le parent est vouvoyé)", /طفلكم?(?![\u0600-\u06FF])/],
    ["« ton parent » est « وليّك »", /والديك|والدك|والدي(?![\u0600-\u06FF])/],
    ["le tableau de bord est « لوحة القيادة »", /لوحة التحكّ?م/],
    ["le spam est « الرسائل غير المرغوب فيها »", /السبام/],
    ["mai est « ماي », le calendrier « الروزنامة »", /مايو|الرزنامة/],
    ["le nom du produit s'écrit sans guillemets", /«نقرا نلعب»/],
  ])("%s", (_rule, banned) => {
    expect(offenders("ar", banned)).toEqual([]);
  });
});

describe("lexique — français", () => {
  it("« code alliance », un seul nom sur tout le tunnel parent", () => {
    expect(offenders("fr", /Alliance Code|Code Alliance|code d'alliance|Code élève/)).toEqual([]);
  });

  it("jamais de jargon non traduit : « dashboard », « streak »", () => {
    expect(offenders("fr", /\b(?:dashboard|streak)\b/i)).toEqual([]);
  });
});

describe("lexique — anglais", () => {
  it("« alliance code », une seule graphie", () => {
    expect(offenders("en", /Alliance Code|Student code/)).toEqual([]);
  });

  // Glossaire de l'interface (docs/stabilisation-2026-12/glossaire-interface.md) : les
  // calques et les noms concurrents que la relecture de décembre 2026 a trouvés.
  it.each([
    ["« exercices corrigés » = exercises with answers", /corrected (?:exercises|missions)/i],
    ["« bulletin » = report card", /school bulletin/i],
    ["« correction » d'un examen = answers", /\bcorrection\b/i],
    ["le suivi parental est le « parent report », jamais « tracking »", /tracking/i],
    ["la régularité est « consistency »", /regularity|diligence/i],
    ["on vérifie une réponse avec « Check », jamais « Validate »", /\bValidate\b/],
    ["le classement est le « leaderboard »", /^Ranking$|national ranking|XP ranking/i],
    ["le tuteur s'appelle El Ostedh", /\bthe (?:Prof|Teacher)\b/],
    ["le Hall des Héros est « Heroes' Hall »", /Heroes Hall/],
    ["le test de niveau est un « placement test »", /level test/i],
    ["la classe n'est pas une « grade » (une note est une « mark »)", /(?<!\{)\bgrades?\b/],
    ["tenu au test de niveau = « solid »", /\bheld\b/],
    ["les devoirs de synthèse sont des « end-of-term exams »", /synthesis/i],
    ["on se connecte avec « Sign in », jamais « Log in »", /\blog ?in\b/i],
    ["le bac s'écrit « Baccalaureate », sans accent", /Baccalauréat/],
    ["aucun mot français resté : parcours = track", /(?<!\{)\bparcours\b(?!\})|\bConcours\b/i],
    ["phase gratuite : ni « premium » ni « subscription »", /premium|subscri/i],
  ])("%s", (_rule, banned) => {
    expect(offenders("en", banned)).toEqual([]);
  });
});
