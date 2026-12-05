// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

/**
 * La Forge refusée renvoie au Hall depuis un EFFET, jamais pendant le rendu.
 *
 * Naviguer pendant le rendu mettait à jour le routeur au milieu du rendu de la page — React le
 * signalait à chaque visite (« Cannot update a component while rendering a different
 * component », stabilisation S4, 2026-12-02). Le test monte la vraie route sur un vrai
 * `QueryClient` et échoue sur toute erreur console émise pendant le rendu.
 */
let captured: React.ComponentType | undefined;
const navigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: React.ComponentType }) => {
    captured = opts.component;
    return { useSearch: () => ({}) };
  },
  useNavigate: () => navigate,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/i18n", () => ({ useT: () => ({ ai: { forgeTitle: "Forge", forgeWorking: "…" } }) }));
vi.mock("@/lib/i18n/head", () => ({ pageTitle: () => "" }));
vi.mock("@/features/ai/ai-access.server", () => ({
  getAiStudentSurfaces: vi.fn(async () => ({ enabled: false, features: [] })),
}));
vi.mock("@/features/ai/components/forge-panel", () => ({ ForgePanel: () => null }));

afterEach(() => {
  navigate.mockReset();
  vi.restoreAllMocks();
});

describe("Forge refusée", () => {
  it("renvoie au Hall sans naviguer pendant le rendu", async () => {
    const consoleError = vi.spyOn(console, "error");
    await import("@/routes/_authenticated/forge");
    if (!captured) throw new Error("ForgePage non capturée");
    const Page = captured;
    // Comme le vrai routeur : naviguer met à jour un composant PARENT. Appelé pendant le rendu de la
    // page, React le signale par `console.error` — c'est ce que le test interdit.
    function RouterStand() {
      const [, setLocation] = React.useState("/forge");
      navigate.mockImplementation(({ to }: { to: string }) => setLocation(to));
      return React.createElement(Page);
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      React.createElement(QueryClientProvider, { client }, React.createElement(RouterStand)),
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/dashboard", replace: true }));
    expect(container.textContent).toBe("");
    expect(consoleError).not.toHaveBeenCalled();
  });
});
