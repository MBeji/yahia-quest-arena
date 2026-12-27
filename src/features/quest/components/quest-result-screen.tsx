import type { AttemptProgress } from "@/shared/lib/progress-stars";
import { sealToCelebrate } from "@/shared/lib/progress-stars";
import { SealCelebration } from "@/components/ui/seal-celebration";
import { useProgressT } from "@/lib/i18n/progress";
import { StarResultBlock } from "./star-result-block";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Trophy, BookOpen, Clapperboard } from "lucide-react";
import { PASS_THRESHOLD_PCT, QUIZ_PASS_THRESHOLD_PCT } from "@/shared/constants/gamification";
import { noXpReason } from "@/features/quest/no-xp-reason";
// Import du module ÉTROIT, pas de `quest.server` : viser le gros module tirerait
// tout le serveur dans le chunk client — le piège déjà documenté pour
// `recall-messages.ts`.
import { getTrainingForMisconception } from "@/features/quest/quest.training";
import { QuestRewardGrid } from "@/features/quest/components/quest-reward-grid";
import { QuestReviewList } from "@/features/quest/components/quest-review-list";
import { isolateLtrRuns } from "@/shared/lib/bidi";
import { buildQuestLabels, type QuestContentLang } from "@/shared/lib/quest-labels";
import type { BossSpeedTier } from "@/features/quest/boss-speed";
import { Confetti } from "@/components/game/confetti";
import { LevelUpCelebration } from "@/components/ui/level-up-celebration";
import { ExplainHint } from "@/components/ui/explain-hint";
import { BadgeMedal } from "@/components/game/badge-medal";
import { useI18n } from "@/lib/i18n";
import { useBadgeT } from "@/lib/i18n/badges";
import { isKnownBadgeCode } from "@/shared/constants/badges";
import { isHeroClass } from "@/shared/constants/hero-identity";
import { PageShell } from "@/components/ui/page-shell";
import { useEntrance } from "@/shared/lib/motion";
import { VideoEmbed, type CompiledVideo } from "@/features/quest/components/video-embed";
import type { PlayerResult } from "@/features/quest/components/exercise-player";

// =============================================================================
// <QuestResultScreen> — the result screen of the shared <ExercisePlayer/>,
// extracted to keep the play-loop file under the max-lines complexity cap. It is
// purely presentational: the player owns all state and passes it in. Recall mode
// (étude 17) adds a title badge and, on a classic 100% run, the "recall unlocked"
// celebration + CTA.
// =============================================================================

