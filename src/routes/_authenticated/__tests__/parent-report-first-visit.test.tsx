import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * La première visite d'un parent dans son espace (2026-12-29) : sans enfant relié, la marche à suivre
 * remplace la carte du guide, et un code que cet appareil retient déjà attend dans la case.
 */
const hold = vi.hoisted(() => ({
  students: { role: "parent", students: [] as object[] },
  remembered: null as string | null,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => opts,
}));
vi.mock("@/components/ui/back-link", () => ({ BackLink: () => null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/features/parent-report", () => ({
  LinkChildCard: () => <div data-testid="link-child" />,
  readRememberedCode: () => hold.remembered,
  getLinkedStudents: () => Promise.resolve(hold.students),
  getStudentReport: () => Promise.resolve(null),
  getStudentExamSummary: () => Promise.resolve(null),
  getStudentParcoursComparison: () => Promise.resolve(null),
  getTutorParentCounters: () => Promise.resolve(null),
  getStudentDailyGoal: () => Promise.resolve(null),
  getStudentWeeklyGoal: () => Promise.resolve(null),
  setStudentDailyGoal: vi.fn(),
  setStudentWeeklyGoal: vi.fn(),
  linkStudentByCode: vi.fn(),
  parentCodeErrorLabel: vi.fn(),
  buildFamilyReportShareText: vi.fn(),
  shareFamilyReport: vi.fn(),
  PlacementPanel: () => null,
  DailyDashboard: () => null,
  ReportContent: () => null,
  StudyReportSection: () => null,
}));
vi.mock("@/features/notifications", () => ({ ParentDigestCard: () => null }));
vi.mock("@/features/tutor/components/tutor-digest", () => ({ TutorParentDigest: () => null }));
vi.mock("@/components/guide/guide-intro-card", () => ({
  GuideIntroCard: () => <div data-testid="guide-intro" />,
}));
vi.mock("@/components/guide/help-tip", () => ({ HelpTip: () => null }));

import { Route } from "../parent-report";

const Page = (Route as unknown as { component: React.ComponentType }).component;
const mount = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Page />
    </QueryClientProvider>,
  );
const codeInput = () => screen.findByPlaceholderText("Code alliance");

describe("/parent-report — sans enfant relié", () => {
  beforeEach(() => {
    hold.students = { role: "parent", students: [] };
    hold.remembered = null;
  });

  it("⭐ la marche à suivre remplace la carte du guide ; la case du code reste", async () => {
    mount();
    expect(await screen.findByTestId("link-child")).toBeInTheDocument();
    expect(screen.queryByTestId("guide-intro")).toBeNull();
    expect(await codeInput()).toHaveValue("");
  });

  it("⭐ le code d'un bilan déjà lu sur cet appareil attend dans la case", async () => {
    hold.remembered = "1111-1111-1111-4111-8111-1111-1111-1111";
    mount();
    const input = await codeInput();
    await waitFor(() => expect(input).toHaveValue(hold.remembered));
  });

  it("un enfant relié ⇒ l'écran d'avant, et aucun code repris de l'appareil", async () => {
    hold.remembered = "1111-1111-1111-4111-8111-1111-1111-1111";
    hold.students = {
      role: "parent",
      students: [
        { id: "s1", display_name: "Lina", level: 1, current_streak: 0, relation: "parent" },
      ],
    };
    mount();
    expect(await codeInput()).toHaveValue("");
    expect(screen.getByTestId("guide-intro")).toBeInTheDocument();
    expect(screen.queryByTestId("link-child")).toBeNull();
  });
});
