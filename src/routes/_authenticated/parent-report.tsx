import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "motion/react";
import {
  Users,
  Flame,
  Trophy,
  Activity,
  Link as LinkIcon,
  Printer,
  Share2,
  Target,
} from "lucide-react";
import {
  PlacementPanel,
  buildFamilyReportShareText,
  shareFamilyReport,
  DailyDashboard,
  getLinkedStudents,
  getStudentDailyGoal,
  getStudentExamSummary,
  getStudentParcoursComparison,
  getStudentReport,
  getStudentWeeklyGoal,
  getTutorParentCounters,
  LinkChildCard,
  linkStudentByCode,
  parentCodeErrorLabel,
  readRememberedCode,
  ReportContent,
  StudyReportSection,
  setStudentDailyGoal,
  setStudentWeeklyGoal,
} from "@/features/parent-report";
import { ParentDigestCard } from "@/features/notifications";
import { pageTitle } from "@/lib/i18n/head";
// Import DIRECT et non `@/features/tutor` : le barrel de la feature tuteur
// réexporte toutes ses server fns (chat, forge ciblée, énergie), qui
// atterriraient dans le chunk de cette route pour un seul composant.
import { TutorParentDigest } from "@/features/tutor/components/tutor-digest";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useParentT } from "@/lib/i18n/parent";
import { useGuideT } from "@/lib/i18n/guide";
import { GuideIntroCard } from "@/components/guide/guide-intro-card";
import { HelpTip } from "@/components/guide/help-tip";
import { useEntrance } from "@/shared/lib/motion";
import { LoadingState } from "@/components/ui/loading-state";
import { GOAL_TARGET_MAX } from "@/shared/constants/gamification";
import { BackLink } from "@/components/ui/back-link";
import { userFacingError } from "@/shared/lib/error-message";

export const Route = createFileRoute("/_authenticated/parent-report")({
  head: () => ({ meta: [{ title: pageTitle((t) => t.layout.parentReport) }] }),
  component: ParentReport,
});