export function QuestResultScreen({
  result,
  isQuiz,
  isRtl,
  isRecall,
  boss,
  rewards,
  recallUnlockable,
  qlang,
  chapterId,
  chapterTitle,
  subjectId,
  correctionVideo,
  exerciseId,
  nextExerciseId,
  xpReward,
  showConfetti,
  showLevelUp,
  onLevelUpComplete,
  attemptProgress,
  showSeal,
  onSealComplete,
  subjectName,
  onReplay,
  renderResultFooter,
  renderTutor,
  resolvePrompt,
  getDisplayChoice,
}: {
  result: PlayerResult;
  isQuiz: boolean;
  isRtl: boolean;
  isRecall: boolean;
  /** Bilan du chronomètre en mode boss — `null` hors combat de boss. */
  boss: { hp: number; rank: BossSpeedTier } | null;
  rewards: boolean;
  recallUnlockable: boolean;
  qlang: QuestContentLang;
  chapterId: string | null;
  /** Le titre du chapitre, pour le lien de reprise du pied de résultat (é40 lot 4). */
  chapterTitle: string | null;
  subjectId: string | null;
  /** Review video offered on failure (étude 23 R-6) — resolved server-side. */
  correctionVideo: CompiledVideo | null;
  exerciseId: string;
  nextExerciseId: string | null;
  /** Transmis tel quel au pied de résultat de la route (é38 R-8). */
  xpReward: number | null;
  showConfetti: boolean;
  showLevelUp: boolean;
  onLevelUpComplete: () => void;
  /**
   * Ce que CETTE soumission a fait tomber (étude 34, R-12). `null` sans compte,
   * sur un rejeu, ou quand la lecture a échoué — l'écran se tait alors, ce qui
   * vaut mieux qu'une fête inventée.
   */
  attemptProgress: AttemptProgress | null;
  showSeal: boolean;
  onSealComplete: () => void;
  /** Le nom de la matière, pour la modale de sceau. */
  subjectName: string;
  onReplay: () => void;
  /** Étude 11 lot 1 — le slot du tuteur, traversant depuis la route. */
  renderTutor?: (questionId: string) => ReactNode;
  renderResultFooter: (ctx: {
    exerciseId: string;
    subjectId: string | null;
    nextExerciseId: string | null;
    xpReward: number | null;
    chapter: { id: string; title: string; subjectName: string | null } | null;
    onReplay: () => void;
    result: PlayerResult;
    passed: boolean;
  }) => ReactNode;
  resolvePrompt: (questionId: string) => string;
  getDisplayChoice: (questionId: string, choice: string) => string;
}) {
  const { t, locale } = useI18n();
  // Classe, nom de badge et rareté arrivent de la base en clés FRANÇAISES (« Novice »,
  // « Première Quête », « common ») : affichés bruts, l'élève arabophone ou anglophone lisait du
  // français (stabilisation S4, 2026-12-02). Les libellés existent déjà dans les catalogues.
  const badgeT = useBadgeT();
  const heroClass = (result.profile?.hero_class as string | undefined) ?? "";
  const heroClassLabel = isHeroClass(heroClass) ? t.dashboard.heroClasses[heroClass] : heroClass;
  const badgeName = (badge: { code: string; name: string }): string =>
    isKnownBadgeCode(badge.code) ? badgeT.badgeCollection.labels[badge.code].name : badge.name;
  const rarityLabel = (rarity: string): string =>
    (t.dashboard.rarities as Record<string, string>)[rarity] ?? rarity;
  // Le serveur rend les trois langues ; mettre en langue est une décision de
  // rendu (é07 `pickLabel`). Un tag inconnu du vocabulaire rend `null` — le bloc
  // se tait alors sur l'erreur sans rien casser autour (R-A1.2-3).
  const misconceptionLabelByTag = new Map(
    result.review.flatMap((item) =>
      item.misconceptionTag && item.misconceptionLabels
        ? ([[item.misconceptionTag, item.misconceptionLabels]] as const)
        : [],
    ),
  );
  const resolveMisconceptionLabel = (tag: string): string | null => {
    const labels = misconceptionLabelByTag.get(tag);
    if (!labels) return null;
    if (locale === "ar") return isolateLtrRuns(labels.ar);
    return locale === "en" ? labels.en : labels.fr;
  };
  // « M'entraîner » (A12) : la compétence déclarée par le registre est résolue en
  // exercice par la MÊME RPC qu'é07 lot 4 — on ne crée pas un second chemin de
  // remédiation (R-A1.2-6). Si elle ne rend rien, on ne navigue pas : un bouton
  // qui ne mène nulle part vaut mieux qu'une page d'erreur.
  const navigate = useNavigate();
  const fetchTraining = useServerFn(getTrainingForMisconception);
  const onTrain = (competency: string) => {
    void fetchTraining({ data: { competency } }).then((res) => {
      if (res.exerciseId) {
        navigate({ to: "/quest/$exerciseId", params: { exerciseId: res.exerciseId } });
      }
    });
  };
  const scaleIn = useEntrance("scale");
  const QL = buildQuestLabels(qlang);
  const passed = result.scorePct >= (isQuiz ? QUIZ_PASS_THRESHOLD_PCT : PASS_THRESHOLD_PCT);
  const resultLevel = Number(result.profile?.level ?? 1);

  // « Revoir la notion en vidéo » (étude 23 US-2/US-3): offered ONLY on a failed
  // run — the moment the motivation to understand peaks — and never during a
  // question (R-7). Watching changes no server state and grants nothing (R-10).
  const pt = useProgressT();
  // UN seul sceau par résultat (R-12) : le plus haut que cette soumission a fait tomber.
  const seal = sealToCelebrate(attemptProgress);

  const reviewVideo =
    !passed && correctionVideo ? (
      <div className="mt-4" data-testid="correction-video">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Clapperboard className="h-4 w-4 text-primary" aria-hidden="true" />
          {t.public.reader.videoReviewTitle}
        </h3>
        <VideoEmbed video={correctionVideo} context="result" subjectId={subjectId ?? ""} />
      </div>
    ) : null;

  return (
    // `bidi-plaintext` (voir `styles.css`) : sous une matière en arabe l'écran est posé de
    // droite à gauche, et ses libellés d'interface, en français, se lisaient à l'envers —
    // « bonnes réponses · 0 % 5 / 0 », le point final en tête (relevé du 2026-11-12, C-8).
    // Les libellés de quête, dans la langue du contenu, déclarent leur `dir` ; la
    // correction aussi, plus bas : ni les uns ni l'autre ne sont touchés.
    <PageShell width="narrow" className="bidi-plaintext py-12" dir={isRtl ? "rtl" : undefined}>
      {rewards && showConfetti && <Confetti />}
      {rewards && (
        <LevelUpCelebration
          show={showLevelUp}
          newLevel={resultLevel}
          xpGained={result.xpEarned}
          onComplete={onLevelUpComplete}
        />
      )}
      {/* ⭐ La modale de SCEAU (R-12), une seule par résultat et jamais en même
          temps que le level-up : le joueur la voit après, pas par-dessus. Elle
          n'enchaîne rien — un tap ferme et rend la main (é31 R-6). */}
      {rewards && seal && (
        <SealCelebration
          show={showSeal}
          star={seal.star}
          subjectName={subjectName}
          title={pt.progress.celebration.sealTitle.replace("{stars}", "⭐".repeat(seal.star))}
          body={pt.progress.celebration.sealBody}
          hint={pt.progress.celebration.sealHint}
          onComplete={onSealComplete}
        />
      )}
      <motion.div
        {...scaleIn}
        className="relative overflow-hidden rounded-3xl border border-gold/40 bg-surface-3 p-8 text-center backdrop-blur-xl shadow-gold"
      >
        <div className="absolute -top-20 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-gold/30 blur-3xl" />
        <div className="relative">
          <div className="animate-gold-pulse mx-auto grid h-20 w-20 place-items-center rounded-2xl bg-[image:var(--gradient-gold)]">
            <Trophy className="h-10 w-10 text-primary-foreground" />
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold">
            {passed ? t.quest.victoryTitle : t.quest.niceTriTitle}
          </h1>
          {isRecall && (
            <div
              className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full border border-(--gold)/40 bg-(--gold)/10 px-3 py-1 text-xs font-bold text-(--gold)"
              data-testid="recall-result-badge"
            >
              🧠 {t.quest.recallBadge}
            </div>
          )}
          <p className="mt-1 text-muted-foreground" data-testid="quest-score">
            <ExplainHint
              text={t.explain.questResultScore
                .replace("{correct}", String(result.correct))
                .replace("{total}", String(result.total))}
            >
              {t.quest.resultScore
                .replace("{correct}", String(result.correct))
                .replace("{total}", String(result.total))
                .replace("{pct}", String(Math.round(result.scorePct)))}
            </ExplainHint>
          </p>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
            {/* "Server-validated" only holds on the connected strategy — anon measures client-side. */}
            {(rewards ? t.quest.serverValidatedTime : t.quest.timeSpent).replace(
              "{n}",
              String(result.durationSeconds),
            )}
          </p>
          {/* Combat de boss : le bilan du CHRONOMÈTRE, distinct du score de la
              correction juste au-dessus. Le temps décide des dégâts, jamais de la
              justesse — et jamais de la fin de la question. */}
          {boss && (
            <div
              className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-4"
              data-testid="boss-result"
            >
              <div className="font-display text-lg font-bold text-destructive">
                {boss.rank === "critical"
                  ? t.quest.bossRankCritical
                  : boss.rank === "fast"
                    ? t.quest.bossRankFast
                    : t.quest.bossRankSteady}
              </div>
              <p className="mt-1 text-sm font-semibold">
                {t.quest.bossResultHp.replace("{hp}", String(boss.hp))}
              </p>
              {/* L'autre lecture du même chronomètre : la prime sur les XP,
                  décidée serveur. On n'affiche que ce qui a été accordé — pas
                  de « tu aurais pu avoir », qui ne serait qu'un reproche. */}
              {rewards && result.speedBonus > 1 && (
                <p
                  className="mt-2 text-sm font-bold text-[color:var(--gold)]"
                  data-testid="boss-speed-bonus"
                >
                  {t.quest.bossSpeedBonus.replace(
                    "{pct}",
                    String(Math.round((result.speedBonus - 1) * 100)),
                  )}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">{t.quest.bossRankHint}</p>
            </div>
          )}
          {isQuiz && (
            <div
              className={`mt-4 rounded-2xl border p-4 text-sm font-semibold ${
                passed && !result.quizTooFast
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-neon-gold/50 bg-neon-gold/10 text-neon-gold"
              }`}
              dir={isRtl ? "rtl" : undefined}
            >
              {result.quizTooFast
                ? QL.quizTooFast
                : passed
                  ? QL.quizPassedBanner
                  : QL.quizFailedBanner}
              {(!passed || result.quizTooFast) && chapterId && (
                <Link
                  to="/chapitre/$chapterId"
                  params={{ chapterId }}
                  // Un bloc centré SOUS la phrase : en `inline-flex` le bouton se logeait au
                  // milieu d'elle et la coupait en deux.
                  className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-lg bg-[image:var(--gradient-gold)] px-4 py-2 text-xs font-bold text-primary-foreground shadow-gold hover:scale-105 [@media(pointer:coarse)]:min-h-11"
                >
                  <BookOpen className="h-4 w-4" /> {QL.review}
                </Link>
              )}
            </div>
          )}
          {/* Failed comprehension quiz: the video sits under the existing banner,
              which keeps its own « revoir le cours » CTA (US-3). */}
          {isQuiz && reviewVideo}
          {rewards && result.xpEarned === 0 && (
            <div className="mt-6 rounded-xl border border-gold/30 bg-gold/5 p-3 text-center text-xs text-gold">
              {noXpReason(result, pt.progress.noXp)}
            </div>
          )}
          {rewards && result.potionApplied && (
            <div className="mt-6 rounded-xl border border-gold/40 bg-gold/10 p-3 text-center text-sm font-bold text-gold">
              {result.potionApplied.xpMultiplier > 1
                ? t.quest.potionXpApplied.replace("{x}", String(result.potionApplied.xpMultiplier))
                : t.quest.potionCoinsApplied.replace(
                    "{x}",
                    String(result.potionApplied.coinMultiplier),
                  )}
            </div>
          )}
          {rewards && (
            <>
              <QuestRewardGrid
                xpEarned={result.xpEarned}
                coinsEarned={result.coinsEarned ?? 0}
                level={(result.profile?.level as number | string) ?? "?"}
                streak={(result.profile?.current_streak as number) ?? 0}
              />
              <div className="mt-6 text-xs uppercase tracking-widest text-[color:var(--champagne)]">
                {heroClassLabel}
              </div>
              {/* ⭐ L'ÉTOILE DU CHAPITRE, à sa place du gabarit Player :
                  score → gains → ÉTOILE → badges → correction. Devant les badges
                  parce qu'elle dit ce que CE geste a fait avancer dans le
                  programme, quand un badge dit ce que la collection a gagné. */}
              <StarResultBlock progress={attemptProgress} />
              {result.unlockedBadges.length > 0 && (
                <div className="mt-6 rounded-2xl border border-neon-gold/30 bg-neon-gold/10 p-4 text-start">
                  <div className="text-xs uppercase tracking-widest text-neon-gold">
                    {t.quest.badgesUnlocked}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {result.unlockedBadges.map((badge) => (
                      <div
                        key={badge.code}
                        className="flex items-center gap-3 rounded-xl bg-surface-3 px-4 py-3"
                      >
                        <BadgeMedal iconName={badge.iconName} rarity={badge.rarity} size="sm" />
                        <div className="min-w-0 text-start">
                          <div className="font-display text-sm font-bold">{badgeName(badge)}</div>
                          <div
                            className="text-xs uppercase tracking-widest"
                            style={{ color: `var(--rarity-${badge.rarity})` }}
                          >
                            {rarityLabel(badge.rarity)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {result.retryShieldUsed && (
                <div className="mt-6 rounded-xl border border-gold/40 bg-gold/10 p-3 text-center text-sm font-bold text-gold">
                  {t.quest.retryShieldUsed}
                </div>
              )}
            </>
          )}

          {rewards && recallUnlockable && result.scorePct === 100 && (
            <div
              className="mt-6 rounded-2xl border border-(--gold)/40 bg-(--gold)/10 p-5 text-center"
              data-testid="recall-unlock"
            >
              <div className="font-display text-lg font-bold text-(--gold)">
                🧠 {t.quest.recallUnlockedTitle}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{t.quest.recallUnlockedBody}</p>
              <Link
                to="/quest/$exerciseId"
                params={{ exerciseId }}
                search={{ variant: "recall" }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[image:var(--gradient-gold)] px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-gold transition hover:scale-105 [@media(pointer:coarse)]:min-h-11"
              >
                {t.quest.recallPlay}
              </Link>
            </div>
          )}

          {renderResultFooter({
            exerciseId,
            subjectId,
            nextExerciseId,
            xpReward,
            chapter:
              chapterId && chapterTitle
                ? { id: chapterId, title: chapterTitle, subjectName: subjectName || null }
                : null,
            onReplay,
            result,
            passed: passed && !result.quizTooFast,
          })}

          {/* Failed exercise: the video sits ABOVE the per-question correction. */}
          {!isQuiz && reviewVideo}

          {!isQuiz && !result.reviewHidden && result.review.length > 0 && (
            // Le `dir` EXPLICITE sort la correction de `bidi-plaintext` : énoncés, réponses
            // et explications sont du contenu, qui garde le sens de la matière.
            <div dir={isRtl ? "rtl" : "ltr"} data-testid="quest-review-direction">
              <QuestReviewList
                review={result.review}
                labels={{
                  questReview: t.quest.questReview,
                  questionN: t.quest.questionN,
                  passed: t.quest.passed,
                  needsWork: t.quest.needsWork,
                  yourAnswer: t.quest.yourAnswer,
                  correctAnswer: t.quest.correctAnswer,
                  reviewMistakeTitle: t.quest.reviewMistakeTitle,
                  reviewCourseCta: t.quest.reviewCourseCta,
                }}
                resolvePrompt={resolvePrompt}
                getDisplayChoice={getDisplayChoice}
                resolveMisconceptionLabel={resolveMisconceptionLabel}
                onTrain={onTrain}
                trainLabel={t.quest.reviewTrainCta}
                renderTutor={renderTutor}
              />
            </div>
          )}
        </div>
      </motion.div>
    </PageShell>
  );
}
