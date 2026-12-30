import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRef } from "react";
import { LessonProgress } from "../components/lesson-progress";
import { readReadingPosition, saveReadingPosition } from "../reading-position";

const sections = [
  { id: "section-0", title: "Définition" },
  { id: "section-1", title: "La tension u_C" },
  { id: "section-2", title: "Exercice" },
];
const HEIGHT = 3000;
let scrolled = 0;

/** jsdom ne met rien en page : une page de 3 000 px, un titre tous les 1 000, déroulée à la main. */
function rectAt(top: number, height: number) {
  return { top: top - scrolled, bottom: top - scrolled + height, height } as DOMRect;
}
function mount(aboveTabBar = false) {
  const contentRef = createRef<HTMLDivElement>();
  const view = render(
    <>
      <div ref={contentRef}>
        {sections.map((s) => (
          <h2 key={s.id} id={s.id}>
            {s.title}
          </h2>
        ))}
      </div>
      <LessonProgress
        chapterId="chap"
        sections={sections}
        contentRef={contentRef}
        isRtl={false}
        lang="fr"
        aboveTabBar={aboveTabBar}
      />
    </>,
  );
  contentRef.current!.getBoundingClientRect = () => rectAt(400, HEIGHT);
  sections.forEach((s, i) => {
    const heading = document.getElementById(s.id)!;
    heading.getBoundingClientRect = () => rectAt(400 + i * 1000, 40);
    heading.scrollIntoView = vi.fn();
  });
  return view;
}
async function scrollTo(y: number) {
  scrolled = y;
  await act(async () => {
    window.dispatchEvent(new Event("scroll"));
    await new Promise((done) => window.requestAnimationFrame(done));
  });
}

beforeEach(() => {
  scrolled = 0;
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("LessonProgress — la barre de lecture", () => {
  it("n'apparaît qu'une fois entré dans le cours, et nomme la section en cours", async () => {
    mount();
    await scrollTo(0);
    expect(screen.queryByTestId("lesson-progress")).toBeNull();
    await scrollTo(1500);
    const bar = screen.getByTestId("lesson-progress");
    expect(bar).toHaveTextContent("2/3");
    expect(bar).toHaveAccessibleName(/2\/3, La tension u_C/);
    expect(bar.querySelector(".mx-sub")).not.toBeNull();
  });

  it("ouvre le sommaire et mène à la section choisie, le clavier avec", async () => {
    mount();
    await scrollTo(1500);
    fireEvent.click(screen.getByTestId("lesson-progress"));
    expect(screen.getByRole("button", { name: /La tension/, current: "location" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Exercice/ }));
    const heading = document.getElementById("section-2")!;
    await waitFor(() => expect(heading.scrollIntoView).toHaveBeenCalled());
    expect(document.activeElement).toBe(heading);
  });
});

describe("LessonProgress — reprendre", () => {
  it("retient la section lue, puis propose d'y retourner sans y sauter tout seul", async () => {
    const first = mount();
    await scrollTo(1500);
    first.unmount();
    scrolled = 0;
    mount();
    const resume = await screen.findByTestId("lesson-resume");
    expect(resume).toHaveTextContent("La tension u_C");
    const heading = document.getElementById("section-1")!;
    expect(heading.scrollIntoView).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /La tension/ }));
    expect(heading.scrollIntoView).toHaveBeenCalled();
  });

  it("relire le début n'efface pas l'endroit retenu ; finir le cours, si", async () => {
    saveReadingPosition("chap", sections[1]);
    mount();
    await scrollTo(500);
    expect(readReadingPosition("chap", sections)).toEqual(sections[1]);
    await scrollTo(3300);
    expect(readReadingPosition("chap", sections)).toBeNull();
  });

  it("se referme, et se tait quand l'adresse vise déjà une section", async () => {
    saveReadingPosition("chap", sections[1]);
    const first = mount();
    fireEvent.click(await screen.findByRole("button", { name: "Fermer" }));
    expect(screen.queryByTestId("lesson-resume")).toBeNull();
    first.unmount();
    window.history.replaceState(null, "", "/#section-2");
    mount();
    await scrollTo(0);
    expect(screen.queryByTestId("lesson-resume")).toBeNull();
  });
});
