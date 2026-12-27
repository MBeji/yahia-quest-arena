import { readFileSync } from "node:fs";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import React from "react";

// Stub TanStack Link → <a href={to}> so we can assert navigation targets without a router.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    onClick,
  }: {
    children: React.ReactNode;
    to: string;
    onClick?: () => void;
  }) =>
    React.createElement(
      "a",
      {
        href: to,
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          onClick?.();
        },
      },
      children,
    ),
}));

// é38 lot 0 : les clics d'invitation émettent `account_invite_clicked`.
const trackProductEvent = vi.fn();
vi.mock("@/shared/lib/product-events", () => ({
  trackProductEvent: (...a: unknown[]) => trackProductEvent(...a),
}));

// The « Pages du manuel » section self-fetches (useQuery + a gated server fn); stub it
// so the presentational reader can be tested without a QueryClient. It has its own
// test (manuel-pages-section.test.tsx).
vi.mock("../components/manuel-pages-section", () => ({ ManuelPagesSection: () => null }));
// The « En vidéo » section (étude 23) has its own test (chapter-videos-section.test.tsx);
// stub it here so the reader test stays focused on the lesson body.
vi.mock("../components/chapter-videos-section", () => ({ ChapterVideosSection: () => null }));

import { LessonReader, type LessonReaderChapter } from "../components/lesson-reader";
import { peekReturnTo } from "@/shared/lib/return-to";

const chapter: LessonReaderChapter = {
  title: "Le présent : être et avoir",
  lesson_content: "## Section A\nLe verbe être.\n## Section B\nLe verbe avoir.",
  summary: "Résumé : être et avoir au présent.",
  subject_id: "francais-a1",
  videos: null,
  subjects: { name_fr: "Français", content_language: "fr" },
};

const siblings = [
  { id: "c0", title: "Intro", hasLesson: true },
  { id: "c1", title: "Le présent : être et avoir", hasLesson: true },
  { id: "c2", title: "Le futur", hasLesson: true },
];