function ParentReport() {
  const { locale } = useI18n();
  const t = useParentT();
  const guideT = useGuideT();
  const fadeIn = useEntrance("fade");
  const queryClient = useQueryClient();
  const getStudentsFn = useServerFn(getLinkedStudents);
  const getReportFn = useServerFn(getStudentReport);
  const getTutorCountersFn = useServerFn(getTutorParentCounters);
  const getExamSummaryFn = useServerFn(getStudentExamSummary);
  const getComparisonFn = useServerFn(getStudentParcoursComparison);
  const linkByCodeFn = useServerFn(linkStudentByCode);
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [studentCode, setStudentCode] = useState("");
  const [relationLabel, setRelationLabel] = useState("parent");
  const [adminPage, setAdminPage] = useState(1);
  // Deux lectures du même élève : la synthèse historique (« Bilan ») et le suivi
  // jour par jour. Elles ne répondent pas aux mêmes questions et n'ont pas la
  // même densité — les empiler sur un seul écran les rendrait toutes deux
  // illisibles, d'où l'onglet.
  const [view, setView] = useState<"summary" | "daily">("daily");
  const ADMIN_PAGE_SIZE = 100;

  const { data: studentsData, isLoading: loadingStudents } = useQuery({
    queryKey: ["parent-students", adminPage],
    queryFn: () => getStudentsFn({ data: { page: adminPage, pageSize: ADMIN_PAGE_SIZE } }),
  });

  // Étude 11 lot 4 (Q-5) — l'usage du tuteur, demandé SÉPARÉMENT du rapport.
  //
  // Une requête à part, et pas un champ de plus dans `get_student_report` :
  // cette dernière sert aussi le chemin PUBLIC au code alliance
  // (`_public/suivi.tsx`), où aucun lien parent n'est vérifié. Seule cette
  // route-ci, authentifiée, a le droit de poser la question — et la RPC la
  // repose de toute façon à `is_parent_of_student`.
  const { data: tutorCounters } = useQuery({
    queryKey: ["parent-tutor-counters", selectedStudent],
    queryFn: () => getTutorCountersFn({ data: { studentId: selectedStudent! } }),
    enabled: !!selectedStudent,
  });

  // Étude 08 lot 1 (US-5) — les examens blancs, lus à part pour la même raison
  // que les compteurs du tuteur : le bilan sert aussi le chemin public au code.
  const { data: examSummary } = useQuery({
    queryKey: ["parent-exam-summary", selectedStudent],
    queryFn: () => getExamSummaryFn({ data: { studentId: selectedStudent! } }),
    enabled: !!selectedStudent,
  });

  // Étude 08 lot 3 (US-8) — le repère du parcours, seuillé en base (30 élèves).
  const { data: parcoursComparison } = useQuery({
    queryKey: ["parent-parcours-comparison", selectedStudent],
    queryFn: () => getComparisonFn({ data: { studentId: selectedStudent! } }),
    enabled: !!selectedStudent,
  });

  const { data: report, isLoading: loadingReport } = useQuery({
    queryKey: ["parent-report", selectedStudent],
    queryFn: () => getReportFn({ data: { studentId: selectedStudent! } }),
    enabled: !!selectedStudent,
  });

  const students = useMemo(() => studentsData?.students ?? [], [studentsData?.students]);
  const isAdmin = studentsData?.role === "admin";
  const isParentView = studentsData?.role === "parent";
  const pagination = studentsData?.pagination;

  const linkMutation = useMutation({
    mutationFn: () => linkByCodeFn({ data: { studentCode, relationLabel } }),
    onSuccess: (res) => {
      toast.success(
        t.parentReport.linkSuccess.replace(
          "{name}",
          res.student.displayName ?? t.parentReport.defaultStudentName,
        ),
      );
      setStudentCode("");
      queryClient.invalidateQueries({ queryKey: ["parent-students"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? parentCodeErrorLabel(error.message, t) : t.parentReport.linkFailed,
      );
    },
  });

  // Aucun enfant relié : l'accueil devient la marche à suivre, et le code que cet appareil retient déjà
  // (un bilan lu sans compte, sur `/suivi`) attend dans la case au lieu d'être redemandé.
  const hasNoChild = isParentView && students.length === 0;
  useEffect(() => {
    if (hasNoChild) setStudentCode((typed) => typed || (readRememberedCode() ?? ""));
  }, [hasNoChild]);

  // Auto-select first student
  useEffect(() => {
    if (!selectedStudent && students.length > 0) {
      setSelectedStudent(students[0].id);
    }
  }, [selectedStudent, students]);

  useEffect(() => {
    if (students.length === 0) return;

    const existsInPage = selectedStudent ? students.some((s) => s.id === selectedStudent) : false;
    if (!existsInPage) {
      setSelectedStudent(students[0].id);
    }
  }, [students, selectedStudent]);

  if (loadingStudents) {
    return <LoadingState label={t.common.loading} className="min-h-[100dvh]" />;
  }

  if (students.length === 0 && isAdmin) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-8 text-center">
        <Users className="w-16 h-16 text-muted-foreground mb-4" />
        <h2 className="text-xl font-bold text-foreground mb-2">{t.parentReport.adminEmptyTitle}</h2>
        <p className="text-muted-foreground max-w-md">{t.parentReport.adminEmptyDesc}</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-4 md:p-8 max-w-6xl mx-auto">
      <motion.div {...fadeIn} className="mb-8 print:hidden">
        {/* Le « Retour au hall » n'a de sens que pour qui a un hall : un parent est
            renvoyé du dashboard vers ici, donc ce lien le ramenait sur cet écran —
            une boucle visible. Cet écran EST son accueil (cf. hub-route.ts). */}
        {!isParentView && (
          <BackLink to="/dashboard" className="mb-4">
            {t.common.backToHall}
          </BackLink>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
              <Activity className="w-7 h-7 text-gold" />
              {isAdmin ? t.parentReport.adminTitle : t.parentReport.title}
            </h1>
            <p className="text-muted-foreground mt-1">
              {isAdmin
                ? t.parentReport.adminSubtitle.replace("{n}", String(students.length))
                : t.parentReport.subtitle}
            </p>
          </div>
          {report && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void shareFamilyReport(buildFamilyReportShareText(report, t))}
                className="inline-flex items-center gap-2 rounded-lg border border-gold/40 bg-surface-2 px-4 py-2 text-sm font-semibold text-champagne transition hover:border-gold [@media(pointer:coarse)]:min-h-11"
              >
                <Share2 className="h-4 w-4" /> {t.parentReport.shareCta}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-gold/40 bg-surface-2 px-4 py-2 text-sm font-semibold text-champagne transition hover:border-gold [@media(pointer:coarse)]:min-h-11"
              >
                <Printer className="h-4 w-4" /> {t.parentReport.printCta}
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {hasNoChild ? (
        <LinkChildCard className="mb-6 print:hidden" />
      ) : (
        !isAdmin && <GuideIntroCard screen="parent" className="mb-6 print:hidden" />
      )}

      {!isAdmin && (
        <div className="mb-6 rounded-xl border border-gold/40 bg-surface-1 p-4 print:hidden">
          <div className="mb-3 flex items-center gap-2 text-champagne">
            <LinkIcon className="h-4 w-4" />
            <span className="font-semibold">{t.parentReport.linkTitle}</span>
            {/* Libellé = le champ du code, pas le titre : « Associer » nommerait la bulle
                comme le bouton d'envoi, que la page e2e retrouve par ce mot. */}
            <HelpTip label={t.parentReport.codePlaceholder} text={guideT.guide.tips.parentLink} />
          </div>
          <div className="grid gap-2 md:grid-cols-[1fr_180px_auto]">
            <input
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder={t.parentReport.codePlaceholder}
              className="rounded-lg border border-gold/30 bg-surface-3 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none"
            />
            <input
              value={relationLabel}
              onChange={(e) => setRelationLabel(e.target.value)}
              placeholder={t.parentReport.relationPlaceholder}
              className="rounded-lg border border-gold/30 bg-surface-3 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none"
            />
            <button
              type="button"
              disabled={studentCode.trim().length < 8 || linkMutation.isPending}
              onClick={() => linkMutation.mutate()}
              className="inline-flex items-center justify-center rounded-lg bg-[image:var(--gradient-gold)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
            >
              {linkMutation.isPending ? t.parentReport.linking : t.parentReport.linkCta}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t.parentReport.linkHint}</p>
        </div>
      )}

      {/* Le bilan du dimanche soir : le canal (push) puis, sur demande, le résumé
          chiffré de la semaine (é08 lot 2). La carte dit ses états vides et ne
          se tait que si le push n'est pas configuré dans ce build. */}
      {!isAdmin && (
        <div className="mb-6 print:hidden">
          <ParentDigestCard hasLinkedStudent={students.length > 0} />
        </div>
      )}

      {/* Fratrie : cartes résumé côte à côte — chaque enfant en un coup d'œil
          (niveau, série, dernière activité), cliquables pour ouvrir son bilan. */}
      {!isAdmin && students.length > 1 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
          {students.map((s) => {
            const selected = selectedStudent === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedStudent(s.id)}
                aria-pressed={selected}
                className={`rounded-xl border p-4 text-start transition [@media(pointer:coarse)]:min-h-11 ${
                  selected
                    ? "border-gold bg-gold/10"
                    : "border-border/50 bg-surface-2 hover:border-gold/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold text-foreground">
                    {s.display_name ?? t.parentReport.defaultStudentName}
                  </span>
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      isActiveThisWeek(s.last_active_date) ? "bg-success" : "bg-destructive/70"
                    }`}
                    title={
                      s.last_active_date
                        ? new Date(s.last_active_date).toLocaleDateString(locale)
                        : t.parentReport.noActivity
                    }
                  />
                </div>
                <div className="mt-2 flex items-center gap-4 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-gold" />
                    {t.dashboard.levelLabel} {s.level}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-flame" />
                    {s.current_streak}j
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t.parentReport.lastActivity}{" "}
                  {s.last_active_date
                    ? new Date(s.last_active_date).toLocaleDateString(locale)
                    : t.parentReport.noActivity}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Admin : sélecteur compact paginé (jusqu'à 100 élèves par page). */}
      {isAdmin && (
        <div className="mb-6 flex gap-2 flex-wrap print:hidden">
          {students.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedStudent(s.id)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors [@media(pointer:coarse)]:min-h-11 ${
                selectedStudent === s.id
                  ? "bg-[image:var(--gradient-gold)] text-primary-foreground"
                  : "bg-surface-2 text-muted-foreground hover:bg-surface-3 border border-gold/30 hover:border-gold/60"
              }`}
            >
              {s.display_name ?? t.parentReport.defaultStudentName}
            </button>
          ))}

          {pagination && pagination.total > pagination.pageSize && (
            <div className="ms-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAdminPage((p) => Math.max(1, p - 1))}
                disabled={pagination.page <= 1}
                className="rounded-md border border-gold/30 bg-surface-3 px-3 py-1.5 text-xs font-semibold text-champagne disabled:opacity-40 [@media(pointer:coarse)]:min-h-11"
              >
                {t.parentReport.prevPage}
              </button>
              <span className="text-xs text-muted-foreground">
                {t.parentReport.pageLabel
                  .replace("{page}", String(pagination.page))
                  .replace(
                    "{total}",
                    String(Math.max(1, Math.ceil(pagination.total / pagination.pageSize))),
                  )}
              </span>
              <button
                type="button"
                onClick={() => setAdminPage((p) => p + 1)}
                disabled={!pagination.hasMore}
                className="rounded-md border border-gold/30 bg-surface-3 px-3 py-1.5 text-xs font-semibold text-champagne disabled:opacity-40 [@media(pointer:coarse)]:min-h-11"
              >
                {t.parentReport.nextPage}
              </button>
            </div>
          )}
        </div>
      )}

      {!isAdmin && students.length === 0 && (
        <div className="rounded-xl border border-border/50 bg-surface-2 p-8 text-center text-muted-foreground">
          {t.parentReport.linkFirstHint}
        </div>
      )}

      {/* Objectif famille — le parent fixe la quête de l'enfant, par jour ou par semaine. */}
      {!isAdmin && selectedStudent && <FamilyGoalCard studentId={selectedStudent} />}

      {/* Étude 39 lot 5 (é08) — les tests de niveau, AU-DESSUS des onglets : l'écran s'ouvre
          sur « Jour par jour », et une section rangée dans « Bilan » n'était pas vue. */}
      {selectedStudent && (
        <PlacementPanel source={{ kind: "student", studentId: selectedStudent }} />
      )}

      {selectedStudent && (
        <div className="mb-4 inline-flex rounded-lg border border-border/60 bg-surface-2 p-0.5 print:hidden">
          <ViewTab
            active={view === "summary"}
            label={t.parentDaily.tabSummary}
            onClick={() => setView("summary")}
          />
          <ViewTab
            active={view === "daily"}
            label={t.parentDaily.tabDaily}
            onClick={() => setView("daily")}
          />
        </div>
      )}

      {view === "daily" && selectedStudent ? (
        <DailyDashboardPanel studentId={selectedStudent} />
      ) : loadingReport ? (
        <LoadingState label={t.common.loading} className="py-20" />
      ) : report ? (
        <ReportContent
          report={report}
          tutorCounters={tutorCounters}
          examSummary={examSummary}
          parcoursComparison={parcoursComparison}
          /* Étude 11 lot 6 (US-14) — le bilan hebdomadaire d'El Ostedh, composé
             ICI parce que `parent-report` n'importe pas `tutor`. Il porte sa
             propre lecture (`get_tutor_parent_digest`), qui rejuge le lien
             parent : cette route ne lui accorde rien, elle le PLACE.

             ⚠️ PAS POUR UN ADMIN, et ce n'est pas une question de droits.
             `get_tutor_parent_digest` juge par `is_parent_of_student`, qui n'a
             AUCUNE dérogation admin : un administrateur consultant le bilan d'un
             élève recevrait `NOT_LINKED`, donc la phrase « rétablissez le lien »
             — un conseil faux, adressé à quelqu'un qui n'a jamais eu de lien à
             rétablir. Le refus serait correct ; c'est la phrase qui mentirait.
             Même précaution que le reste de cet écran (`!isAdmin`). */
          renderTutorDigest={
            !isAdmin && selectedStudent ? <TutorParentDigest studentId={selectedStudent} /> : null
          }
          /* Commande du 2026-11-22 — le bilan et le programme du jour, le même que
             celui de l'élève. `get_study_report` admet l'admin en lecture ; l'écriture
             (cocher les chapitres) reste au parent lié, jugée en base. */
          renderStudyReport={
            selectedStudent ? <StudyReportSection studentId={selectedStudent} /> : null
          }
        />
      ) : null}
    </div>
  );
}

function ViewTab({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-md px-4 py-2 text-sm font-semibold transition [@media(pointer:coarse)]:min-h-11 ${
        active
          ? "bg-[image:var(--gradient-gold)] text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * Les objectifs famille (jour et semaine) alimentent une alerte positive du
 * tableau de bord (« objectif atteint »). Les requêtes partagent les clés de
 * `FamilyGoalCard` : TanStack Query les dédoublonne, il n'y a pas
 * d'aller-retour supplémentaire.
 */
function DailyDashboardPanel({ studentId }: { studentId: string }) {
  const getWeeklyFn = useServerFn(getStudentWeeklyGoal);
  const getDailyFn = useServerFn(getStudentDailyGoal);
  const { data: weekly } = useQuery({
    queryKey: ["weekly-goal", studentId],
    queryFn: () => getWeeklyFn({ data: { studentId } }),
  });
  const { data: daily } = useQuery({
    queryKey: ["daily-goal", studentId],
    queryFn: () => getDailyFn({ data: { studentId } }),
  });

  return (
    <DailyDashboard
      source={{ kind: "student", studentId }}
      weeklyGoal={weekly ? { target: weekly.target, done: weekly.done } : null}
      dailyGoal={daily ? { target: daily.target, done: daily.done } : null}
    />
  );
}

/** Actif dans les 7 derniers jours — pastille verte sur la carte enfant. */
function isActiveThisWeek(lastActiveDate: string | null): boolean {
  if (!lastActiveDate) return false;
  const last = new Date(lastActiveDate).getTime();
  return Number.isFinite(last) && Date.now() - last < 7 * 24 * 60 * 60 * 1000;
}

/**
 * Objectif famille : le parent fixe un cap de missions **par jour ou par
 * semaine** ; l'enfant le voit comme une quête famille sur son dashboard. Une
 * ligne par élève et par période (upsert côté RPC — le lien parent-élève y est
 * vérifié). Les deux périodes coexistent : en poser une n'efface pas l'autre.
 */
function FamilyGoalCard({ studentId }: { studentId: string }) {
  const t = useParentT();
  const queryClient = useQueryClient();
  const getWeeklyFn = useServerFn(getStudentWeeklyGoal);
  const setWeeklyFn = useServerFn(setStudentWeeklyGoal);
  const getDailyFn = useServerFn(getStudentDailyGoal);
  const setDailyFn = useServerFn(setStudentDailyGoal);
  const [period, setPeriod] = useState<"day" | "week">("day");
  const [target, setTarget] = useState(3);

  // Deux requêtes distinctes plutôt qu'une requête paramétrée : elles partagent
  // leurs clés avec `DailyDashboardPanel`, qui a besoin des DEUX objectifs pour
  // ses alertes. TanStack Query les dédoublonne — basculer de période n'ouvre
  // aucun aller-retour.
  const { data: weeklyGoal } = useQuery({
    queryKey: ["weekly-goal", studentId],
    queryFn: () => getWeeklyFn({ data: { studentId } }),
  });
  const { data: dailyGoal } = useQuery({
    queryKey: ["daily-goal", studentId],
    queryFn: () => getDailyFn({ data: { studentId } }),
  });
  const goal = period === "day" ? dailyGoal : weeklyGoal;

  // Aligne le champ sur l'objectif déjà posé pour la période affichée. Sans
  // objectif, une valeur d'amorce propre à la maille : un cap hebdomadaire de 3
  // missions serait aussi absurde qu'un cap quotidien de 5.
  useEffect(() => {
    setTarget(goal ? goal.target : period === "day" ? 3 : 5);
  }, [goal, period]);

  const saveMutation = useMutation({
    mutationFn: () =>
      period === "day"
        ? setDailyFn({ data: { studentId, target } })
        : setWeeklyFn({ data: { studentId, target } }),
    onSuccess: (res) => {
      const label = period === "day" ? t.parentReport.goalSavedDaily : t.parentReport.goalSaved;
      toast.success(label.replace("{n}", String(res.target)));
      queryClient.invalidateQueries({
        queryKey: period === "day" ? ["daily-goal", studentId] : ["weekly-goal", studentId],
      });
    },
    onError: (error) => {
      toast.error(
        userFacingError(error, { ...t.errors, errorFallback: t.parentReport.linkFailed }),
      );
    },
  });

  const done = goal?.done ?? 0;
  const progressPct = goal ? Math.min(100, Math.round((done / goal.target) * 100)) : 0;

  return (
    <div className="mb-6 rounded-xl border border-gold/40 bg-surface-1 p-4 print:hidden">
      <div className="mb-1 flex items-center gap-2 text-champagne">
        <Target className="h-4 w-4" />
        <span className="font-semibold">{t.parentReport.goalTitle}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t.parentReport.goalHint}</p>
      <div className="mt-3 inline-flex rounded-lg border border-border/60 bg-surface-2 p-0.5">
        <ViewTab
          active={period === "day"}
          label={t.parentReport.goalPeriodDay}
          onClick={() => setPeriod("day")}
        />
        <ViewTab
          active={period === "week"}
          label={t.parentReport.goalPeriodWeek}
          onClick={() => setPeriod("week")}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input
          type="number"
          min={1}
          max={GOAL_TARGET_MAX}
          value={target}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n))
              setTarget(Math.max(1, Math.min(GOAL_TARGET_MAX, Math.trunc(n))));
          }}
          aria-label={t.parentReport.goalTitle}
          className="w-24 rounded-lg border border-gold/30 bg-surface-3 px-3 py-2 text-sm text-foreground focus:border-gold focus:outline-none"
        />
        <span className="text-sm text-muted-foreground">
          {period === "day" ? t.parentReport.goalUnitDaily : t.parentReport.goalUnit}
        </span>
        <button
          type="button"
          disabled={saveMutation.isPending || (goal != null && goal.target === target)}
          onClick={() => saveMutation.mutate()}
          className="rounded-lg bg-[image:var(--gradient-gold)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
        >
          {saveMutation.isPending ? t.parentReport.goalSaving : t.parentReport.goalSave}
        </button>
      </div>
      {goal && (
        <div className="mt-3">
          <div className="mb-1 text-xs text-muted-foreground">
            {(period === "day" ? t.parentReport.goalProgressDaily : t.parentReport.goalProgress)
              .replace("{done}", String(done))
              .replace("{target}", String(goal.target))}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted/50">
            <div
              className="h-full rounded-full bg-[image:var(--gradient-gold)] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
