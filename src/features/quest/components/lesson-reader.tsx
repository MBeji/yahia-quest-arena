import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Brain,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  FileText,
  Printer,
  ScrollText,
} from "lucide-react";
import { renderLesson, renderSummary } from "@/shared/lib/markdown";
import { asContentLang } from "@/shared/lib/lesson-blocks";
import { sanitizeSvg } from "@/shared/lib/figure";
import { isRtlText } from "@/shared/lib/utils";
import { readingProgressPct } from "@/shared/lib/learning-pulse";
import { useLearningPulse } from "@/hooks/use-learning-pulse";
import { MathText } from "@/components/ui/svg-figure";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import { trackProductEvent } from "@/shared/lib/product-events";
import { rememberCurrentPage } from "@/shared/lib/return-to";
import { useGuideT } from "@/lib/i18n/guide";
import { ChapterSteps } from "@/components/guide/chapter-steps";
import { HelpTip } from "@/components/guide/help-tip";
import { KeepRow } from "@/components/public/keep-row";
import { LOCKED_CHAPTER_STEPS } from "@/shared/lib/guide";
import { exerciseRouteFor } from "../exercise-route";
import { LessonProgress } from "./lesson-progress";
import { ManuelPagesSection } from "./manuel-pages-section";
import { ChapterVideosSection } from "./chapter-videos-section";
import type { CompiledVideo } from "./video-embed";

export type LessonReaderChapter = {
  title: string;
  lesson_content: string | null;
  summary: string | null;
  subject_id: string;
  /**
   * Domaine du programme auquel ce chapitre appartient — la « section » de la
   * matière (Algèbre, Géométrie, قواعد اللغة…), dans la langue de la matière.
   * Optionnel : nul tant que le contenu ne rattache pas ce chapitre, et le fil
   * se lit alors comme avant, sans le maillon du milieu.
   */
  domain?: string | null;
  /** Curated explainer videos (étude 23) — compiled display objects, 0–3. */
  videos: CompiledVideo[] | null;
  /** Joined subject row; loosely typed (Supabase relation) — narrowed below. */
  subjects: unknown;
};

export type LessonReaderSibling = {
  id: string;
  title: string;
  hasLesson: boolean;
};

/**
 * Public course reader — « Référence » register (chantier C8, L1.4). Purely
 * presentational: the route fetches the lesson (anon-capable `getChapterLesson`,
 * L0.4a) and passes it in. Editorial light + teal reading skin, Cours/Résumé
 * toggle, print, soft account invite — reading never requires an account. A
 * single « practise this chapter » CTA links to the chapter's first non-quiz
 * exercise (auth-aware: signed-in → scored quest, anon → free practice) so a
 * reader can go straight from the lesson to its exercises instead of bouncing
 * back to the subject hub (GAP-044). Content direction is pinned explicitly so
 * LTR content reads correctly even under an Arabic UI. Copy is i18n (fr/en/ar).
 */
