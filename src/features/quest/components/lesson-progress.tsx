import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, ScrollText, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { MathText } from "@/components/ui/svg-figure";
import { useT } from "@/lib/i18n";
import { cn } from "@/shared/lib/utils";
import {
  forgetReadingPosition,
  readReadingPosition,
  saveReadingPosition,
  type ReadingSection,
} from "../reading-position";

/**
 * Se repérer dans un cours long, et y reprendre.
 *
 *  - **La barre** paraît sous l'en-tête dès qu'on est entré dans le cours : section en cours,
 *    avancement, et le sommaire entier d'un toucher. Elle est POSÉE PAR-DESSUS (`fixed`) : rien
 *    ne se décale quand elle arrive.
 *  - **La reprise** propose, en haut d'un cours déjà entamé, d'aller à la section où l'on s'était
 *    arrêté. Un bouton, jamais un saut automatique : qui revient peut vouloir relire le début.
 *
 * Tout l'état du défilement vit ici : `LessonReader` ne se redessine pas pendant la lecture.
 */
export function LessonProgress({
  chapterId,
  sections,
  contentRef,
  isRtl,
  lang,
  aboveTabBar,
}: {
  chapterId: string;
  sections: readonly ReadingSection[];
  contentRef: RefObject<HTMLDivElement | null>;
  isRtl: boolean;
  lang: string;
  /** L'élève connecté a sa barre d'onglets en bas d'écran : la reprise se pose au-dessus. */
  aboveTabBar: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState<{ index: number; pct: number } | null>(null);
  const [resume, setResume] = useState<ReadingSection | null>(null);
  /** La section choisie dans le sommaire : on n'y va qu'une fois le panneau refermé. */
  const target = useRef<string | null>(null);

  // Lu APRÈS l'hydratation : le serveur ne connaît pas la mémoire de l'appareil. Une adresse qui
  // vise déjà une section (`#section-4`) dit elle-même où aller.
  useEffect(() => {
    setResume(window.location.hash ? null : readReadingPosition(chapterId, sections));
  }, [chapterId, sections]);

  useEffect(() => {
    let frame = 0;
    const compute = () => {
      frame = 0;
      const content = contentRef.current;
      if (!content) return;
      const box = content.getBoundingClientRect();
      if (box.height === 0) return; // pas encore mis en page : ni lu, ni fini
      // La ligne de lecture : le tiers haut de l'écran, où l'œil se pose.
      const line = window.innerHeight / 3;
      if (box.top > 0 || box.bottom < line) {
        setReading(null);
        if (box.bottom < line) forgetReadingPosition(chapterId);
        return;
      }
      let index = 0;
      sections.forEach((section, i) => {
        const heading = document.getElementById(section.id);
        if (heading && heading.getBoundingClientRect().top <= line) index = i;
      });
      const span = Math.max(1, box.height - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((-box.top / span) * 100)));
      setReading((prev) => (prev?.index === index && prev.pct === pct ? prev : { index, pct }));
    };
    const onScroll = () => {
      frame ||= window.requestAnimationFrame(compute);
    };
    compute();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [chapterId, sections, contentRef]);

  // La première section ne se retient pas : reprendre au début, c'est ouvrir le cours. Et relire
  // le début ne doit pas effacer l'endroit où l'on s'était arrêté.
  const index = reading?.index ?? 0;
  useEffect(() => {
    if (index > 0) saveReadingPosition(chapterId, sections[index]);
  }, [chapterId, sections, index]);

  const goTo = (id: string) => {
    const heading = document.getElementById(id);
    if (!heading) return;
    // Le clavier et le lecteur d'écran repartent du titre visé, comme après un lien d'ancre.
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView();
  };

  const contentDir = isRtl ? "rtl" : "ltr";

  return (
    <>
      {reading && (
        <div className="fixed inset-x-0 top-[var(--public-header-h,0px)] z-20 border-b border-border bg-background print:hidden">
          <button
            type="button"
            data-testid="lesson-progress"
            aria-haspopup="dialog"
            aria-label={`${t.public.reader.toc} — ${index + 1}/${sections.length}, ${sections[index].title}`}
            onClick={() => setOpen(true)}
            dir={contentDir}
            className="mx-auto flex min-h-11 w-full max-w-3xl items-center gap-2 px-4 text-start text-sm sm:px-6"
          >
            <ScrollText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="shrink-0 tabular-nums text-muted-foreground" dir="ltr">
              {index + 1}/{sections.length}
            </span>
            <span className="min-w-0 truncate font-semibold" lang={lang}>
              <MathText text={sections[index].title} />
            </span>
          </button>
          <div className="h-0.5 bg-border" dir={contentDir} aria-hidden="true">
            <div className="h-full bg-primary" style={{ width: `${reading.pct}%` }} />
          </div>
        </div>
      )}

      {resume && !reading && (
        <div
          className={cn(
            "pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] print:hidden",
            aboveTabBar && "max-lg:pb-[calc(52px+0.75rem+env(safe-area-inset-bottom))]",
          )}
        >
          <div
            data-testid="lesson-resume"
            className="pointer-events-auto mx-auto flex min-h-14 max-w-md items-stretch overflow-hidden rounded-2xl border border-primary/30 bg-background shadow-lg"
          >
            <button
              type="button"
              onClick={() => goTo(resume.id)}
              className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2 text-start transition hover:bg-primary/[0.04]"
            >
              <ArrowDown className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-primary">
                  {t.public.resume.kicker}
                </span>
                <bdi dir={contentDir} lang={lang} className="block truncate text-sm font-bold">
                  <MathText text={resume.title} />
                </bdi>
              </span>
            </button>
            <button
              type="button"
              aria-label={t.common.close}
              onClick={() => setResume(null)}
              className="grid min-w-11 shrink-0 place-items-center border-s border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          data-testid="lesson-progress-toc"
          className="max-h-[80dvh] overflow-y-auto rounded-t-2xl"
          onCloseAutoFocus={(event) => {
            if (!target.current) return;
            event.preventDefault();
            goTo(target.current);
            target.current = null;
          }}
        >
          <SheetTitle className="pe-10">{t.public.reader.toc}</SheetTitle>
          <SheetDescription className="text-xs tabular-nums">
            {reading?.pct ?? 0} %
          </SheetDescription>
          <ol className="mt-3 grid" dir={contentDir} lang={lang}>
            {sections.map((section, i) => (
              <li key={section.id}>
                <button
                  type="button"
                  aria-current={i === index ? "location" : undefined}
                  onClick={() => {
                    target.current = section.id;
                    setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 w-full items-baseline gap-2 rounded-lg px-2 py-2.5 text-start text-sm transition hover:bg-secondary",
                    i === index ? "bg-secondary font-semibold text-primary" : "text-foreground",
                  )}
                >
                  <span className="shrink-0 tabular-nums">{i + 1}.</span>
                  <span className="min-w-0">
                    <MathText text={section.title} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </SheetContent>
      </Sheet>
    </>
  );
}
