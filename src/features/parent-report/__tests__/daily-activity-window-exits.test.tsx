import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExercisesSection } from "../components/daily-activity";
import { makeReport, makeRun } from "./daily-fixtures";

/**
 * Garde d'exercice — le parent voit combien de fois l'enfant a quitté la fenêtre pendant
 * une partie (besoin du propriétaire, 2026-11-29). Un fait, sans jugement : rien quand il
 * n'y a pas eu de sortie, une phrase neutre sinon.
 */
function renderRuns(focusLosses: number[]) {
  const report = makeReport({
    exercises: focusLosses.map((n, i) =>
      makeRun({ attemptId: `attempt-${i}`, exerciseTitle: `Exercice ${i}`, focusLosses: n }),
    ),
  });
  return render(<ExercisesSection report={report} onOpenAttempt={vi.fn()} />);
}

describe("suivi quotidien — sorties de fenêtre", () => {
  it("ne dit rien d'une partie sans sortie", () => {
    renderRuns([0]);
    expect(screen.queryByTestId("run-window-exits")).toBeNull();
  });

  it("dit le nombre de sorties, au singulier puis au pluriel", () => {
    renderRuns([1, 3]);
    const lines = screen.getAllByTestId("run-window-exits").map((el) => el.textContent);
    expect(lines).toEqual([
      "1 sortie de fenêtre pendant cet exercice",
      "3 sorties de fenêtre pendant cet exercice",
    ]);
  });

  it("le dit sans couleur d'alerte", () => {
    renderRuns([4]);
    const line = screen.getByTestId("run-window-exits");
    expect(line.className).toContain("text-muted-foreground");
    expect(line.className).not.toMatch(/flame|destructive|danger/);
  });
});
