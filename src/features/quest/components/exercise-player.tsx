import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { computeNextExerciseId, getExercise, getSubject } from "@/features/quest";
import { useAttemptCelebration } from "../use-attempt-celebration";
import { PASS_THRESHOLD_PCT, RECALL_MIN_QUESTIONS } from "@/shared/constants/gamification";
import { isValidAnswerFormat } from "@/shared/lib/answer-formats";
import { userFacingError } from "@/shared/lib/error-message";
import { QuestionPrompt } from "./question-prompt";
import { QuestionInput, type McqOptionRender } from "@/components/game/question-input";
import { ExerciseGuardZone } from "@/components/game/exercise-guard";
import { QuestResultScreen } from "@/features/quest/components/quest-result-screen";
import { QuestHintButton } from "@/features/quest/components/quest-hint-button";
import { QuestSessionError } from "@/features/quest/components/quest-session-error";
import {
  buildQuestLabels,
  KEYPAD_BY_LANG,
  RECALL_CHAR_BAR,
  type QuestContentLang,
} from "@/shared/lib/quest-labels";
import { useT } from "@/lib/i18n";
import { LoadingState } from "@/components/ui/loading-state";
import { BackLink } from "@/components/ui/back-link";
import { LoadError } from "@/components/ui/load-error";
import { WaitingForNetwork, isWaitingForNetwork } from "@/components/ui/query-wait-state";
import { PageShell } from "@/components/ui/page-shell";
import { questionSlide, useEntrance } from "@/shared/lib/motion";
import { useExerciseGuard } from "@/shared/lib/exercise-guard";
import { useQuestPulse } from "@/features/quest/quest-pulse";
import { useQuestionMaps } from "@/features/quest/question-maps";
import { useSound } from "@/lib/sound";
import {
  ComboStrip,
  OptionVerdictMark,
  QuestionVerdictPanel,
} from "@/features/quest/components/question-verdict";
import { optionClassNameFor, type QuestionVerdict } from "@/features/quest/verdict";
import { useInstantFeedback } from "@/features/quest/components/use-instant-feedback";
import { useExerciseSession } from "@/features/quest/components/use-exercise-session";
import { useQuestHints } from "@/features/quest/components/use-quest-hints";
import { useQuestKeyboard } from "@/features/quest/components/use-quest-keyboard";
import { QuestionNavigator } from "@/features/quest/components/question-navigator";
import { useBossTiming } from "@/features/quest/components/use-boss-timing";
import { QuestStartGate } from "@/features/quest/components/quest-start-gate";
import { QuestProgressHeader } from "@/features/quest/components/quest-progress-header";
import { QuestSubmitButton } from "@/features/quest/components/quest-submit-button";
import {
  useQuestAutosave,
  useQuestDraftRestore,
} from "@/features/quest/components/use-quest-autosave";
import { emitQuestResultTelemetry, levelCrossedBy } from "@/features/quest/quest-result-facts";

// =============================================================================
// ExercisePlayer — the single question-by-question gameplay screen shared by the
// connected (`/quest`, scored) and anonymous (`/exercice`, login-free) registers.
//
// Both modes drive the SAME interaction model: one question at a time, select →
// validate → advance, then a result screen. Mode-specific behaviour (session
// scoring vs stateless scoring, rewards, hints, boss timer, premium gate, the
// comprehension-quiz gate's pass source, the result CTA) is injected via a
// `strategy`, so there is exactly one implementation of the play loop — no more
// drift between the two modes.
//
// RETOUR IMMÉDIAT (levier 01) — pourquoi c'est tenable. Corriger une question en
// cours de partie révèle la bonne réponse avant que le score final ne soit
// calculé : il faut donc que la réponse ne puisse plus bouger. Trois verrous :
//   1. À l'écran, la réponse est figée AVANT l'appel (`answeredQuestionRef` +
//      `committedChoiceRef`), la liste passe en `disabled`, les raccourcis clavier
//      de sélection se taisent, et « Continuer » rejoue la réponse figée.
//   2. Le verdict ne vient jamais du client : c'est la RPC `reveal_session_answer`,
//      fermée à tout exercice hors catalogue `admin`. Au quiz de compréhension elle
//      dit juste ou faux et RIEN d'autre — ni la bonne réponse, ni l'explication
//      (migration 20261229120000).
//   3. ⚠️ Le verrou qui COMPTE est au serveur (migration 20260929120000). Les deux
//      premiers vivent dans l'onglet, et un rechargement les effaçait : un élève
//      cochait au hasard, lisait la bonne réponse, appuyait sur F5 et la redonnait
//      — comptée juste (signalé par un parent le 2026-09-29). Désormais la
//      correction FIGE la réponse dans la session, le rechargement REPREND la même
//      partie (ses réponses figées reposées par `useQuestDraftRestore`), et la note
//      porte sur la réponse figée, quoi que le client envoie.
// Ce que ça ne prétend pas être : un coffre pour la clé. `check_answers` reste
// ouverte à `authenticated` (correction publique) et la correction complète de fin
// de partie reste servie — rejouer une mission RENDUE est permis. Ce qui est
// garanti : une réponse dont l'élève a vu la correction ne se rejoue plus tant
// qu'il n'a pas rendu la partie.
// =============================================================================