describe("LessonReader", () => {
  it("renders the title, the course body, prev/next links and the account invite", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: /Le présent : être et avoir/ }),
    ).toBeInTheDocument();
    const lesson = container.querySelector(".lesson-content");
    expect(lesson?.textContent).toContain("Section A");
    // prev (c0) + next (c2) both link to the public reader
    expect(container.querySelectorAll('a[href="/chapitre/$chapterId"]').length).toBe(2);
    // soft, non-blocking account invite → signup
    expect(container.querySelector('a[href="/signup"]')).not.toBeNull();
    expect(screen.getByText(/Apprends en jouant/)).toBeInTheDocument();
    // FR content reads LTR even though it may be viewed under an Arabic UI
    expect(container.querySelector('.lesson-content[dir="ltr"]')).not.toBeNull();
  });

  it("links the subject name back to its matière hub (remontée hiérarchique)", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    const backLink = container.querySelector('a[href="/matiere/$subjectId"]');
    expect(backLink).not.toBeNull();
    expect(backLink?.textContent).toContain("Français");
  });

  it("names the program domain between the subject and the chapter rank", () => {
    // Le même découpage que les en-têtes du hub matière : l'élève arrivé ici par
    // un lien direct sait dans quelle section de son programme il atterrit.
    render(
      <LessonReader
        chapterId="c1"
        chapter={{ ...chapter, domain: "Grammaire" }}
        allChapters={siblings}
      />,
    );
    expect(screen.getByTestId("reader-domain").textContent).toContain("Grammaire");
  });

  it("omits the domain entirely when the chapter is not attached to one", () => {
    // L'état de tout le corpus tant que la campagne de contenu n'a pas tourné :
    // le fil se lit « Matière · 2/3 », exactement comme avant la colonne.
    render(<LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />);
    expect(screen.queryByTestId("reader-domain")).not.toBeInTheDocument();
  });

  it("reads the domain RTL under an Arabic subject", () => {
    render(
      <LessonReader
        chapterId="c1"
        chapter={{ ...chapter, domain: "قواعد اللغة" }}
        allChapters={siblings}
      />,
    );
    expect(screen.getByTestId("reader-domain").getAttribute("dir")).toBe("rtl");
  });

  it("toggles between Cours and Résumé", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    expect(container.querySelector(".lesson-content")?.textContent).toContain("Section A");
    fireEvent.click(screen.getByRole("button", { name: "Résumé" }));
    expect(container.querySelector(".lesson-content")?.textContent).toContain(
      "Résumé : être et avoir",
    );
    expect(container.querySelector(".lesson-content")?.textContent).not.toContain("Section A");
  });

  it("omits prev on the first chapter and next on the last", () => {
    const first = render(<LessonReader chapterId="c0" chapter={chapter} allChapters={siblings} />);
    expect(first.container.querySelectorAll('a[href="/chapitre/$chapterId"]').length).toBe(1);
    first.unmount();
    const last = render(<LessonReader chapterId="c2" chapter={chapter} allChapters={siblings} />);
    expect(last.container.querySelectorAll('a[href="/chapitre/$chapterId"]').length).toBe(1);
  });

  it("shows the coming-soon state and no Cours/Résumé toggle when there is no content", () => {
    render(
      <LessonReader
        chapterId="c1"
        chapter={{ ...chapter, lesson_content: null, summary: null }}
        allChapters={siblings}
      />,
    );
    expect(screen.getByText(/arrive bientôt/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Résumé" })).toBeNull();
  });

  it("renders Arabic content right-to-left", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: "## مقدمة\nالنص العربي.",
          summary: null,
          subjects: { name_fr: "العربية", content_language: "ar" },
        }}
        allChapters={siblings}
      />,
    );
    expect(container.querySelector('.lesson-content[dir="rtl"]')).not.toBeNull();
  });

  // WCAG 3.1.2 : le cours porte la langue de son CONTENU, pas celle de l'interface
  // (ici française) — un lecteur d'écran doit annoncer un cours d'arabe en arabe.
  it("déclare la langue du contenu sur le corps du cours et son titre", () => {
    const arabic = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: "## مقدمة\nالنص العربي.",
          summary: null,
          subjects: { name_fr: "العربية", content_language: "ar" },
        }}
        allChapters={siblings}
      />,
    );
    expect(arabic.container.querySelector(".lesson-content")?.getAttribute("lang")).toBe("ar");
    expect(arabic.container.querySelector("h1")?.getAttribute("lang")).toBe("ar");
    arabic.unmount();

    const french = render(<LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />);
    expect(french.container.querySelector(".lesson-content")?.getAttribute("lang")).toBe("fr");
  });

  it("shows a practise CTA to the chapter exercise — anon → free practice", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        practiceExerciseId="ex9"
        isAuthenticated={false}
      />,
    );
    // Deux accès, même destination : en haut de page (relevé « première visite » C-4 — le
    // seul lien était à huit écrans de téléphone) et en bas du cours.
    expect(screen.getAllByText(/entraîner sur ce chapitre/i)).toHaveLength(2);
    const [top, bottom] = [...container.querySelectorAll('a[href="/exercice/$exerciseId"]')];
    // Le haut vient AVANT le contenu du cours, le bas après.
    const content = container.querySelector(".lesson-content") as Element;
    expect(top.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bottom.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(container.querySelector('a[href="/exercice/$exerciseId"]')).not.toBeNull();
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).toBeNull();
  });

  it("routes the practise CTA to the scored quest when authenticated", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        practiceExerciseId="ex9"
        isAuthenticated={true}
      />,
    );
    expect(container.querySelector('a[href="/quest/$exerciseId"]')).not.toBeNull();
    expect(container.querySelector('a[href="/exercice/$exerciseId"]')).toBeNull();
  });

  it("omits the practise CTA when the chapter has nothing to practise", () => {
    render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        practiceExerciseId={null}
      />,
    );
    expect(screen.queryByText(/entraîner sur ce chapitre/i)).not.toBeInTheDocument();
  });

  it("hides the account invite for signed-in readers (they HAVE an account)", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        practiceExerciseId="ex9"
        isAuthenticated={true}
      />,
    );
    expect(screen.queryByText(/Apprends en jouant/)).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/signup"]')).toBeNull();
  });

  it("hides the account invite while auth is still loading — no stale sign-up CTA (C2 fix)", () => {
    // authLoading=true means we have not yet resolved the session (user=null, loading=true).
    // Without the authLoading guard the reader would show the sign-up CTA to a
    // logged-in visitor during the async getSession() window.
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        isAuthenticated={false}
        authLoading={true}
      />,
    );
    expect(container.querySelector('a[href="/signup"]')).toBeNull();
    expect(screen.queryByText(/Apprends en jouant/)).not.toBeInTheDocument();
  });

  it("routes the single CTA to the comprehension quiz while the gate is closed", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={chapter}
        allChapters={siblings}
        practiceExerciseId="ex9"
        quizCta={{ exerciseId: "quiz1" }}
        isAuthenticated={false}
      />,
    );
    // One destination only, the quiz — never a locked exercise — offered at the top of
    // the page and again under the lesson.
    expect(screen.getAllByText(/Commencer par le quiz de compréhension/)).toHaveLength(2);
    expect(screen.queryByText(/entraîner sur ce chapitre/i)).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/exercice/$exerciseId"]')).not.toBeNull();
  });

  // ---- Sommaire & blocs pédagogiques (étude 18, lot 1) ----

  it("renders a table of contents from the lesson sections", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    const toc = container.querySelector('[data-testid="lesson-toc"]');
    expect(toc).not.toBeNull();
    expect(toc?.textContent).toContain("Section A");
    expect(toc?.textContent).toContain("Section B");
    // Les ancres ciblent les id que le renderer a toujours émis — et que rien n'utilisait.
    expect(toc?.querySelector('a[href="#section-0"]')).not.toBeNull();
    expect(toc?.querySelector('a[href="#section-1"]')).not.toBeNull();
  });

  it("gives the table of contents an explicit single column, so a long title cannot widen the page", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    // jsdom ne met rien en page : on épingle la classe qui fixe la piste (`minmax(0, 1fr)`).
    // Sans elle la piste est `auto` et un titre `truncate` la gonflait au-delà d'un écran de
    // téléphone — 43 et 75 px de débordement mesurés dans Chromium sur deux cours de français.
    const list = container.querySelector('[data-testid="lesson-toc"] ol');
    expect(list?.classList.contains("grid-cols-1")).toBe(true);
    expect(list?.classList.contains("sm:grid-cols-2")).toBe(true);
  });

  it("hides the table of contents on the summary tab and below two sections", () => {
    const { container, unmount } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Résumé" }));
    expect(container.querySelector('[data-testid="lesson-toc"]')).toBeNull();
    unmount();

    // Un sommaire d'une seule entrée est du bruit.
    const single = render(
      <LessonReader
        chapterId="c1"
        chapter={{ ...chapter, lesson_content: "## Seule section\nDu texte." }}
        allChapters={siblings}
      />,
    );
    expect(single.container.querySelector('[data-testid="lesson-toc"]')).toBeNull();
  });

  it("promotes the callouts already written in the content into typed blocks", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: "## Thalès\n\n> ⚠️ MN/BC ne vaut pas AM/MB.\n\n> 🗡️ Écris les rapports.",
        }}
        allChapters={siblings}
      />,
    );
    expect(container.querySelector(".lesson-blk--piege")).not.toBeNull();
    expect(container.querySelector(".lesson-blk--astuce")).not.toBeNull();
    // Le libellé suit la langue du CONTENU (fr ici), pas la locale de l'interface.
    expect(container.querySelector(".lesson-blk--piege")?.textContent).toContain("Piège");
  });

  it("renders the summary tab as a deck of revision cards, the course as blocks (US-6)", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: "## Thalès\n\n> ⚠️ Un piège.",
          summary: "- **La formule**: AM/AB = AN/AC\n- ⚠️ **Le piège**: MN/BC ≠ AM/MB",
        }}
        allChapters={siblings}
      />,
    );

    // Onglet Cours : des blocs, pas des cartes.
    expect(container.querySelector(".lesson-blk--piege")).not.toBeNull();
    expect(container.querySelector(".lesson-cards")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Résumé" }));

    // Onglet Résumé : un paquet de cartes — dont une carte-piège typée.
    expect(container.querySelector(".lesson-cards")).not.toBeNull();
    expect(container.querySelectorAll(".lesson-card").length).toBe(2);
    expect(container.querySelector(".lesson-card--piege")).not.toBeNull();
    expect(container.querySelector(".lesson-card__title")?.textContent).toBe("La formule");
  });

  it("opens a figure in a zoom dialog on click and on keyboard (US-3)", () => {
    const svg = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: `## Thalès\n\n::: figure Le triangle ABC\n${svg}\n:::`,
          summary: null,
        }}
        allChapters={siblings}
      />,
    );

    const figure = container.querySelector(".lesson-figure");
    expect(figure).not.toBeNull();
    expect(screen.queryByTestId("lesson-figure-zoom")).toBeNull();

    fireEvent.click(figure as Element);
    const dialog = screen.getByTestId("lesson-figure-zoom");
    expect(dialog).toBeInTheDocument();
    expect(dialog.querySelector("svg")).not.toBeNull();
    // La légende sert de titre accessible au dialogue.
    expect(dialog.textContent).toContain("Le triangle ABC");

    fireEvent.keyDown(document, { key: "Escape" });
  });

  it("draws an Arabic figure in its own left-to-right frame, inline and zoomed", () => {
    // Le SVG hérite de `direction` : dans la page arabe, une étiquette ancrée à gauche partait
    // vers la gauche et sortait du dessin (25 figures coupées, 2026-12-27). L'ordre de LECTURE
    // de « 4 أصغر من 8 » ne vient plus de la page mais de l'étiquette (`unicode-bidi: plaintext`,
    // `styles.css`) : la figure garde donc le même sens dans la page et agrandie.
    const svg =
      '<svg viewBox="0 0 10 10"><g text-anchor="middle"><text x="5" y="5">4 أصغر من 8</text></g></svg>';
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: `## المقارنة\n\n::: figure المقارنة\n${svg}\n:::`,
          summary: null,
          subjects: { name_fr: "الرياضيات", content_language: "ar" },
        }}
        allChapters={siblings}
      />,
    );

    const inline = container.querySelector(".lesson-figure__plate");
    expect(inline).not.toBeNull();
    expect(inline?.getAttribute("dir")).toBe("ltr");
    expect(inline?.parentElement?.closest("[dir]")?.getAttribute("dir")).toBe("rtl");

    fireEvent.click(container.querySelector(".lesson-figure") as Element);
    const zoom = screen
      .getByTestId("lesson-figure-zoom")
      .querySelector(".lesson-figure__plate--zoom");
    expect(zoom?.getAttribute("dir")).toBe("ltr");
    const css = readFileSync("src/styles.css", "utf8");
    expect(css).toMatch(
      /:is\(\.content-figure, \.lesson-figure__plate\) svg text \{\s*unicode-bidi: plaintext;/,
    );

    fireEvent.keyDown(document, { key: "Escape" });
  });

  it("labels the blocks in the content language for an Arabic lesson (R-8)", () => {
    const { container } = render(
      <LessonReader
        chapterId="c1"
        chapter={{
          ...chapter,
          lesson_content: "## مقدمة\n\n> ⚠️ انتبه إلى النسب.",
          summary: null,
          subjects: { name_fr: "الرياضيات", content_language: "ar" },
        }}
        allChapters={siblings}
      />,
    );
    expect(container.querySelector(".lesson-blk--piege")?.textContent).toContain("تحذير");
    expect(container.querySelector(".lesson-blk--piege")?.textContent).not.toContain("Piège");
  });
});

