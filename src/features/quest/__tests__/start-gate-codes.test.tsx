import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { START_GATE_CODES, startGateCode, startGateOutcome } from "../start-gate-codes";
import { QuestStartGate } from "../components/quest-start-gate";
import { buildQuestLabels } from "@/shared/lib/quest-labels";

// Stabilisation S5e — la porte du démarrage passe par un CODE. Le client ne lit plus une
// phrase française (« Parcours premium », « quiz de compréhension ») pour choisir l'écran.
describe("startGateCode", () => {
  it.each(START_GATE_CODES)("reconnaît %s, et lui seul", (code) => {
    expect(startGateCode(new Error(code))).toBe(code);
  });

  it("une vraie panne n'est pas une porte", () => {
    expect(startGateCode(new Error("Impossible de démarrer la session."))).toBeNull();
    expect(startGateCode(new Error("Parcours premium : débloque ce parcours"))).toBeNull();
    expect(startGateCode("QUIZ_LOCKED")).toBeNull();
  });
});

describe("startGateOutcome", () => {
  it("chaque code commande son écran", () => {
    expect(startGateOutcome("PARCOURS_LOCKED")).toEqual({
      ok: false,
      kind: "premium",
      comingSoon: false,
    });
    expect(startGateOutcome("PARCOURS_COMING_SOON")).toEqual({
      ok: false,
      kind: "premium",
      comingSoon: true,
    });
    expect(startGateOutcome("QUIZ_LOCKED")).toEqual({ ok: false, kind: "quiz" });
    expect(startGateOutcome("RECALL_LOCKED")).toEqual({
      ok: false,
      kind: "recall",
      reason: "locked",
    });
    expect(startGateOutcome("RECALL_NOT_ELIGIBLE")).toEqual({
      ok: false,
      kind: "recall",
      reason: "not-eligible",
    });
  });
});

describe("porte de parcours — le texte dans les trois langues, jamais « premium »", () => {
  it.each([
    ["fr", "Ce parcours n'est pas encore ouvert pour toi.", "Ce parcours sera bientôt disponible."],
    ["en", "This track isn't open to you yet.", "This track is coming soon."],
    ["ar", "هذا المسار غير مفتوح لك بعد.", "هذا المسار سيُتاح قريبًا."],
  ] as const)("%s", (lang, locked, soon) => {
    const labels = buildQuestLabels(lang);
    expect(labels.parcoursLockedBody).toBe(locked);
    expect(labels.parcoursComingSoonBody).toBe(soon);
    expect(`${locked} ${soon}`).not.toMatch(/premium|abonnement|payant|subscription|paid/i);
  });

  it("la porte transmet « bientôt » au mur de la route, pas une phrase du serveur", () => {
    const renderPremiumLock = vi.fn(() => <p>mur</p>);
    render(
      <QuestStartGate
        gate={startGateOutcome("PARCOURS_COMING_SOON")}
        strategy={{ quizExerciseTo: "/quest/$exerciseId", renderPremiumLock }}
        labels={buildQuestLabels("ar")}
        exerciseId="ex"
        exerciseTitle={null}
        chapterId={null}
        subjectId="s1"
        chapterQuizId={null}
        rtl
        contentLang="ar"
      />,
    );
    expect(renderPremiumLock).toHaveBeenCalledWith({
      comingSoon: true,
      subjectId: "s1",
      contentLang: "ar",
    });
    expect(screen.getByText("mur")).toBeInTheDocument();
  });
});
