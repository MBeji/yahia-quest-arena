import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { shown } from "@/__tests__/shown";
import { fr } from "@/lib/i18n/fr";
import { buildQuestLabels } from "@/shared/lib/quest-labels";
import { computeOutcome } from "../duel-outcome";
import { DuelRecap } from "../components/duel-recap";
import { OpponentProgress } from "../components/opponent-progress";
import { DuelArena } from "../components/duel-arena";
import type { DuelState } from "../duel.server";

const L = fr.duel;
const FIGURE = '<svg viewBox="0 0 10 10"><rect width="9" height="9" /></svg>';

const mkState = (over: Partial<DuelState>): DuelState => ({
  duelId: "d1",
  status: "finished",
  total: 3,
  myAnswered: 3,
  myScore: 2,
  opponentAnswered: 3,
  opponentFinished: true,
  opponentScore: 1,
  review: null,
  ...over,
});

describe("computeOutcome (recap verdict)", () => {
  it("declares a win when my score beats the opponent's", () => {
    expect(computeOutcome(mkState({ myScore: 3, opponentScore: 1 }))).toBe("resultWin");
  });
  it("declares a loss when the opponent scored higher", () => {
    expect(computeOutcome(mkState({ myScore: 1, opponentScore: 2 }))).toBe("resultLoss");
  });
  it("declares a draw on equal finished scores", () => {
    expect(computeOutcome(mkState({ myScore: 2, opponentScore: 2 }))).toBe("resultDraw");
  });
  it("is a forfait win when expired and I finished but the opponent didn't", () => {
    expect(computeOutcome(mkState({ status: "expired", myAnswered: 3, opponentScore: null }))).toBe(
      "resultWin",
    );
  });
  it("is pending when expired and nobody has a result", () => {
    expect(
      computeOutcome(
        mkState({ status: "expired", myAnswered: 1, myScore: 1, opponentScore: null }),
      ),
    ).toBe("resultPending");
  });
  it("is pending while the duel is still active", () => {
    expect(computeOutcome(mkState({ status: "active", opponentScore: null }))).toBe(
      "resultPending",
    );
  });
});

describe("OpponentProgress (R-3: count only)", () => {
  it("shows the answered count while the opponent plays", () => {
    render(<OpponentProgress answered={2} total={5} finished={false} labels={L} />);
    expect(screen.getByText(/Adversaire : 2\/5/)).toBeInTheDocument();
  });
  it("shows the done label once the opponent finished", () => {
    render(<OpponentProgress answered={5} total={5} finished labels={L} />);
    expect(screen.getByText(shown(L.opponentDone))).toBeInTheDocument();
  });
});

describe("DuelRecap", () => {
  it("renders the verdict, both scores, and the review", () => {
    const state = mkState({
      myScore: 3,
      opponentScore: 1,
      review: [
        { questionId: "q1", prompt: "2+2 ?", correctChoice: "4", explanation: "deux et deux" },
      ],
    });
    const { container } = render(<DuelRecap state={state} questions={[]} labels={L} />);
    expect(screen.getByText(shown(L.resultWin))).toBeInTheDocument();
    expect(screen.getByText(/Ton score : 3\/3/)).toBeInTheDocument();
    expect(screen.getByText(shown(L.reviewTitle))).toBeInTheDocument();
    expect(container.textContent).toContain(L.correctAnswer.replace("{answer}", "4"));
  });
});

describe("DuelRecap — la correction", () => {
  const review = [{ questionId: "q1", prompt: "2+2 ?", correctChoice: "b", explanation: null }];
  const asked = (text: string) => [
    {
      id: "q1",
      prompt: "2+2 ?",
      questionType: "mcq",
      options: [
        { id: "a", text: "cinq" },
        { id: "b", text },
      ],
    },
  ];

  it("donne le TEXTE de la bonne option : sa lettre a changé avec le mélange", () => {
    const { container } = render(
      <DuelRecap state={mkState({ review })} questions={asked("quatre")} labels={L} />,
    );
    expect(container.textContent).toContain(L.correctAnswer.replace("{answer}", "quatre"));
  });

  it("dessine les figures de l'énoncé, de la réponse et de l'explication", () => {
    const withFigures = [{ ...review[0], prompt: `Aire ? ${FIGURE}`, explanation: `Vu ${FIGURE}` }];
    const { container } = render(
      <DuelRecap state={mkState({ review: withFigures })} questions={asked(FIGURE)} labels={L} />,
    );
    expect(container.querySelectorAll("svg")).toHaveLength(3);
    expect(container.textContent).not.toContain("<svg");
  });
});

describe("DuelArena (US-2 play screen)", () => {
  const question = {
    id: "q1",
    prompt: "2 + 2 = ?",
    questionType: "mcq",
    options: [
      { id: "a", text: "4" },
      { id: "b", text: "5" },
    ],
  };

  it("keeps the submit disabled until an option is chosen, then fires onSubmit", () => {
    const onSubmit = vi.fn();
    render(
      <DuelArena
        question={question}
        questionIndex={0}
        total={3}
        rtl={false}
        questLabels={buildQuestLabels("fr")}
        labels={L}
        submitting={false}
        tooFast={false}
        onSubmit={onSubmit}
        opponent={null}
      />,
    );
    const submitBtn = screen.getByRole("button", { name: L.validate });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(screen.getByText("4"));
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledWith("a");
  });

  it("dessine la figure de l'énoncé au lieu d'en afficher le code", () => {
    const { container } = render(
      <DuelArena
        question={{ ...question, prompt: `Quelle aire ? ${FIGURE}` }}
        questionIndex={0}
        total={3}
        rtl={false}
        questLabels={buildQuestLabels("fr")}
        labels={L}
        submitting={false}
        tooFast={false}
        onSubmit={vi.fn()}
        opponent={null}
      />,
    );
    expect(screen.getByRole("heading", { name: "Quelle aire ?" })).toBeInTheDocument();
    expect(container.querySelectorAll("svg")).toHaveLength(1);
    expect(container.textContent).not.toContain("<svg");
  });

  it("shows the too-fast warning when flagged", () => {
    render(
      <DuelArena
        question={question}
        questionIndex={1}
        total={3}
        rtl={false}
        questLabels={buildQuestLabels("fr")}
        labels={L}
        submitting={false}
        tooFast
        onSubmit={vi.fn()}
        opponent={null}
      />,
    );
    expect(screen.getByText(shown(L.tooFast))).toBeInTheDocument();
    expect(screen.getByText(/Question 2\/3/)).toBeInTheDocument();
  });
});
