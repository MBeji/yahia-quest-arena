// @vitest-environment node
import { describe, it, expect } from "vitest";

import { noXpReason } from "@/features/quest";
import { noXpReasonKey } from "@/features/quest/no-xp-reason";
import { progressTranslations } from "@/lib/i18n/progress";

const fr = progressTranslations("fr").progress.noXp;
const en = progressTranslations("en").progress.noXp;
const ar = progressTranslations("ar").progress.noXp;

describe("noXpReasonKey", () => {
  it("flags a too-fast attempt first (highest precedence)", () => {
    // Even with a passing, improved score, too-fast wins.
    expect(noXpReasonKey({ tooFast: true, scorePct: 90, improved: true })).toBe("tooFast");
  });

  it("flags too many window exits, after too-fast and before the score", () => {
    expect(noXpReasonKey({ tooFast: false, leftWindow: true, scorePct: 40, improved: false })).toBe(
      "leftWindow",
    );
    // Too-fast keeps the highest precedence, as on the server.
    expect(noXpReasonKey({ tooFast: true, leftWindow: true, scorePct: 90, improved: true })).toBe(
      "tooFast",
    );
  });

  it("flags an under-threshold score (< 60%)", () => {
    expect(noXpReasonKey({ tooFast: false, scorePct: 50, improved: true })).toBe("underThreshold");
  });

  it("flags a non-improved score (anti-farm)", () => {
    expect(noXpReasonKey({ tooFast: false, scorePct: 80, improved: false })).toBe("notImproved");
  });

  it("returns at exactly the 60% threshold as not-under-threshold", () => {
    // 60% is a pass, so the reason must NOT be the under-60 branch.
    expect(noXpReasonKey({ tooFast: false, scorePct: 60, improved: false })).toBe("notImproved");
  });

  it("has a generic fallback when no specific reason applies", () => {
    expect(noXpReasonKey({ tooFast: false, scorePct: 80, improved: true })).toBe("fallback");
  });
});

describe("noXpReason — la phrase est dans la langue de l'interface", () => {
  const under = { tooFast: false, scorePct: 50, improved: true };

  it("en français, avec le seuil interpolé", () => {
    expect(noXpReason(under, fr)).toContain("Sous 60 %");
    expect(noXpReason({ tooFast: true, scorePct: 90, improved: true }, fr)).toContain(
      "Trop rapide",
    );
  });

  it("en arabe : aucune phrase française, le seuil suivi de « ٪ »", () => {
    expect(noXpReason(under, ar)).toContain("60٪");
    for (const result of [
      { tooFast: true, scorePct: 90, improved: true },
      { tooFast: false, leftWindow: true, scorePct: 90, improved: true },
      under,
      { tooFast: false, scorePct: 80, improved: false },
      { tooFast: false, scorePct: 80, improved: true },
    ]) {
      const sentence = noXpReason(result, ar);
      expect(sentence).toMatch(/[؀-ۿ]/);
      expect(sentence).not.toMatch(/[A-Za-zÀ-ÿ]{2}/);
      expect(sentence).not.toContain("{pct}");
    }
  });

  it("en anglais", () => {
    expect(noXpReason(under, en)).toContain("Under 60%");
    expect(noXpReason({ tooFast: false, scorePct: 80, improved: true }, en)).toBe(
      "No XP earned this time.",
    );
  });
});
