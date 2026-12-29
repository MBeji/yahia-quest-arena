import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Le lien reçu de l'enfant, rangé en un clic dans l'espace du parent connecté. */
const getLinkedStudents = vi.fn();
const linkStudentByCode = vi.fn();
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("../parent-report.server", () => ({
  getLinkedStudents: (input: unknown) => getLinkedStudents(input),
  linkStudentByCode: (input: unknown) => linkStudentByCode(input),
}));
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (m: string) => toastSuccess(m), error: (m: string) => toastError(m) },
}));

import { I18nProvider } from "@/lib/i18n";
import { STORAGE_KEY as LOCALE_KEY } from "@/lib/i18n/context";
import { KeepStudentCard } from "../components/keep-student-card";
import { formatStudentAllianceCode } from "../family-link";

const STUDENT = "aabbccdd-1122-4344-8566-778899001122";
const CODE = formatStudentAllianceCode(STUDENT);

function mount() {
  const onKept = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <KeepStudentCard studentCode={CODE} onKept={onKept} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return onKept;
}

describe("KeepStudentCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(LOCALE_KEY, "fr");
    getLinkedStudents.mockResolvedValue({ role: "parent", students: [] });
    linkStudentByCode.mockResolvedValue({
      linked: true,
      student: { id: STUDENT, displayName: "Lina" },
    });
  });

  it("⭐ un clic relie l'enfant du bilan affiché, le dit, et emmène dans l'espace", async () => {
    const onKept = mount();
    fireEvent.click(await screen.findByTestId("keep-student-cta"));
    await waitFor(() => expect(onKept).toHaveBeenCalledTimes(1));
    expect(linkStudentByCode).toHaveBeenCalledWith({
      data: { studentCode: CODE, relationLabel: "parent" },
    });
    expect(toastSuccess).toHaveBeenCalledWith("Compte lié à celui de Lina.");
  });

  it("⭐ un enfant déjà relié ne se propose pas : la relation nommée ne s'écrase pas", async () => {
    getLinkedStudents.mockResolvedValue({ role: "parent", students: [{ id: STUDENT }] });
    mount();
    await waitFor(() => expect(getLinkedStudents).toHaveBeenCalled());
    expect(screen.queryByTestId("keep-student")).toBeNull();
  });

  it("liste des enfants illisible : rien n'est proposé", async () => {
    getLinkedStudents.mockRejectedValue(new Error("réseau"));
    mount();
    await waitFor(() => expect(getLinkedStudents).toHaveBeenCalled());
    expect(screen.queryByTestId("keep-student")).toBeNull();
  });

  it("un refus se dit en clair, et le bilan reste à l'écran", async () => {
    linkStudentByCode.mockRejectedValue(new Error("PARENT_LINK_ERROR:not_found"));
    const onKept = mount();
    fireEvent.click(await screen.findByTestId("keep-student-cta"));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.stringContaining("Aucun élève ne correspond à ce code"),
      ),
    );
    expect(onKept).not.toHaveBeenCalled();
  });
});
