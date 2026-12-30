import React from "react";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExamListItem } from "@/features/exam";
import { MockExamsHallCard } from "@/features/exam/components/mock-exams-hall-card";

let captured: React.ComponentType | undefined;
const list = vi.fn<(input: { data: { parcoursId?: string } }) => Promise<ExamListItem[]>>();
const role = { currentParcoursId: null as string | null, isLoaded: true, isError: false };

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: React.ComponentType }) => {
    captured = opts.component;
    return {};
  },
  createLink: () => (props: { to: string; children: React.ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
  Link: ({ children, to, params }: { children: React.ReactNode; to: string; params?: object }) => (
    <a href={Object.values(params ?? {}).reduce<string>((p, v) => p.replace(/\$\w+/, v), to)}>
      {children}
    </a>
  ),
}));
vi.mock("@tanstack/react-start", async (original) => ({
  ...(await original<typeof import("@tanstack/react-start")>()),
  useServerFn: () => list,
}));
vi.mock("@/features/auth", () => ({ useMyRole: () => role }));

const BAC = "concours-bac-sciences-exp";
const exam = (id: string, over: Partial<ExamListItem> = {}): ExamListItem => ({
  id,
  parcoursId: BAC,
  subjectId: "maths",
  subjectName: "Mathématiques",
  titleFr: `Sujet ${id}`,
  titleEn: null,
  titleAr: null,
  durationMinutes: 180,
  paperCount: 4,
  maxPoints: 20,
  mySessions: [],
  ...over,
});
const ranked = (finishedAt: string | null): ExamListItem["mySessions"] => [
  {
    id: "s",
    kind: "ranked",
    startedAt: "2026-12-01",
    deadline: "2026-12-01",
    finishedAt,
    scorePoints: 12,
    maxPoints: 20,
  },
];

function show(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
async function showCatalogue() {
  await import("@/routes/_authenticated/examens");
  if (!captured) throw new Error("page not captured");
  return show(React.createElement(captured));
}

beforeEach(() => {
  list.mockReset();
  Object.assign(role, { currentParcoursId: BAC, isLoaded: true, isError: false });
});

describe("catalogue des examens blancs", () => {
  const neuvieme = exam("9e", {
    parcoursId: "concours-9eme",
    subjectId: "fr",
    subjectName: "Français",
  });

  it("montre la section de l'élève, et replie les autres classes", async () => {
    list.mockResolvedValue([neuvieme, exam("bac")]);
    const { container } = await showCatalogue();
    expect(await screen.findByRole("heading", { name: "Mathématiques" })).toBeInTheDocument();
    const others = container.querySelector("details")!;
    expect(others.open).toBe(false);
    expect(within(others).getByText("Sujet 9e")).toBeInTheDocument();
    expect(within(others).queryByText("Sujet bac")).toBeNull();
  });

  it("ouvre le volet quand une copie y est en cours", async () => {
    list.mockResolvedValue([exam("bac"), { ...neuvieme, mySessions: ranked(null) }]);
    const { container } = await showCatalogue();
    await screen.findByText("Sujet bac");
    expect(container.querySelector("details")!.open).toBe(true);
  });

  it("donne un lien par matière, et nomme une épreuve à deux matières", async () => {
    list.mockResolvedValue([exam("m"), exam("pc", { subjectId: null, subjectName: null })]);
    await showCatalogue();
    const nav = await screen.findByRole("navigation", { name: "Aller à une matière" });
    for (const link of within(nav).getAllByRole("link")) {
      const id = link.getAttribute("href")!.slice(1);
      expect(document.getElementById(id)).toBeInTheDocument();
    }
    expect(screen.queryByText(/Concours blanc —/)).toBeNull();
  });

  it("dit qu'il n'y a rien pour la classe, sans cacher le reste", async () => {
    role.currentParcoursId = "concours-bac-lettres";
    list.mockResolvedValue([exam("bac")]);
    await showCatalogue();
    expect(await screen.findByText("Pas encore d'examen blanc pour ta classe.")).toBeVisible();
    expect(screen.getByText("Examens des autres classes (1)")).toBeVisible();
  });

  it("montre tout si la classe n'a pas pu être lue", async () => {
    Object.assign(role, { currentParcoursId: null, isLoaded: false, isError: true });
    list.mockResolvedValue([neuvieme, exam("bac")]);
    const { container } = await showCatalogue();
    expect(await screen.findByText("Sujet 9e")).toBeVisible();
    expect(container.querySelector("details")).toBeNull();
  });
});

describe("carte des examens blancs sur l'accueil", () => {
  const link = (name: string) => screen.findByRole("link", { name });

  it("ne demande que les examens de la section et propose le premier à passer", async () => {
    list.mockResolvedValue([exam("a", { mySessions: ranked("2026-12-02") }), exam("b")]);
    show(<MockExamsHallCard parcoursId={BAC} />);
    expect(await link("Passer l'examen")).toHaveAttribute("href", "/examen/b");
    expect(list).toHaveBeenCalledWith({ data: { parcoursId: BAC } });
    expect(screen.getByText(/1 sur 2/)).toBeVisible();
    expect(screen.getByText(/180 min/)).toBeVisible();
    expect(await link("Voir tous les examens")).toHaveAttribute("href", "/examens");
  });

  it("ramène à la copie ouverte", async () => {
    list.mockResolvedValue([exam("a"), exam("b", { mySessions: ranked(null) })]);
    show(<MockExamsHallCard parcoursId={BAC} />);
    expect(await link("Reprendre ma copie")).toHaveAttribute("href", "/examen/b");
  });

  it("le dit quand tout est passé", async () => {
    list.mockResolvedValue([exam("a", { mySessions: ranked("2026-12-02") })]);
    show(<MockExamsHallCard parcoursId={BAC} />);
    expect(await screen.findByText(/Tu les as tous passés/)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Passer l'examen" })).toBeNull();
  });

  it("ne rend rien pour une section sans examen", async () => {
    list.mockResolvedValue([]);
    const { container } = show(<MockExamsHallCard parcoursId={BAC} />);
    await vi.waitFor(() => expect(list).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
