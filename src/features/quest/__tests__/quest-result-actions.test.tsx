import { render, screen, fireEvent } from "@testing-library/react";
import { beforeAll, describe, it, expect, vi } from "vitest";
import React from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    className,
    dir,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
    dir?: string;
  }) => React.createElement("a", { href: to, className, dir }, children),
}));

import { QuestResultActions } from "../components/quest-result-actions";
import { I18nProvider } from "@/lib/i18n";
import { loadCatalogue } from "@/lib/i18n/catalogues";

describe("QuestResultActions", () => {
  it("calls onReplay when the replay button is clicked", () => {
    const onReplay = vi.fn();
    render(<QuestResultActions subjectId={null} nextExerciseId={null} onReplay={onReplay} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onReplay).toHaveBeenCalledTimes(1);
  });

  it("renders the next-quest link only when nextExerciseId is set", () => {
    const { container, rerender } = render(
      <QuestResultActions subjectId="s1" nextExerciseId={null} onReplay={() => {}} />,
    );
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).toBeNull();
    rerender(<QuestResultActions subjectId="s1" nextExerciseId="ex2" onReplay={() => {}} />);
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).not.toBeNull();
  });

  it("renders the back-to-subject link only when subjectId is set", () => {
    const { container } = render(
      <QuestResultActions subjectId={null} nextExerciseId={null} onReplay={() => {}} />,
    );
    expect(container.querySelector('a[href="/matiere/$subjectId"]')).toBeNull();
    // Back-to-hall link is always present.
    expect(container.querySelector('a[href="/dashboard"]')).not.toBeNull();
  });

  // Audit #1228 (`touch-targets-primary-actions`) : 40 px de haut (py-2.5 + text-sm),
  // et les liens restaient `inline`, où une hauteur minimale ne s'applique pas.
  it("donne à chaque action la garde tactile de 44 px, en boîte flex", () => {
    render(<QuestResultActions subjectId="s1" nextExerciseId="ex2" onReplay={() => {}} />);
    const actions = [...screen.getAllByRole("link"), screen.getByRole("button")];
    expect(actions).toHaveLength(4);
    for (const action of actions) {
      expect(action.className).toContain("min-h-11");
      expect(action.className).toContain("inline-flex");
    }
  });

  // S4c (2026-12-11) : sous une matière arabe l'écran est en `dir="rtl"` ; en interface
  // anglaise, « ←Next quest » pointait vers l'arrière. La flèche suit la langue de l'interface.
  beforeAll(async () => {
    await Promise.all([loadCatalogue("en"), loadCatalogue("ar")]);
  });

  it.each([
    ["en", "ltr", "→"],
    ["fr", "ltr", "→"],
    ["ar", "rtl", "←"],
  ] as const)("en %s, « quête suivante » pointe vers l'avant (%s, %s)", (locale, dir, arrow) => {
    // La langue persistée, comme pour un élève réel : le fournisseur s'y réconcilie au montage.
    localStorage.setItem("xp-scholars-locale", locale);
    const { container } = render(
      <div dir="rtl">
        <I18nProvider initialLocale={locale}>
          <QuestResultActions subjectId="s1" nextExerciseId="ex2" onReplay={() => {}} />
        </I18nProvider>
      </div>,
    );
    const next = container.querySelector('a[href="/quest/$exerciseId"]');
    expect(next?.getAttribute("dir")).toBe(dir);
    expect(screen.getByTestId("next-quest-arrow").textContent).toBe(arrow);
    expect(screen.getByTestId("next-quest-arrow").className).not.toContain("rtl:");
  });
});
