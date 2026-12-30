import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardCheck } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { useExamListT } from "@/lib/i18n/exam";

import { nextExamToSit, rankedState } from "../exam-groups";
import { examTitle } from "../exam-title";
import { listMockExams } from "../exam.server";

/**
 * LES EXAMENS BLANCS SUR L'ACCUEIL D'UN ÉLÈVE DE BAC (commande du 2026-12-30).
 *
 * Le catalogue n'était joignable que par l'Arène : un élève de bac pouvait ne jamais
 * savoir que ses sujets existaient. La carte dit combien l'attendent et ouvre le suivant,
 * durée annoncée — on ne découvre pas un chrono de trois heures après avoir cliqué.
 *
 * Chargée en `lazy()` par le tableau de bord. Une section sans examen, ou une lecture en
 * panne, ne rend rien : une carte vide promettrait ce qui n'existe pas.
 */
export function MockExamsHallCard({ parcoursId }: { parcoursId: string }) {
  const t = useExamListT();
  const { t: app, locale } = useI18n();
  const fetchExams = useServerFn(listMockExams);
  const { data: exams = [] } = useQuery({
    // Préfixe `mock-exams` : ouvrir ou rendre une copie rafraîchit aussi cette carte.
    queryKey: ["mock-exams", parcoursId],
    queryFn: () => fetchExams({ data: { parcoursId } }),
  });
  if (exams.length === 0) return null;

  const done = exams.filter((exam) => rankedState(exam) === "done").length;
  const next = nextExamToSit(exams);
  const resuming = next !== null && rankedState(next) === "open";

  return (
    <section
      data-testid="mock-exams-hall-card"
      aria-labelledby="mock-exams-hall-title"
      className="mt-6 rounded-2xl border border-[color:var(--gold)]/25 bg-surface-2 p-5 backdrop-blur-md"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="mock-exams-hall-title"
          className="flex items-center gap-2 font-display text-lg font-bold"
        >
          <ClipboardCheck className="h-5 w-5 text-[color:var(--gold)]" aria-hidden="true" />
          {t.hallTitle}
        </h2>
        <p className="text-sm tabular-nums text-muted-foreground">
          {t.hallProgress.replace("{done}", String(done)).replace("{n}", String(exams.length))}
        </p>
      </div>

      {next ? (
        <div className="mt-3">
          {!resuming && <p className="text-sm text-muted-foreground">{t.hallNext}</p>}
          <p className="font-semibold" dir="auto">
            {examTitle(next, locale)}
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            {next.subjectName && <bdi>{next.subjectName}</bdi>}
            {next.subjectName && " · "}
            {app.exam.duration.replace("{min}", String(next.durationMinutes))}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{t.hallAllDone}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {next && (
          <Link
            to="/examen/$examId"
            params={{ examId: next.id }}
            search={{ kind: "ranked" }}
            className="inline-flex min-h-11 items-center rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            {resuming ? app.exam.resume : app.exam.startRanked}
          </Link>
        )}
        <Link
          to="/examens"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t.hallSeeAll}
        </Link>
      </div>
    </section>
  );
}