export function LessonReader({
  chapterId,
  chapter,
  allChapters,
  practiceExerciseId = null,
  quizCta = null,
  isAuthenticated = false,
  authLoading = false,
}: {
  chapterId: string;
  chapter: LessonReaderChapter;
  allChapters: LessonReaderSibling[];
  practiceExerciseId?: string | null;
  /** When the chapter's quiz gate is still closed for THIS visitor, the CTA
   *  targets the comprehension quiz instead of a locked exercise (audit §D-4). */
  quizCta?: { exerciseId: string } | null;
  isAuthenticated?: boolean;
  /** True while the Supabase session is still resolving — suppresses the
   *  sign-up invite so authenticated users never see a stale "create account" CTA. */
  authLoading?: boolean;
}) {
  const t = useT();
  const guideT = useGuideT();
  const [showSummary, setShowSummary] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [zoomedFigure, setZoomedFigure] = useState<{ svg: string; label: string } | null>(null);
  // Le plus loin descendu dans le cours, pas la position courante : remonter en
  // haut ne « dé-lit » rien. C'est le « % du cours consulté » du suivi parental,
  // et avec la durée, ce qui distingue un cours étudié d'une page ouverte.
  const [readPct, setReadPct] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);

  /**
   * Imprimer, réponses DÉPLIÉES (étude 35, R-19).
   *
   * Un `<details>` fermé ne s'imprime pas : sur papier, le cours perdrait la réponse de chaque
   * contrôle et ne serait plus complet. On ouvre donc tous les blocs repliés le temps de
   * l'impression, puis on rend exactement l'état de départ — celui qui a déplié une réponse
   * la retrouve dépliée. `window.print()` étant synchrone et bloquant, la restauration passe
   * après la boîte d'impression, sans minuterie ni état React.
   *
   * ⚠️ Un `Ctrl+P` du navigateur ne passe pas par ici : il imprime l'état courant. C'est
   * l'écart assumé — le bouton est le chemin documenté (`t.public.reader.print`).
   */
  const printWithAnswers = () => {
    const root = contentRef.current;
    const folded = root
      ? Array.from(root.querySelectorAll<HTMLDetailsElement>("details:not([open])"))
      : [];
    for (const d of folded) d.open = true;
    try {
      window.print();
    } finally {
      for (const d of folded) d.open = false;
    }
  };

  const content = chapter.lesson_content;
  const summary = chapter.summary;
  const subjectData = chapter.subjects as { name_fr: string; content_language?: string } | null;
  const isRtl = subjectData?.content_language === "ar" || (content ? isRtlText(content) : false);
  // Les libellés des blocs pédagogiques suivent la langue du CONTENU, pas celle de
  // l'interface (étude 18, R-8) : un chip « PIÈGE » français dans une prose arabe RTL
  // serait une faute de composition.
  const lang = asContentLang(subjectData?.content_language, isRtl ? "ar" : "fr");

  const currentIdx = allChapters.findIndex((c) => c.id === chapterId);
  const prevChapter = currentIdx > 0 ? allChapters[currentIdx - 1] : null;
  const nextChapter =
    currentIdx >= 0 && currentIdx < allChapters.length - 1 ? allChapters[currentIdx + 1] : null;

  const showingSummary = showSummary && !!summary;
  const body = showingSummary ? summary : content;
  // Le cours et le résumé n'ont pas la même grammaire : le cours est une suite de blocs
  // pédagogiques, le résumé un jeu de cartes de révision (étude 18, D-6). Mémoïsé : chaque
  // rendu enchaîne une segmentation, ~15 passes de regex et un sanitize DOMPurify.
  const rendered = useMemo(() => {
    if (!body) return null;
    return showingSummary ? renderSummary(body, { lang }) : renderLesson(body, { lang });
  }, [body, lang, showingSummary]);
  // Référence stable : le scroll-spy en dépend, un tableau neuf à chaque rendu le relancerait.
  const sections = useMemo(() => rendered?.sections ?? [], [rendered]);
  // A table of contents earns its place from two sections up; below that it is noise.
  const showToc = !showingSummary && sections.length >= 2;

  // Scroll-spy: the `#section-N` anchors have always been emitted by the renderer and
  // never used. Degrades to a plain (unhighlighted) TOC where IntersectionObserver is
  // unavailable — jsdom, older engines — rather than crashing the public reader.
  useEffect(() => {
    if (!showToc || typeof IntersectionObserver === "undefined") return;
    const headings = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const onScreen = entries.filter((e) => e.isIntersecting);
        if (onScreen.length > 0) setActiveSection(onScreen[0].target.id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    headings.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [rendered, showToc, sections]);

  // Profondeur de lecture. L'écouteur est passif et ne provoque un rendu que par
  // paliers de 5 points (une vingtaine de fois sur un cours entier, pas à chaque
  // pixel) : `setReadPct` renvoyant `prev` inchangé, React court-circuite.
  useEffect(() => {
    if (typeof window === "undefined" || !rendered) return;

    const compute = () => {
      const el = contentRef.current;
      if (!el) return;
      const pct = readingProgressPct({
        contentTop: el.getBoundingClientRect().top + window.scrollY,
        contentHeight: el.offsetHeight,
        viewportHeight: window.innerHeight,
        scrollY: window.scrollY,
      });
      setReadPct((prev) => (pct >= prev + 5 || (pct >= 100 && prev < 100) ? pct : prev));
    };

    compute();
    window.addEventListener("scroll", compute, { passive: true });
    window.addEventListener("resize", compute, { passive: true });
    return () => {
      window.removeEventListener("scroll", compute);
      window.removeEventListener("resize", compute);
    };
  }, [rendered]);

  // Le temps de lecture d'un cours n'était mesuré NULLE PART : ouvrir un
  // chapitre ne laissait aucune trace. Sans ce pouls, le tableau de bord parental
  // ne pourrait pas distinguer « a lu le cours » de « a ouvert la page ».
  // Réservé aux élèves connectés : un lecteur anonyme n'a pas de suivi.
  useLearningPulse({
    surface: "lesson",
    chapterId,
    subjectId: chapter.subject_id,
    progressPct: readPct,
    enabled: isAuthenticated,
  });

  // Agrandissement des figures (US-3). L'écouteur est DÉLÉGUÉ sur le conteneur : les
  // figures sont du HTML injecté, il n'existe aucun nœud React où accrocher un handler.
  // Le renderer leur pose `role="button"` + `tabindex="0"`, d'où le clavier.
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;

    const openFrom = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      const figure = target.closest(".lesson-figure");
      const plate = figure?.querySelector(".lesson-figure__plate");
      if (!figure || !plate) return false;
      // Défense en profondeur : ce SVG a déjà été assaini au rendu, mais il repasse par
      // le profil vetté avant d'être réinjecté dans le dialogue (docs/xss-rendering-policy.md).
      setZoomedFigure({
        svg: sanitizeSvg(plate.innerHTML),
        label: figure.getAttribute("aria-label") ?? "",
      });
      return true;
    };

    const onClick = (event: MouseEvent) => {
      openFrom(event.target);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      if (openFrom(event.target)) event.preventDefault();
    };

    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKeyDown);
    return () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKeyDown);
    };
  }, [rendered]);

  // `lesson-doc` est le crochet d'IMPRESSION du document — l'article entier,
  // en-tête compris —, et il ne dépend d'AUCUNE coquille. C'est très exactement
  // ce qui a manqué quand le lecteur a quitté `.app-shell` pour `.public-shell` :
  // la remise à l'encre du cours était accrochée à la coquille, le lecteur a
  // changé de coquille, et le thème sombre s'est mis à imprimer blanc sur blanc.
  return (
    <article className="lesson-doc mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6" dir={isRtl ? "rtl" : "ltr"}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <Link
            to="/matiere/$subjectId"
            params={{ subjectId: chapter.subject_id }}
            className="truncate transition hover:underline"
          >
            {subjectData?.name_fr ?? t.public.reader.defaultSubject}
          </Link>
          {/* Le domaine se lit ENTRE la matière et le rang du chapitre : « Maths ·
              Géométrie · 4/12 ». C'est le découpage que le hub affiche en en-têtes —
              l'élève arrivé ici par un lien direct sait dans quelle section de son
              programme il vient d'atterrir, sans remonter d'un écran. */}
          {chapter.domain && (
            <span
              className="truncate text-muted-foreground"
              lang={lang}
              dir={isRtlText(chapter.domain) ? "rtl" : "ltr"}
              data-testid="reader-domain"
            >
              · {chapter.domain}
            </span>
          )}
          {allChapters.length > 0 && (
            <span className="text-muted-foreground">
              · {currentIdx + 1}/{allChapters.length}
            </span>
          )}
        </div>
        <h1
          className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl"
          lang={lang}
          dir={isRtlText(chapter.title) ? "rtl" : "ltr"}
        >
          {chapter.title}
        </h1>
      </header>

      <div className="mb-8 flex flex-wrap items-center gap-2 border-y border-border py-3 print:hidden">
        {summary && (
          <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5">
            <button
              type="button"
              data-testid="lesson-tab-course"
              onClick={() => setShowSummary(false)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition [@media(pointer:coarse)]:min-h-11 ${
                !showingSummary ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t.public.reader.courseTab}
            </button>
            <button
              type="button"
              data-testid="lesson-tab-summary"
              onClick={() => setShowSummary(true)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition [@media(pointer:coarse)]:min-h-11 ${
                showingSummary ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t.public.reader.summaryTab}
            </button>
          </div>
        )}
        <button
          type="button"
          data-testid="lesson-print"
          onClick={printWithAnswers}
          className="ms-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:border-primary/40 hover:text-primary [@media(pointer:coarse)]:min-h-11"
        >
          <Printer className="h-4 w-4" /> {t.public.reader.print}
        </button>
      </div>

      {/* L'entraînement dès le haut de la page. Le seul lien vers la pratique était en bas du
          cours, à près de huit écrans de téléphone (relevé « première visite » du 2026-11-12,
          C-4) : qui arrive par un moteur de recherche ne savait pas qu'on s'entraîne ici. Même
          destination et même libellé que le bouton du bas — la porte du quiz ne change pas. */}
      {(quizCta || practiceExerciseId) && (
        <Link
          to={exerciseRouteFor(isAuthenticated)}
          params={{ exerciseId: quizCta ? quizCta.exerciseId : (practiceExerciseId as string) }}
          data-testid="lesson-practice-top"
          className="-mt-4 mb-8 flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/[0.04] px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/10 print:hidden [@media(pointer:coarse)]:min-h-11"
        >
          {quizCta ? <Brain className="h-4 w-4" /> : <Dumbbell className="h-4 w-4" />}
          {quizCta ? t.public.reader.quizFirstCta : t.public.reader.practiceCta}
        </Link>
      )}

      {/* Sommaire — construit en React à partir des sections retournées par le renderer,
          jamais dans la chaîne HTML injectée : aucun href n'entre donc dans le HTML
          assaini (étude 18, D-3). */}
      {showToc && (
        <nav
          aria-label={t.public.reader.toc}
          data-testid="lesson-toc"
          dir={isRtl ? "rtl" : "ltr"}
          className="mb-8 rounded-xl border border-border bg-secondary px-4 py-3 print:hidden"
        >
          <p className="mb-2 flex flex-wrap items-center gap-x-2 text-2xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            <span>{t.public.reader.toc}</span>
            {/* « 3 figures » — un chapitre illustré l'annonce : c'est ce que l'élève cherche
                en géométrie, et ce que 12 % des cours seulement peuvent afficher aujourd'hui. */}
            {rendered && rendered.figureCount > 0 && (
              <span className="text-primary">
                ·{" "}
                {rendered.figureCount === 1
                  ? t.public.reader.figureCountOne
                  : t.public.reader.figureCount.replace("{n}", String(rendered.figureCount))}
              </span>
            )}
          </p>
          {/* `grid-cols-1` = `minmax(0, 1fr)` : sans colonne explicite la piste est `auto`, et le
              titre le plus long (`truncate`) l'élargissait au-delà de l'écran — la page défilait
              de côté sur téléphone (43 et 75 px de trop sur deux chapitres de français). */}
          <ol className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {sections.map((section, i) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className={`flex items-baseline gap-2 py-1 text-sm transition hover:text-primary ${
                    activeSection === section.id
                      ? "font-semibold text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  <span className="shrink-0 tabular-nums">{i + 1}.</span>
                  <span className="truncate">
                    <MathText text={section.title} />
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {showToc && (
        <LessonProgress
          key={chapterId}
          chapterId={chapterId}
          sections={sections}
          contentRef={contentRef}
          isRtl={isRtl}
          lang={lang}
          aboveTabBar={isAuthenticated}
        />
      )}

      {rendered ? (
        <div
          ref={contentRef}
          className="lesson-content"
          // La langue du CONTENU, pas celle de l'interface (WCAG 3.1.2) : un cours
          // d'arabe lu dans une interface française doit être annoncé en arabe par
          // un lecteur d'écran. `<html lang>` reste la langue de l'interface.
          lang={lang}
          dir={isRtl ? "rtl" : "ltr"}
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <ScrollText className="mx-auto h-12 w-12 text-muted-foreground/40" />
          <p className="mt-3 text-muted-foreground">{t.public.reader.courseSoon}</p>
        </div>
      )}

      {/* Agrandissement d'une figure — une configuration de géométrie doit pouvoir se lire
          sur un téléphone, étiquettes comprises (US-3). Le SVG y est re-assaini. */}
      <Dialog
        open={zoomedFigure !== null}
        onOpenChange={(open) => {
          if (!open) setZoomedFigure(null);
        }}
      >
        <DialogContent className="max-w-3xl" data-testid="lesson-figure-zoom">
          <DialogTitle className="text-sm font-medium text-muted-foreground">
            {zoomedFigure?.label || t.public.reader.zoomFigure}
          </DialogTitle>
          {zoomedFigure && (
            /* Même direction que la lecture en ligne, jamais `ltr` en dur. `dir` ne miroite
               pas la géométrie d'un SVG — il ne décide que du bidi et de l'ancrage du texte.
               Forcer `ltr` ici ne protégeait donc aucune figure, mais retournait les
               étiquettes arabes qui mêlent chiffres et lettres : « 4 أصغر من 8 » (4 est plus
               petit que 8) faisait passer le 4 derrière le 8, et « 2 مئات = 200 » détachait
               le 2 de « centaines ». La même figure se lisait juste en ligne et fausse au
               zoom — 96 étiquettes du corpus étaient dans ce cas. */
            <div
              className="lesson-figure__plate lesson-figure__plate--zoom"
              dir="ltr"
              dangerouslySetInnerHTML={{ __html: zoomedFigure.svg }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ChapterVideosSection videos={chapter.videos ?? []} subjectId={chapter.subject_id} />

      <ManuelPagesSection chapterId={chapterId} isAuthenticated={isAuthenticated} />

      {(quizCta || practiceExerciseId) && (
        <div className="mt-10 print:hidden">
          {/* Guide intégré : la porte est fermée, l'élève voit où il en est —
              cours (ici) → quiz → missions — avant d'appuyer sur le bouton. */}
          {quizCta && <ChapterSteps states={LOCKED_CHAPTER_STEPS} className="mb-3" />}
          <div className="flex items-center gap-2">
            {quizCta ? (
              // Gate still closed for this visitor: practising would hit the locked
              // screen, so the single CTA sends them to the comprehension quiz first.
              <Link
                to={exerciseRouteFor(isAuthenticated)}
                params={{ exerciseId: quizCta.exerciseId }}
                data-testid="lesson-practice-cta"
                className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <Brain className="h-4 w-4" /> {t.public.reader.quizFirstCta}
              </Link>
            ) : (
              <Link
                to={exerciseRouteFor(isAuthenticated)}
                params={{ exerciseId: practiceExerciseId as string }}
                data-testid="lesson-practice-cta"
                className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <Dumbbell className="h-4 w-4" /> {t.public.reader.practiceCta}
              </Link>
            )}
            <HelpTip
              label={quizCta ? t.public.reader.quizFirstCta : t.public.reader.practiceCta}
              text={quizCta ? guideT.guide.tips.lessonQuizCta : guideT.guide.tips.lessonPracticeCta}
            />
          </div>
        </div>
      )}

      <nav className="mt-10 flex items-center justify-between gap-3 border-t border-border pt-5 print:hidden">
        {prevChapter ? (
          <Link
            to="/chapitre/$chapterId"
            params={{ chapterId: prevChapter.id }}
            className="inline-flex max-w-[46%] items-center gap-2 text-sm text-muted-foreground transition hover:text-primary"
          >
            <ChevronLeft className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
            <span className="truncate">{prevChapter.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {nextChapter ? (
          <Link
            to="/chapitre/$chapterId"
            params={{ chapterId: nextChapter.id }}
            className="inline-flex max-w-[46%] items-center gap-2 text-sm font-semibold text-primary transition hover:opacity-80"
          >
            <span className="truncate">{nextChapter.title}</span>
            <ChevronRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
          </Link>
        ) : (
          <span />
        )}
      </nav>

      {/* Soft account invite — anonymous readers only: a signed-in student must
          never be told to create the account they already have (audit §B-4).
          Also suppressed while the session is still resolving (authLoading) to
          avoid a stale CTA flash for authenticated visitors on cold loads. */}
      {/* é40 lot 4 (US-7) — « M'envoyer ce cours », au-dessus de l'invitation au compte. */}
      {!authLoading && !isAuthenticated && (
        <KeepRow
          className="mt-12"
          chapterId={chapterId}
          chapterTitle={chapter.title}
          subjectName={subjectData?.name_fr ?? null}
          surface="reader"
        />
      )}

      {!authLoading && !isAuthenticated && (
        <aside className="mt-6 rounded-2xl border border-primary/20 bg-secondary px-6 py-7 text-center print:hidden">
          <FileText className="mx-auto h-6 w-6 text-primary" />
          <h2 className="mt-2 font-display text-lg font-bold text-foreground">
            {t.public.reader.inviteTitle}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {t.public.reader.inviteDesc}
          </p>
          <Link
            to="/signup"
            onClick={() => {
              rememberCurrentPage();
              trackProductEvent("account_invite_clicked", { surface: "reader" });
            }}
            className="mt-4 inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 [@media(pointer:coarse)]:min-h-11"
          >
            {t.public.reader.inviteCta}
          </Link>
        </aside>
      )}
    </article>
  );
}