describe("LessonReader — invitation mesurée (é38 lot 0)", () => {
  it("l'invitation douce sous le cours émet account_invite_clicked depuis le lecteur", () => {
    trackProductEvent.mockClear();
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    fireEvent.click(container.querySelector('a[href="/signup"]') as HTMLElement);
    expect(trackProductEvent).toHaveBeenCalledWith("account_invite_clicked", {
      surface: "reader",
    });
  });
});

describe("LessonReader — le retour au point de départ (é38 lot 1)", () => {
  it("l'invitation retient la page du cours : on y revient une fois le compte créé", () => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/chapitre/c1");
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    fireEvent.click(container.querySelector('a[href="/signup"]') as HTMLElement);

    expect(peekReturnTo()).toBe("/chapitre/c1");
    window.history.replaceState({}, "", "/");
    window.localStorage.clear();
  });
});

describe("LessonReader — « M'envoyer ce cours » (é40 lot 4, US-7)", () => {
  it("un lecteur sans compte le trouve en bas du cours, AU-DESSUS de l'invitation au compte", () => {
    const { container } = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} />,
    );
    const send = screen.getByRole("button", { name: "M'envoyer ce cours" });
    const invite = container.querySelector('a[href="/signup"]') as Element;
    expect(send.compareDocumentPosition(invite) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Un cours n'est pas une réussite : un seul geste.
    expect(screen.queryByTestId("keep-share-success")).not.toBeInTheDocument();
  });

  it("un élève connecté, ou une session encore inconnue, ne le voit pas", () => {
    const signedIn = render(
      <LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} isAuthenticated />,
    );
    expect(screen.queryByTestId("keep-row")).not.toBeInTheDocument();
    signedIn.unmount();
    render(<LessonReader chapterId="c1" chapter={chapter} allChapters={siblings} authLoading />);
    expect(screen.queryByTestId("keep-row")).not.toBeInTheDocument();
  });
});
