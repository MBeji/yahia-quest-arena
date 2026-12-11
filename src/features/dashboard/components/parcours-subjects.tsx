import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, ChevronRight, Clock } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { useI18n, useT } from "@/lib/i18n";
import { attributeLabel } from "@/lib/i18n/attributes";
import { isRtlText } from "@/shared/lib/utils";
import { parcoursName } from "@/shared/lib/parcours-locale";
import type { OfficialSubject } from "@/shared/constants/programme-officiel";

/**
 * Public level page — « Référence » register (chantier C8, L1.3). Presentational: the
 * route fetches a parcours + its subjects (anon `getParcoursSubjects`). Lists the
 * subjects of one level/track, each → its public subject hub (`/matiere/$subjectId`).
 * A `coming_soon` (or otherwise empty) parcours shows a "bientôt" state. No gameplay
 * and no premium lock (free pivot). Copy is i18n (fr/en/ar).
 *
 * Le menu est celui du PROGRAMME, pas celui du catalogue : sous les matières ouvertes,
 * `soon` liste le reste des matières officielles de la classe, en cartes « bientôt »
 * non cliquables (aucune page ne les servirait). Une classe entièrement vide garde son
 * état « contenu bientôt disponible » ET annonce ses matières à venir.
 */

export type ParcoursSubjectsParcours = {
  name_fr: string;
  name_en?: string | null;
  name_ar?: string | null;
  status: string;
  kind: string;
};

export type ParcoursSubjectsSubject = {
  id: string;
  name_fr: string;
  attribute: string | null;
  description: string | null;
  content_language?: string | null;
};

export function ParcoursSubjects({
  parcours,
  subjects,
  soon = [],
  isAuthenticated = false,
  onChoose,
  isChoosing = false,
}: {
  parcours: ParcoursSubjectsParcours;
  subjects: ParcoursSubjectsSubject[];
  /** Le reste du programme officiel de la classe — matières annoncées, pas encore ouvertes. */
  soon?: readonly OfficialSubject[];
  /** When signed in, offer to make this the active parcours (replaces the old /themes switch). */
  isAuthenticated?: boolean;
  onChoose?: () => void;
  isChoosing?: boolean;
}) {
  const t = useT();
  const { locale } = useI18n();
  const isExtra = parcours.kind === "libre";
  const canChoose = isAuthenticated && onChoose != null && subjects.length > 0;
  const title = parcoursName(parcours, locale);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <BackLink to={isExtra ? "/extras" : "/programme"} className="mb-0">
        {isExtra ? t.public.niveau.backExtras : t.public.niveau.backProgramme}
      </BackLink>

      <header className="mb-8 mt-3">
        <h1
          className="font-display text-3xl font-bold leading-tight sm:text-4xl"
          dir={isRtlText(title) ? "rtl" : "ltr"}
        >
          {title}
        </h1>
        {/* « Choisis une matière » au-dessus de « Contenu bientôt disponible » : une promesse
            que la page démentait aussitôt (S4d, parcours `arabe`). */}
        {subjects.length > 0 && (
          <p className="mt-2 text-muted-foreground">{t.public.niveau.chooseSubject}</p>
        )}
        {canChoose && (
          <>
            <button
              type="button"
              data-testid="niveau-choose"
              onClick={onChoose}
              disabled={isChoosing}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 disabled:opacity-60 [@media(pointer:coarse)]:min-h-11"
            >
              {isChoosing ? t.public.niveau.choosing : t.public.niveau.choose}
              <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
            </button>
            {/* R-6 (étude 16) : le switch conserve les acquis globaux (XP, pièces,
                badges, série) ; la progression par matière est propre à chaque classe. */}
            <p className="mt-2 text-xs text-muted-foreground">{t.public.niveau.switchNote}</p>
          </>
        )}
      </header>

      {subjects.length === 0 ? (
        <div
          data-testid="niveau-empty"
          className="rounded-2xl border border-dashed border-border bg-card p-8 text-center"
        >
          <p className="font-display text-lg font-bold">{t.public.niveau.comingSoonTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t.public.niveau.comingSoonDesc}</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {subjects.map((s) => (
            <li key={s.id}>
              <Link
                to="/matiere/$subjectId"
                params={{ subjectId: s.id }}
                className="flex h-full items-center gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/60 hover:shadow-sm"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                  <BookOpen className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="block truncate font-display text-base font-bold"
                    dir={isRtlText(s.name_fr) ? "rtl" : "ltr"}
                  >
                    {s.name_fr}
                  </span>
                  {/* Ce que la matière couvre, quand le catalogue le dit — c'est ce qu'un
                      parent cherche sous « الرياضيات ». L'attribut de jeu (« Force »,
                      « Sagesse ») ne reste que faute de description : il ne dit rien à un
                      visiteur, et le hub de matière l'a déjà retiré (audit §D-3). */}
                  {s.description ? (
                    <span
                      className="mt-0.5 line-clamp-2 text-xs text-muted-foreground"
                      lang={s.content_language ?? undefined}
                      dir={isRtlText(s.description) ? "rtl" : "ltr"}
                    >
                      {s.description}
                    </span>
                  ) : (
                    s.attribute && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {attributeLabel(t, s.attribute)}
                      </span>
                    )
                  )}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {soon.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-lg font-bold">{t.public.niveau.soonHeading}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.public.niveau.soonNote}</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {soon.map((s) => (
              <li key={s.id}>
                <div
                  className="flex h-full items-center gap-3 rounded-2xl border border-dashed border-border bg-card p-4 opacity-70"
                  aria-disabled="true"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground">
                    <Clock className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block truncate font-display text-base font-bold"
                      dir={isRtlText(s.name) ? "rtl" : "ltr"}
                    >
                      {s.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {t.public.catalogue.cardComingSoon}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