// Le contrat de données vit dans `player-types.ts` depuis que ce fichier a atteint
// sa limite de lignes ; il reste ré-exporté ici, où tous ses appelants le lisent.
import type { PlayerAnswer, PlayerResult, StartOutcome } from "../player-types";

export type { PlayerAnswer, PlayerReviewItem, PlayerResult, StartOutcome } from "../player-types";
export type { QuestionVerdict };

export type ExercisePlayerStrategy = {
  capabilities: {
    rewards: boolean;
    hints: boolean;
    boss: boolean;
    next: boolean;
    /** Retour immédiat par question — exige `checkAnswer` pour s'activer. */
    instantFeedback: boolean;
  };
  /** Where the quiz-lock "take the quiz" CTA routes. */
  quizExerciseTo: "/quest/$exerciseId" | "/exercice/$exerciseId";
  /** Fallback "leave" destination when the exercise has no subject. */
  homeTo: "/dashboard" | "/";
  startSession: (ctx: {
    exerciseId: string;
    quizGated: boolean;
    chapterId: string | null;
    mode: string;
    variant: "classic" | "recall";
  }) => Promise<StartOutcome>;
  submit: (args: {
    sessionId: string;
    exerciseId: string;
    chapterId: string | null;
    answers: PlayerAnswer[];
    durationSeconds: number;
    isQuiz: boolean;
    totalQuestions: number;
  }) => Promise<PlayerResult>;
  /**
   * Ce que la dernière soumission a fait tomber (étude 34, lot 4) — étoiles,
   * sceau, badges. **Optionnelle** : le registre anonyme ne la fournit pas, et
   * c'est structurel — sans compte il n'y a pas de grand livre à lire. Lue APRÈS
   * le résultat, jamais avant : la célébration suit le fait.
   */
  loadProgress?: (exerciseId: string) => Promise<unknown>;
  revealHint?: (
    questionId: string,
  ) => Promise<{ questionId: string; hint: string | null; consumed: boolean }>;
  /**
   * Corrige la question qui vient d'être validée. Appelée APRÈS le verrouillage
   * de la réponse, jamais avant : le verdict ne doit pouvoir changer aucune
   * réponse déjà donnée.
   */
  checkAnswer?: (args: {
    exerciseId: string;
    sessionId: string;
    questionId: string;
    choice: string;
    /** Le quiz se juge sans rendre sa clé : `correctChoice` et `explanation` y sont `null`. */
    isQuiz: boolean;
  }) => Promise<QuestionVerdict | null>;
  /**
   * La PREMIÈRE réponse validée d'une partie — une fois par partie, rejeu compris. Optionnelle :
   * seul le registre sans compte s'en sert, pour dire qu'un entraînement a commencé (l'entonnoir
   * ne voyait que sa fin — relevé « première visite » du 2026-11-12, §7).
   */
  onFirstAnswer?: (ctx: { exerciseId: string; isQuiz: boolean }) => void;
  /**
   * Garde d'exercice — déclare une sortie de fenêtre comptée et rend le total que le
   * serveur retient pour la partie (`null` s'il ne le sait pas). Optionnelle : le
   * registre anonyme n'a pas de session au serveur, son compte reste local.
   */
  reportDeparture?: (args: { sessionId: string; awaySeconds: number }) => Promise<number | null>;
  /** Premium paywall (connected only). */
  renderPremiumLock?: (ctx: {
    comingSoon: boolean;
    subjectId: string | null;
    contentLang: QuestContentLang;
  }) => ReactNode;
  /** Result-screen call-to-action (next/replay vs signup upsell). */
  /**
   * Étude 11 lot 1 — le panneau « Demander au Prof », sous une question ratée de
   * la correction. Fourni par la route CONNECTÉE seulement : le registre anonyme
   * (/exercice) n'a ni compte, ni clé de famille, ni tuteur. Absent = aucune
   * surface IA, ce qui est le mode NORMAL tant qu'aucune clé n'est branchée.
   */
  renderTutor?: (questionId: string) => ReactNode;
  renderResultFooter: (ctx: {
    exerciseId: string;
    subjectId: string | null;
    nextExerciseId: string | null;
    /** Ce que la mission rapporte (`exercises.xp_reward`), ou `null` quand rien n'est à promettre — é38 R-8. */
    xpReward: number | null;
    /** Le chapitre de l'exercice, pour un lien qui y ramène (é40 R-16) ; `null` hors chapitre. */
    chapter: { id: string; title: string; subjectName: string | null } | null;
    onReplay: () => void;
    result: PlayerResult;
    /** Réussite au sens de l'écran (seuil du mode atteint, sans précipitation au quiz) — é40 R-11. */
    passed: boolean;
  }) => ReactNode;
};

