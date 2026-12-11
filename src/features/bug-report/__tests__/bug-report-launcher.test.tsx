import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";

const { mutationOptions, toastError } = vi.hoisted(() => ({
  mutationOptions: { current: null as null | { onError?: (e: unknown) => void } },
  toastError: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useMutation: (options: { onError?: (e: unknown) => void }) => {
    mutationOptions.current = options;
    return { mutate: vi.fn(), isPending: false };
  },
}));
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }));
vi.mock("../bug-report.server", () => ({ reportBug: vi.fn() }));

import { I18nProvider } from "@/lib/i18n";
import { loadCatalogue } from "@/lib/i18n/catalogues";
import type { Locale } from "@/lib/i18n";
import { STORAGE_KEY } from "@/lib/i18n/context";
import { RATE_LIMITED_CODE } from "@/shared/lib/client-error-codes";
import { BugReportLauncher } from "../components/bug-report-launcher";

const renderLauncher = (props: Partial<Parameters<typeof BugReportLauncher>[0]> = {}) => {
  const onOpenChange = vi.fn();
  render(
    <I18nProvider>
      <BugReportLauncher open={false} onOpenChange={onOpenChange} {...props} />
    </I18nProvider>,
  );
  return { onOpenChange };
};

// 2026-11-14 — la pastille flottante recouvrait le contenu sur téléphone, empilée avec la
// bulle du Prof au-dessus de la barre d'onglets. Elle n'existe plus que dès `lg` ; en dessous,
// la porte est une ligne du menu des réglages. La fenêtre, elle, est la même.
describe("BugReportLauncher — deux portes, une fenêtre", () => {
  it("ne montre sa pastille qu'à partir de `lg`", () => {
    renderLauncher();
    const pill = screen.getByTestId("bug-report-floating");
    expect(pill).toHaveClass("hidden", "lg:inline-flex");
  });

  it("la pastille demande l'ouverture à la coquille, qui tient l'état", async () => {
    const { onOpenChange } = renderLauncher();
    await userEvent.click(screen.getByTestId("bug-report-floating"));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("sans pastille (écran immersif), la fenêtre s'ouvre quand même : le menu des réglages la commande", () => {
    renderLauncher({ floating: false, open: true });
    expect(screen.queryByTestId("bug-report-floating")).toBeNull();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("fermée, elle ne monte aucune fenêtre", () => {
    renderLauncher();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

// Stabilisation S5e — le serveur dit un refus de cadence par le code `RATE_LIMITED`, plus par
// une phrase française : l'écran le nomme dans la langue de l'élève, jamais en code brut.
describe("BugReportLauncher — refus de cadence", () => {
  it.each([
    ["fr", "Trop d'essais — patiente une minute."],
    ["en", "Too many tries — wait a minute."],
    ["ar", "محاولات كثيرة — انتظر دقيقة."],
  ] as const)("%s : le code devient la phrase du catalogue", async (locale: Locale, expected) => {
    await loadCatalogue(locale);
    // La langue persistée de l'élève : le provider la réapplique après le montage.
    localStorage.setItem(STORAGE_KEY, locale);
    toastError.mockClear();
    render(
      <I18nProvider initialLocale={locale}>
        <BugReportLauncher open={false} onOpenChange={vi.fn()} />
      </I18nProvider>,
    );
    mutationOptions.current?.onError?.(new Error(RATE_LIMITED_CODE));
    expect(toastError).toHaveBeenCalledWith(expected);
    localStorage.removeItem(STORAGE_KEY);
  });

  it("un autre refus du serveur garde sa phrase", () => {
    toastError.mockClear();
    renderLauncher();
    mutationOptions.current?.onError?.(new Error("Message trop long."));
    expect(toastError).toHaveBeenCalledWith("Message trop long.");
  });
});
