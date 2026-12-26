import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AttemptDetail } from "../insights";

const FIGURE = '<svg viewBox="0 0 10 10"><rect width="9" height="9" /></svg>';

const detail: AttemptDetail = {
  attemptId: "a1",
  exerciseId: "e1",
  exerciseTitle: "Les solides",
  mode: "practice",
  difficulty: 1,
  chapterId: "c1",
  chapterTitle: "Géométrie",
  subjectName: "Mathématiques",
  contentLanguage: "fr",
  completedAt: "2026-12-26",
  durationSeconds: 60,
  scorePct: 0,
  correct: 0,
  total: 1,
  reviewHidden: false,
  questions: [
    {
      questionId: "q1",
      order: 1,
      prompt: `Quel solide ? ${FIGURE}`,
      questionType: "mcq",
      options: [
        { id: "a", text: FIGURE },
        { id: "b", text: "Un cube" },
      ],
      answer: "a",
      isCorrect: false,
      correctOption: "b",
      explanation: `Il a six faces. ${FIGURE}`,
    },
  ],
};

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("../parent-report.server", () => ({
  getStudentAttemptDetail: async () => detail,
  getStudentAttemptDetailByCode: async () => detail,
}));

const { AttemptDetailDialog } = await import("../components/attempt-detail-dialog");

describe("AttemptDetailDialog — les figures", () => {
  it("dessine l'énoncé, la réponse de l'enfant et l'explication, jamais leur code", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AttemptDetailDialog
          source={{ kind: "student", studentId: "s1" }}
          attemptId="a1"
          onClose={() => {}}
        />
      </QueryClientProvider>,
    );

    const row = (await screen.findByText("Un cube")).closest("li");
    expect(row?.querySelectorAll("svg rect")).toHaveLength(3);
    expect(row?.textContent).toContain("Il a six faces.");
    expect(row?.textContent).not.toContain("<svg");
  });
});