export function ExercisePlayer({
  exerciseId,
  strategy,
  variant = "classic",
}: {
  exerciseId: string;
  strategy: ExercisePlayerStrategy;
  variant?: "classic" | "recall";
}) {
  const t = useT();
  const scaleIn = useEntrance("scale");
  // Width tweens (boss HP / progress) can't use the entrance presets (they
  // animate a value, not an entrance) — gated by hand instead.
  const reduced = useReducedMotion();
  const { play } = useSound();
  const qc = useQueryClient();
  const fetchExercise = useServerFn(getExercise);
  const fetchSubjectForNext = useServerFn(getSubject);
  const { capabilities } = strategy;
  const isRecall = variant === "recall";

  // En mission, rien ne change ces deux lectures que la soumission de l'élève —
  // et elle invalide ["subject"] explicitement. Un détour par la calculatrice ne
  // doit donc jamais relancer getExercise ni getSubject pendant qu'il répond,
  // en concurrence sur la radio avec son prochain « Valider » (data-02).
  const { data, isLoading, isError, refetch, fetchStatus } = useQuery({
    queryKey: ["exercise", exerciseId, variant],
    queryFn: () => fetchExercise({ data: { exerciseId, variant } }),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const subjectIdForNext = data?.exercise?.subject_id ?? null;
  const siblingSubjectQuery = useQuery({
    queryKey: ["subject", subjectIdForNext],
    queryFn: () => fetchSubjectForNext({ data: { subjectId: subjectIdForNext as string } }),
    enabled: capabilities.next && Boolean(subjectIdForNext),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const nextExerciseId = useMemo<string | null>(() => {
    const sd = siblingSubjectQuery.data;
    const cur = data?.exercise;
    if (!sd || !cur) return null;
    return computeNextExerciseId(sd.chapters, sd.exercises, cur);
  }, [siblingSubjectQuery.data, data]);

  // Recall (étude 17, US-1): a classic 100% run unlocks this mission's recall
  // mode, but only if the mission is recall-eligible (>= 3 eligible questions).
  // The count rides the same getSubject round-trip as the best/next lookups.
  const recallEligibleCount =
    siblingSubjectQuery.data?.recall?.eligibleByExercise?.[exerciseId] ?? 0;
  const recallUnlockable = !isRecall && recallEligibleCount >= RECALL_MIN_QUESTIONS;

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<PlayerAnswer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  // ⭐ La célébration des étoiles et des sceaux (étude 34, R-12), et ses gardes.
  const celebration = useAttemptCelebration(strategy.loadProgress, play);
  // Le CALLBACK, pas l'objet — la même règle que `hints` et `feedback` plus bas,
  // et elle n'est pas cosmétique : `celebration` est un objet neuf à chaque rendu,
  // donc en dépendre depuis `resetRun` rendait `resetRun` neuf lui aussi, et
  // l'effet `[exerciseId, resetRun]` rebouclait à l'infini. Symptôme : la page
  // tourne à 100 % de CPU et ne rend jamais. Vu ici, et vu par la gate, sous la
  // forme la plus discrète qui soit — deux fichiers de test qui ne rendent
  // JAMAIS leur verdict, comptés « 2 errors » à côté de 339 fichiers verts.
  const { reset: resetCelebration } = celebration;
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [result, setResult] = useState<PlayerResult | null>(null);

  // Wall-clock start of the run, used to measure the answer duration the anon
  // strategy needs for its anti-rush check (connected scoring is server-timed).
  const runStartedAtRef = useRef<number>(0);

  const session = useExerciseSession({
    data,
    paused: Boolean(result),
    variant,
    startSession: strategy.startSession,
    onStarted: () => {
      runStartedAtRef.current = Date.now();
      play("start");
    },
  });
  const { sessionId, startGate, reset: resetSession } = session;

  const isQuiz = data?.exercise?.mode === "quiz";

  // Retour immédiat (levier 01). Jamais en Rappel (réponse libre : `check_answers`
  // la confronterait à la clé du QCM et rendrait des verdicts faux). Le quiz de
  // compréhension l'a depuis le 2026-12-29, sans sa clé : c'est le premier exercice
  // de presque tous les inscrits, et 12 sur 30 le quittaient sans l'avoir fini.
  // La machine à états vit dans son hook ; ici on décide quand l'appeler.
  const feedbackEnabled =
    capabilities.instantFeedback && Boolean(strategy.checkAnswer) && !isRecall;
  const {
    verdict: feedback,
    checking: feedbackChecking,
    streak: comboStreak,
    encouragement,
    check: checkAnswerNow,
    clear: clearFeedback,
    reset: resetFeedback,
  } = useInstantFeedback({
    enabled: feedbackEnabled,
    exerciseId,
    isQuiz,
    sessionId,
    labels: t.encouragement,
    checkAnswer: strategy.checkAnswer,
  });

  // Le filet : instantané local de la partie en cours, et mise en file de la
  // soumission AVANT sa tentative. Réservé au registre connecté — l'anonyme n'a
  // pas de compte où resynchroniser quoi que ce soit.
  const autosave = useQuestAutosave({
    exerciseId,
    variant,
    enabled: capabilities.rewards,
    sessionId,
    answers,
    idx,
  });

  const mutation = useMutation({
    mutationFn: (payload: {
      sessionId: string;
      exerciseId: string;
      chapterId: string | null;
      answers: PlayerAnswer[];
      durationSeconds: number;
      isQuiz: boolean;
      totalQuestions: number;
    }) =>
      // Le filet est ENTIER dans `guardSubmit` — ordre de mise en file, sortie
      // au succès, boîte noire à l'échec. Ici on ne fait que lui confier l'envoi.
      autosave.guardSubmit(
        payload.sessionId,
        {
          sessionId: payload.sessionId,
          exerciseId: payload.exerciseId,
          answers: payload.answers,
        },
        () => strategy.submit(payload),
      ),
    onSuccess: (res) => {
      setResult(res);
      const passed = res.scorePct >= PASS_THRESHOLD_PCT;
      // Reward cue on the result screen (both connected and anon registers).
      play(passed ? "victory" : "wrong");
      // Le palier franchi (null hors registre connecté ou sur un rejeu) et les
      // trois faits du funnel produit — é31 lot 1, `quest-result-facts.ts`.
      const leveledUpTo = levelCrossedBy(res, capabilities.rewards);
      emitQuestResultTelemetry({
        result: res,
        subjectId: data?.exercise?.subject_id,
        variant,
        isQuiz: data?.exercise?.mode === "quiz",
        rewarded: capabilities.rewards,
        passed,
        leveledUpTo,
      });
      if (capabilities.rewards) {
        if (passed) setShowConfetti(true);
        if (res.unlockedBadges.length > 0) setTimeout(() => play("badge"), 600);
        if (leveledUpTo !== null) {
          setTimeout(() => {
            setShowLevelUp(true);
            play("levelUp");
          }, 1200);
        }
        qc.invalidateQueries({ queryKey: ["dashboard"] });
        qc.invalidateQueries({ queryKey: ["subject"] });
        // La puce XP/série de l'en-tête (["me-stats", userId]) n'était invalidée
        // nulle part : elle ne se rafraîchissait QUE par le refetch au focus, que
        // data-02 espace. Elle suit désormais le gain dès « Valider ».
        qc.invalidateQueries({ queryKey: ["me-stats"] });

        // ⭐ Ce que cette soumission a fait tomber (étude 34, lot 4) — étoiles,
        // sceau, badges. Le détail vit dans `use-attempt-celebration`, qui porte
        // aussi les deux gardes : pas de rejeu, pas de célébration inventée.
        celebration.load({
          exerciseId,
          replayed: res.replayed === true,
          leveledUp: leveledUpTo !== null,
        });
      }
    },
    onError: (e) => toast.error(userFacingError(e, t.errors)),
  });

  // Les indices consommables (charges, révélations, dépense) vivent dans leur hook.
  const hints = useQuestHints({
    hintCharges: data?.hintCharges ?? 0,
    enabled: capabilities.hints,
    exerciseId,
    revealHint: strategy.revealHint,
    onRevealed: () => play("hint"),
    onError: (e) => toast.error(userFacingError(e, t.errors)),
  });
  const { reset: resetHints } = hints;

  const questions = useMemo(() => data?.questions ?? [], [data?.questions]);
  const questionIds = useMemo(() => questions.map((q) => q.id), [questions]);
  const { promptById, optionsById, getDisplayChoice } = useQuestionMaps(questions, isRecall);

  const total = questions.length;
  const current = questions[idx];
  const currentType =
    (current as { question_type?: string | null } | undefined)?.question_type ?? "mcq";
  // The answer must match its type's wire format before it can be validated
  // (the server rejects malformed payloads with a client error). mcq option
  // ids and the boards' generated CSVs always pass; a half-typed number doesn't.
  // In recall the play set is served as mcq prompts but answered as free text,
  // so validation uses the "recall" effective format (non-empty, bounded).
  const effectiveType = isRecall ? "recall" : currentType;
  const canValidate = Boolean(selected && isValidAnswerFormat(effectiveType, selected));
  const progress = useMemo(() => (total > 0 ? (idx / total) * 100 : 0), [idx, total]);
  // Accès de test (compte admin) : le navigateur de questions, et rien d'autre —
  // les portes, elles, sont levées côté serveur (quest.access.ts).
  const unrestricted = data?.unrestricted === true;
  // Boss chrome + time pressure are a connected perk; an anon visitor plays a
  // boss exercise as a plain question-by-question quest (no timer).
  const bossMode = data?.exercise?.mode === "boss" && capabilities.boss;
  const subjectInfo = data?.exercise?.subjects as {
    color_token?: string;
    content_language?: string;
    /** Le nom de la matière — ce que la modale de sceau atteste (é34, US-3). */
    name_fr?: string;
  } | null;
  const isRtlSubject = subjectInfo?.content_language === "ar";
  const qlang = (subjectInfo?.content_language ?? "fr") as QuestContentLang;
  const QL = useMemo(() => buildQuestLabels(qlang), [qlang]);

  // Temps réellement passé sur la mission, abandons compris — ce que
  // `attempts.duration_seconds` (écrit à la soumission) ne voit jamais. Gate :
  // `capabilities.rewards` n'est vrai que dans le registre CONNECTÉ ; le registre
  // public `/exercice` joue en anonyme et n'a aucun suivi à alimenter.
  useQuestPulse(data?.exercise ?? null, exerciseId, isRecall, capabilities.rewards);

  const answeredQuestionRef = useRef<string | null>(null);
  /** La partie a-t-elle déjà reçu sa première réponse validée ? (`strategy.onFirstAnswer`) */
  const firstAnswerSentRef = useRef(false);
  /** La réponse figée au moment de la correction, rejouée à « Continuer ». */
  const committedChoiceRef = useRef<string | null>(null);
  // Miroirs en ref des seuls états lus depuis un callback dont l'identité ne doit
  // pas changer. Les quatre autres (selected/answers/idx/current) n'existaient
  // que pour l'auto-réponse au buzzer, disparue avec le compte à rebours.
  const totalRef = useRef(total);
  const sessionIdRef = useRef(sessionId);
  totalRef.current = total;
  sessionIdRef.current = sessionId;

  const durationSeconds = useCallback(
    () => Math.max(0, Math.round((Date.now() - runStartedAtRef.current) / 1000)),
    [],
  );

  const submitRun = useCallback(
    (finalAnswers: PlayerAnswer[]) => {
      mutation.mutate(
        {
          sessionId: sessionIdRef.current!,
          exerciseId,
          chapterId: (data?.exercise?.chapter_id as string | null) ?? null,
          answers: finalAnswers,
          durationSeconds: durationSeconds(),
          isQuiz: data?.exercise?.mode === "quiz",
          totalQuestions: totalRef.current,
        },
        {
          // La soumission a ÉCHOUÉ : rien n'est enregistré, et l'élève est encore
          // devant sa dernière question. Sans ce relâchement, le verrou posé par
          // `advanceWithChoice` reste sur cette question — « Valider » redevient
          // cliquable mais ne fait PLUS RIEN, définitivement (seul un rechargement
          // en sort). C'est exactement ce que voyait un élève dont la RPC de
          // soumission rendait une erreur : il sélectionne, il valide, rien.
          onError: () => {
            answeredQuestionRef.current = null;
          },
        },
      );
    },
    [mutation, exerciseId, durationSeconds, data?.exercise?.mode, data?.exercise?.chapter_id],
  );

  // Chronomètre du combat de boss : il vit dans son hook (`use-boss-timing`).
  const { bossHp, bossSummary, commitBossTiming, resetBossTiming } = useBossTiming({
    bossMode,
    sessionId,
    idx,
    totalRef,
  });

  const resetRun = useCallback(() => {
    answeredQuestionRef.current = null;
    firstAnswerSentRef.current = false;
    resetBossTiming();
    resetSession();
    setResult(null);
    setIdx(0);
    setAnswers([]);
    setSelected(null);
    setShowConfetti(false);
    setShowLevelUp(false);
    resetCelebration();
    // On dépend des CALLBACKS des hooks, jamais des objets `instant` / `hints` /
    // `celebration` :
    // ils sont neufs à chaque rendu, donc en dépendre relancerait `resetRun` à
    // chaque changement d'état — et effacerait le verdict à l'instant même où il paraît.
    resetFeedback();
    committedChoiceRef.current = null;
    resetHints();
  }, [resetSession, resetFeedback, resetHints, resetCelebration, resetBossTiming]);

  useEffect(() => {
    resetRun();
  }, [exerciseId, resetRun]);

  // La reprise d'un brouillon vit dans son hook (`use-quest-autosave`) : le
  // lecteur ne fournit que ce qu'il est seul à savoir — les questions servies —
  // et repose l'état qu'on lui rend.
  const restoreReady = useQuestDraftRestore({
    exerciseId,
    variant,
    enabled: capabilities.rewards && !result,
    questionIds,
    sessionId,
    revealed: session.revealed,
    onRestore: ({ answers: restored, idx: at, selected: preselected, locked }) => {
      setAnswers(restored);
      setIdx(at);
      setSelected(preselected);
      if (locked) toast.info(t.quest.revealedKept);
    },
  });

  const advanceWithChoice = useCallback(
    (choice: string) => {
      if (!sessionId || !current?.id) return;
      if (answeredQuestionRef.current === current.id) return;
      answeredQuestionRef.current = current.id;
      // Une question déjà répondue (retour par le navigateur de test) REMPLACE sa
      // réponse : la RPC compte une réponse par question, jamais deux.
      const nextAnswers = [
        ...answers.filter((a) => a.questionId !== current.id),
        { questionId: current.id, choice },
      ];
      if (idx + 1 >= total) {
        submitRun(nextAnswers);
        return;
      }
      setAnswers(nextAnswers);
      setIdx((i) => i + 1);
      setSelected(null);
      answeredQuestionRef.current = null;
      // Une réponse de plus à ne pas perdre : le prochain instantané la prendra.
      autosave.markDirty();
    },
    [answers, current?.id, idx, sessionId, total, submitRun, autosave],
  );

  const continueAfterFeedback = useCallback(() => {
    const choice = committedChoiceRef.current;
    if (!choice) return;
    committedChoiceRef.current = null;
    clearFeedback();
    // `advanceWithChoice` refuse une question déjà marquée répondue : on lève le
    // verrou posé à la correction, la réponse étant désormais figée.
    answeredQuestionRef.current = null;
    advanceWithChoice(choice);
  }, [advanceWithChoice, clearFeedback]);

  // Saut libre — accès de test uniquement (`data.unrestricted`, voir
  // question-navigator.tsx). Un verdict à l'écran tient une réponse figée mais pas
  // encore enregistrée : on l'enregistre avant de partir, sinon elle se perdrait.
  const jumpTo = useCallback(
    (target: number) => {
      const committed = committedChoiceRef.current;
      const leavingId = current?.id;
      if (committed && leavingId) {
        setAnswers((prev) => [
          ...prev.filter((a) => a.questionId !== leavingId),
          { questionId: leavingId, choice: committed },
        ]);
      }
      committedChoiceRef.current = null;
      answeredQuestionRef.current = null;
      clearFeedback();
      const targetId = questions[target]?.id;
      setSelected(answers.find((a) => a.questionId === targetId)?.choice ?? null);
      setIdx(target);
      autosave.markDirty();
    },
    [current?.id, answers, questions, clearFeedback, autosave],
  );

  const validate = useCallback(() => {
    if (!selected || !canValidate || !sessionId) return;
    if (feedback || feedbackChecking) return;
    // Point de passage UNIQUE d'une réponse d'élève (les deux branches ci-dessous
    // en découlent, correction immédiate comprise) : c'est donc ici, et une seule
    // fois par question, que le chronomètre est lu.
    if (current?.id) commitBossTiming(current.id);
    if (!firstAnswerSentRef.current) {
      firstAnswerSentRef.current = true;
      strategy.onFirstAnswer?.({ exerciseId, isQuiz: data?.exercise?.mode === "quiz" });
    }
    if (!feedbackEnabled || !current?.id) {
      advanceWithChoice(selected);
      return;
    }
    // La réponse est VERROUILLÉE avant que la demande de verdict ne parte : à
    // partir d'ici elle ne peut plus changer, et c'est ce qui rend la correction
    // en cours de partie compatible avec le score calculé à la fin.
    if (answeredQuestionRef.current === current.id) return;
    answeredQuestionRef.current = current.id;
    committedChoiceRef.current = selected;
    const committed = selected;
    void checkAnswerNow(current.id, committed).then((verdict) => {
      if (verdict) {
        // Le serveur a pu rendre une réponse DÉJÀ figée (question corrigée plus tôt
        // dans cette partie) : c'est elle qui compte, donc elle que l'écran montre
        // et que « Continuer » enregistre.
        committedChoiceRef.current = verdict.choice ?? committed;
        setSelected(committedChoiceRef.current);
        return;
      }
      // Pas de verdict à montrer (exercice non corrigible, panne) : on enchaîne
      // exactement comme avant ce lot, avec la réponse que l'élève a donnée.
      answeredQuestionRef.current = null;
      committedChoiceRef.current = null;
      advanceWithChoice(committed);
    });
  }, [
    advanceWithChoice,
    selected,
    canValidate,
    sessionId,
    feedback,
    feedbackEnabled,
    checkAnswerNow,
    feedbackChecking,
    current?.id,
    commitBossTiming,
    strategy,
    exerciseId,
    data?.exercise?.mode,
  ]);

  // Garde d'exercice : copie neutralisée, question masquée hors de la fenêtre, sorties
  // comptées. Hors partie (résultat rendu, session absente) elle ne pose rien ; le
  // compte de test n'y est pas soumis — c'est l'outil du test humain.
  const reportDeparture = strategy.reportDeparture;
  const guard = useExerciseGuard({
    active: Boolean(sessionId) && !result && !unrestricted,
    sessionKey: sessionId,
    onDeparture:
      reportDeparture && sessionId
        ? (awaySeconds) => reportDeparture({ sessionId, awaySeconds })
        : undefined,
  });

  useQuestKeyboard({
    // Question masquée : aucun raccourci ne doit répondre à l'aveugle.
    active: !result && !guard.away && !guard.notice,
    feedbackShown: Boolean(feedback),
    options: current ? (optionsById.get(current.id) ?? []) : [],
    onContinue: continueAfterFeedback,
    onValidate: validate,
    onSelect: setSelected,
  });

  const preparingScreen = <LoadingState label={t.quest.preparing} className="min-h-[60dvh]" />;

  // L'issue de secours des écrans sans partie. Ces écrans sont immersifs — pas de barre
  // d'onglets — : une panne sans lien y laissait l'élève devant un chargement sans fin
  // (audit de navigation du 2026-11-21, N-4).
  const exitLink = (
    <BackLink to={strategy.homeTo} className="mb-0">
      {strategy.homeTo === "/dashboard" ? t.common.backToHall : t.common.home}
    </BackLink>
  );

  // Sans réseau la lecture est en PAUSE, pas en cours ; en échec, elle est finie. Dans les
  // deux cas « Préparation… » mentait.
  if (isWaitingForNetwork({ fetchStatus, data })) {
    return <WaitingForNetwork onRetry={() => void refetch()} />;
  }
  if (isError && !data) {
    return <LoadError onRetry={() => void refetch()}>{exitLink}</LoadError>;
  }
  if (isLoading || !data) return preparingScreen;

  const chapterId = (data.exercise.chapter_id as string | null) ?? null;
  const chapterTitle = (data.exercise.chapters as { title?: string } | null)?.title ?? null;
  const exSubjectId = (data.exercise.subject_id as string | null) ?? null;
  // La colonne est servie telle quelle aux deux registres. Une valeur absente ou égale à 0 ne
  // promet rien : le pied de résultat garde alors sa phrase sans chiffre.
  const xpReward = data.exercise.xp_reward > 0 ? data.exercise.xp_reward : null;

  // Les portes du démarrage (premium, quiz de compréhension, rappel) : un écran
  // complet chacune, dans `quest-start-gate`.
  if (startGate) {
    return (
      <QuestStartGate
        gate={startGate}
        strategy={strategy}
        labels={QL}
        exerciseId={exerciseId}
        exerciseTitle={data.exercise.title ?? null}
        chapterId={chapterId}
        subjectId={exSubjectId}
        chapterQuizId={data.chapterQuizId}
        rtl={isRtlSubject}
        contentLang={qlang}
      />
    );
  }

  if (result) {
    return (
      <QuestResultScreen
        result={result}
        isQuiz={isQuiz}
        isRtl={isRtlSubject}
        isRecall={isRecall}
        boss={bossSummary}
        rewards={capabilities.rewards}
        recallUnlockable={recallUnlockable}
        qlang={qlang}
        chapterId={chapterId}
        chapterTitle={chapterTitle}
        subjectId={exSubjectId}
        correctionVideo={data?.correctionVideo ?? null}
        exerciseId={exerciseId}
        nextExerciseId={nextExerciseId}
        xpReward={xpReward}
        showConfetti={showConfetti}
        showLevelUp={showLevelUp}
        onLevelUpComplete={() => setShowLevelUp(false)}
        attemptProgress={celebration.progress}
        showSeal={celebration.showSeal}
        onSealComplete={celebration.dismissSeal}
        subjectName={subjectInfo?.name_fr ?? ""}
        onReplay={resetRun}
        renderResultFooter={strategy.renderResultFooter}
        renderTutor={strategy.renderTutor}
        resolvePrompt={(questionId) => promptById.get(questionId) ?? ""}
        getDisplayChoice={getDisplayChoice}
      />
    );
  }

  // Pas de session = pas de partie jouable (`QuestSessionError` dit pourquoi).
  if (!sessionId) {
    if (!session.isError) return preparingScreen;
    const failure = session.error;
    return (
      <QuestSessionError
        title={t.errors.errorTitle}
        // Un refus du serveur porte sa phrase (traduite, stable) ; une panne de réseau porte
        // celle du navigateur (« Failed to fetch »), qui n'est pas pour un élève.
        message={
          failure instanceof Error && failure.message && !(failure instanceof TypeError)
            ? userFacingError(failure, t.errors)
            : t.errors.sessionStartFailed
        }
        retryLabel={t.common.retry}
        onRetry={session.retry}
      >
        {exitLink}
      </QuestSessionError>
    );
  }

  // La reprise se pose avant toute question : jamais un flash de la question 1.
  if (!restoreReady) return preparingScreen;

  function handleSelect(optId: string) {
    // Une fois la question corrigée (ou en cours de correction), la réponse est
    // figée : plus aucune sélection n'est acceptée.
    if (feedback || feedbackChecking) return;
    // Discrete taps get a blip; typed input (numeric, recall free text) would
    // fire on every keystroke, so it stays silent.
    if (!isRecall && (currentType === "mcq" || currentType === "multi")) play("select");
    setSelected(optId);
  }

  const options = current ? (optionsById.get(current.id) ?? []) : [];
  const canUseHints = !isQuiz && !bossMode && capabilities.hints && !isRecall;
  const currentHintRevealed = current ? current.id in hints.revealed : false;

  return (
    // Sur téléphone, l'écran de jeu se resserre : sous l'en-tête public (168 px), le bouton
    // Valider tombait SOUS la ligne de flottaison d'un écran de 780 px — un défilement par
    // question (relevé « première visite » du 2026-11-12, C-6). Les marges d'origine reviennent
    // dès `sm`.
    <PageShell width="narrow" className="py-4 sm:py-8" dir={isRtlSubject ? "rtl" : undefined}>
      <QuestProgressHeader
        subjectId={exSubjectId}
        chapterId={chapterId}
        homeTo={strategy.homeTo}
        title={data.exercise.title}
        labels={QL}
        rtl={isRtlSubject}
        isRecall={isRecall}
        isQuiz={isQuiz}
        bossMode={bossMode}
        bossHp={bossHp}
        chronoActive={Boolean(sessionId) && !result && !feedback && !feedbackChecking}
        idx={idx}
        total={total}
        progress={progress}
        // Sans compte rien n'est enregistré : la pastille ne doit pas dire « Travail
        // enregistré » à un visiteur (elle le disait après sa première correction).
        saveStatus={capabilities.rewards ? autosave.status : "idle"}
      />

      {unrestricted && (
        <QuestionNavigator
          questionIds={questionIds}
          currentIndex={idx}
          answers={answers}
          label={t.quest.unrestrictedNav}
          questionLabel={t.quest.questionN}
          onJump={jumpTo}
        />
      )}

      {feedbackEnabled && (
        <ComboStrip streak={comboStreak} encouragement={encouragement} entrance={scaleIn} />
      )}

      <ExerciseGuardZone guard={guard} labels={QL} sanction={capabilities.rewards}>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            // Stable e2e hook — it must live HERE, on the animated card, not on
            // the progress counter outside AnimatePresence: `setIdx` flips that
            // counter in ~16ms while this card is only swapped once its 0.3s exit
            // finishes (~430ms). A spec that treats the counter as "the question
            // advanced" acts on the OUTGOING card — reading its stale checkbox,
            // clicking its stale submit — and then stalls on the real one.
            data-question-id={current.id}
            {...questionSlide(reduced)}
            className={`rounded-3xl border p-4 backdrop-blur-xl sm:p-8 ${bossMode ? "border-destructive/30 bg-destructive/5" : "border-border/50 bg-surface-3"}`}
          >
            {/* `lang` = langue du CONTENU (WCAG 3.1.2) : l'énoncé, puis les choix et leurs
              libellés (`QL`, déjà dans la langue de la matière). `contents` : le
              conteneur ne crée pas de boîte, la mise en page ne bouge pas. */}
            <div lang={qlang} className="contents">
              <QuestionPrompt raw={current.prompt} youngReader={data?.youngReader ?? false} />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2 sm:text-sm">
              {bossMode ? t.quest.bossStrike : isQuiz ? QL.quizInstruction : t.quest.feedbackMsg}
            </p>
            <div lang={qlang} className="contents">
              <QuestionInput
                questionType={currentType}
                variant={variant}
                prompt={current.prompt}
                options={options}
                value={selected}
                onChange={handleSelect}
                onSubmit={validate}
                rtl={isRtlSubject}
                youngReader={data?.youngReader ?? false}
                labels={QL}
                recallChars={RECALL_CHAR_BAR[qlang]}
                recallKeypadRows={KEYPAD_BY_LANG[qlang]}
                disabled={Boolean(feedback) || feedbackChecking}
                optionClassName={(state: McqOptionRender) =>
                  optionClassNameFor(feedback, bossMode, state)
                }
                optionTrailing={(state: McqOptionRender) => (
                  <OptionVerdictMark feedback={feedback} state={state} labels={t.quest} />
                )}
              />
            </div>

            {feedback && (
              <QuestionVerdictPanel
                feedback={feedback}
                labels={QL}
                showAnswerInText={!feedback.isCorrect && currentType !== "mcq"}
                answerText={
                  feedback.correctChoice
                    ? getDisplayChoice(current.id, feedback.correctChoice)
                    : null
                }
                isQuiz={isQuiz}
                rtl={isRtlSubject}
              />
            )}

            {currentType === "mcq" && !isRecall && (
              <div className="mt-3 text-center text-xs text-muted-foreground hidden sm:block">
                {t.quest.keyboardHint.replace("{keys1}", "1-4").replace("{keys2}", "A-D")}
              </div>
            )}

            {canUseHints && current && (
              <QuestHintButton
                remaining={hints.remaining}
                revealed={hints.revealed[current.id]}
                isRevealed={currentHintRevealed}
                isPending={hints.isPending}
                onReveal={() => {
                  if (currentHintRevealed) return;
                  hints.reveal(current.id);
                }}
              />
            )}

            <div className="mt-4 flex justify-end sm:mt-6">
              <QuestSubmitButton
                feedbackShown={Boolean(feedback)}
                bringIntoView={isQuiz}
                disabled={
                  feedback
                    ? mutation.isPending
                    : !canValidate || feedbackChecking || mutation.isPending || session.isPending
                }
                busy={mutation.isPending || session.isPending || feedbackChecking}
                bossMode={bossMode}
                isLast={idx + 1 >= total}
                labels={QL}
                onClick={feedback ? continueAfterFeedback : validate}
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </ExerciseGuardZone>
    </PageShell>
  );
}
