import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type React from "react";

/**
 * Étude 38 lot 1 (R-14) — `/suivi` renvoie le parent CONNECTÉ sur son espace, sauf quand le lien
 * porte un code.
 *
 * Le hook a ses propres tests (qui part, qui reste). Ici on prouve le câblage de la route : la
 * demande précise d'un lien partagé `/suivi?code=…` la garde, et le visiteur garde sa page.
 */
const hold = vi.hoisted(() => ({
  search: {} as { code?: string },
  report: undefined as object | undefined,
  role: null as string | null,
}));
const navigate = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => ({
    ...opts,
    useSearch: () => hold.search,
    useNavigate: () => navigate,
  }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({
    mutate: vi.fn(),
    reset: vi.fn(),
    data: hold.report,
    variables: hold.report ? "ABCD1234" : undefined,
    error: null,
    isPending: false,
    isError: false,
    isSuccess: false,
  }),
}));
vi.mock("@/features/auth", () => ({
  useMyRole: () => ({ role: hold.role }),
  useRedirectConnectedParent: (options: { enabled: boolean }) => redirect(options),
}));
vi.mock("@/features/parent-report", () => ({
  buildFamilyReportShareText: vi.fn(),
  DailyDashboard: () => null,
  forgetRememberedCode: vi.fn(),
  getStudentReportByCode: vi.fn(),
  KeepStudentCard: ({ studentCode, onKept }: { studentCode: string; onKept: () => void }) => (
    <button type="button" data-testid="keep-student" data-code={studentCode} onClick={onKept} />
  ),
  parentCodeErrorLabel: vi.fn(),
  PlacementPanel: ({ source }: { source: { kind: string; studentCode?: string } }) => (
    <div data-testid="placement-panel" data-kind={source.kind} data-code={source.studentCode} />
  ),
  readRememberedCode: () => null,
  rememberCode: vi.fn(),
  ReportContent: () => null,
}));
vi.mock("@/components/guide/guide-intro-card", () => ({ GuideIntroCard: () => null }));
// é40 lot 3 — la carte a ses propres tests ; ici on prouve ce que la ROUTE lui dit.
vi.mock("@/components/public/install-nudge", () => ({
  InstallNudge: ({ audience, eligible }: { audience: string; eligible: boolean }) => (
    <div data-testid="install-nudge" data-audience={audience} data-eligible={String(eligible)} />
  ),
}));

import { Route } from "../_public/suivi";

const Page = (Route as unknown as { component: React.ComponentType }).component;

describe("/suivi — le parent connecté a son espace (é38 lot 1, R-14)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hold.search = {};
    hold.report = undefined;
  });

  it("sans code dans le lien, la redirection du parent connecté est armée", () => {
    render(<Page />);

    expect(redirect).toHaveBeenCalledWith({ enabled: true });
  });

  it("avec un code dans le lien, elle est désarmée : le lien vise CE bilan, la page le sert", () => {
    hold.search = { code: "ABCD1234" };
    render(<Page />);

    expect(redirect).toHaveBeenCalledWith({ enabled: false });
    expect(redirect).not.toHaveBeenCalledWith({ enabled: true });
  });

  it("le visiteur garde sa page : le formulaire de code est là", () => {
    render(<Page />);

    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });
});

describe("/suivi — l'invitation à installer (é40 lot 3, US-10)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hold.search = {};
    hold.report = undefined;
  });

  it("⭐ sans bilan affiché ⇒ aucune invitation (jamais à l'arrivée)", () => {
    render(<Page />);

    expect(screen.queryByTestId("install-nudge")).toBeNull();
  });

  it("⭐ bilan affiché ⇒ l'invitation, au texte parent", () => {
    hold.report = {};
    render(<Page />);

    const nudge = screen.getByTestId("install-nudge");
    expect(nudge).toHaveAttribute("data-audience", "parent");
    expect(nudge).toHaveAttribute("data-eligible", "true");
  });

  it("bilan affiché ⇒ les tests de niveau, lus par le code qui a produit ce bilan", () => {
    hold.report = {};
    render(<Page />);

    const panel = screen.getByTestId("placement-panel");
    expect(panel).toHaveAttribute("data-kind", "code");
    expect(panel).toHaveAttribute("data-code", "ABCD1234");
  });
});

describe("/suivi — le parent connecté garde le bilan reçu (2026-12-29)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hold.search = { code: "ABCD1234" };
    hold.report = {};
    hold.role = null;
  });

  it("⭐ parent connecté, bilan affiché ⇒ le bouton, pour CE code, et il mène à son espace", () => {
    hold.role = "parent";
    render(<Page />);

    const keep = screen.getByTestId("keep-student");
    expect(keep).toHaveAttribute("data-code", "ABCD1234");
    fireEvent.click(keep);
    expect(navigate).toHaveBeenCalledWith({ to: "/parent-report" });
  });

  it.each([null, "student", "admin"])("rôle %s ⇒ rien de plus que le bilan", (role) => {
    hold.role = role;
    render(<Page />);

    expect(screen.queryByTestId("keep-student")).toBeNull();
  });

  it("parent connecté sans bilan affiché ⇒ rien à garder", () => {
    hold.role = "parent";
    hold.report = undefined;
    render(<Page />);

    expect(screen.queryByTestId("keep-student")).toBeNull();
  });
});
