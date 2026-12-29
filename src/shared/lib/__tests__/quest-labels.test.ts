// @vitest-environment node
import { describe, it, expect } from "vitest";
import { buildQuestLabels, type QuestContentLang } from "@/shared/lib/quest-labels";

// The quest screens (quiz-gate lock, banners, review CTA) are labeled in the
// EXERCISE's content language, not the UI locale — a regression here ships the
// wrong language to students mid-quest. Assert every key exists per language
// and that the three languages actually differ (no copy-paste fallback).
describe("buildQuestLabels", () => {
  const langs: QuestContentLang[] = ["fr", "en", "ar"];

  it.each(langs)("returns a complete, non-empty label set for %s", (lang) => {
    const labels = buildQuestLabels(lang);
    for (const [key, value] of Object.entries(labels)) {
      expect(value, `${key} (${lang})`).toBeTruthy();
      expect(typeof value).toBe("string");
    }
  });

  it("localizes each key differently per language", () => {
    const fr = buildQuestLabels("fr");
    const en = buildQuestLabels("en");
    const ar = buildQuestLabels("ar");
    for (const key of Object.keys(fr) as (keyof typeof fr)[]) {
      expect(fr[key]).not.toBe(en[key]);
      expect(fr[key]).not.toBe(ar[key]);
      expect(en[key]).not.toBe(ar[key]);
    }
  });

  it("keeps the lock/unlock journey wording (quiz gate contract)", () => {
    const fr = buildQuestLabels("fr");
    expect(fr.lockedTitle).toContain("quiz du chapitre");
    expect(fr.lockedBody).toContain("quiz");
    expect(fr.quizFailedBanner).toContain("80%");
    expect(fr.quizPassedBanner).toContain("débloqués");
    expect(buildQuestLabels("en").quizFailedBanner).toContain("80%");
  });

  it("promises a right-or-wrong verdict during the quiz, never the right answer", () => {
    // Le quiz dit juste ou faux tout de suite (20261229120000) ; la bonne réponse, elle, se
    // cherche dans le cours — la consigne ne doit donc pas promettre une correction.
    expect(buildQuestLabels("fr").quizInstruction).toContain("tout de suite");
    expect(buildQuestLabels("fr").quizInstruction).not.toMatch(/correction|bonne réponse/i);
    expect(buildQuestLabels("en").quizInstruction).toContain("right away");
    expect(buildQuestLabels("fr").feedbackQuizWrong).toContain("dans le cours");
    expect(buildQuestLabels("ar").feedbackQuizWrong).toContain("الدرس");
  });
});
