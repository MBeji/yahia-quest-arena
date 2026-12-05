import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import React from "react";

/**
 * L'écran de résultat parle la langue de l'élève, y compris pour ce que la base envoie en
 * CLÉS : classe de héros (« candidat »), nom de badge (« Première Quête ») et rareté
 * (« common »). Affichés bruts, l'élève arabophone lisait du français et de l'anglais
 * (stabilisation S4, 2026-12-02).
 */
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) =>
    React.createElement("a", { href: to }, children),
  useNavigate: () => vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  useServerFn: () => vi.fn(async () => ({ exerciseId: null })),
}));
vi.mock("../quest.training", () => ({ getTrainingForMisconception: vi.fn() }));
vi.mock("motion/react", () => ({
  motion: new Proxy(
    {},
    {
      get:
        () =>
        ({ children, ...props }: { children?: React.ReactNode }) =>
          React.createElement("div", props, children),
    },
  ),
  useReducedMotion: () => true,
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
}));
vi.mock("../components/video-embed", () => ({ VideoEmbed: () => null }));

// Chaque clé rend son propre nom, SAUF le vocabulaire boss qui porte le vrai
// gabarit — c'est lui qu'on mesure (les substitutions {hp} / {pct}).
vi.mock("@/lib/i18n", async () => {
  const { ar } = await import("@/lib/i18n/ar");
  return { useT: () => ar, useI18n: () => ({ t: ar, locale: "ar" }) };
});
vi.mock("@/lib/i18n/badges", async () => {
  const { ar } = await import("@/lib/i18n/ar");
  const { arBadges } = await import("@/lib/i18n/badges/ar");
  return { useBadgeT: () => ({ ...ar, ...arBadges }) };
});

import { QuestResultScreen } from "../components/quest-result-screen";
import type { PlayerResult } from "../components/exercise-player";

const result = (over: Partial<PlayerResult> = {}): PlayerResult =>
  ({
    correct: 4,
    total: 4,
    scorePct: 100,
    xpEarned: 150,
    coinsEarned: 20,
    durationSeconds: 100,
    speedBonus: 1,
    review: [],
    reviewHidden: true,
    unlockedBadges: [],
    potionApplied: null,
    retryShieldUsed: false,
    tooFast: false,
    improved: true,
    profile: { level: 3, xp: 900, current_streak: 2, hero_class: "Mage" },
    ...over,
  }) as unknown as PlayerResult;

function renderScreen(over: Partial<Parameters<typeof QuestResultScreen>[0]> = {}) {
  const props = {
    result: result(),
    isQuiz: false,
    isRtl: false,
    isRecall: false,
    boss: { hp: 0, rank: "critical" as const },
    rewards: true,
    recallUnlockable: false,
    qlang: "fr" as const,
    chapterId: "ch-1",
    chapterTitle: "Chapitre 1",
    subjectId: "subj-1",
    correctionVideo: null,
    exerciseId: "ex-1",
    nextExerciseId: null,
    xpReward: null,
    showConfetti: false,
    showLevelUp: false,
    onLevelUpComplete: () => {},
    // Étude 34 lot 4 : ce décor ne célèbre rien — l'écran doit rendre à l'identique.
    attemptProgress: null,
    showSeal: false,
    onSealComplete: () => {},
    subjectName: "",
    onReplay: () => {},
    renderResultFooter: () => null,
    resolvePrompt: () => "",
    getDisplayChoice: (_q: string, c: string) => c,
    ...over,
  };
  return render(<QuestResultScreen {...props} />);
}

describe("QuestResultScreen — les clés de la base sont traduites", () => {
  it("rend classe, badge et rareté en arabe, jamais les clés brutes", () => {
    renderScreen({
      boss: null,
      isRtl: true,
      qlang: "ar",
      result: result({
        profile: { level: 1, xp: 0, current_streak: 1, hero_class: "candidat" },
        unlockedBadges: [
          { code: "first_quest", name: "Première Quête", rarity: "common", iconName: "sword" },
        ],
      } as unknown as Partial<PlayerResult>),
    });
    const text = document.body.textContent ?? "";
    expect(text).toContain("مترشّح");
    expect(text).toContain("أوّل مهمّة");
    expect(text).toContain("عادي");
    expect(text).not.toContain("Première Quête");
    expect(text).not.toMatch(/\bcommon\b|\bcandidat\b/);
    expect(screen.getByText("أوّل مهمّة")).toBeInTheDocument();
  });
});
