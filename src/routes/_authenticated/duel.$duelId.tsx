import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Swords } from "lucide-react";
import { GuardedQuestionZone } from "@/components/game/exercise-guard";
import { BackLink } from "@/components/ui/back-link";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageShell } from "@/components/ui/page-shell";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDuelQuestions, getDuelState, submitDuelAnswer } from "@/features/duel";
import { DuelArena } from "@/features/duel/components/duel-arena";
import { DuelRecap } from "@/features/duel/components/duel-recap";
import { OpponentProgress } from "@/features/duel/components/opponent-progress";
import { useDuelChannel } from "@/features/duel/use-duel-channel";
import { useAuth } from "@/features/auth";
import { buildQuestLabels } from "@/shared/lib/quest-labels";
import { useI18n, useT } from "@/lib/i18n";
import { useLearningPulse } from "@/hooks/use-learning-pulse";
import { computeOutcome } from "@/features/duel/duel-outcome";
import { trackProductEvent } from "@/shared/lib/product-events";
import { pageTitle } from "@/lib/i18n/head";

export const Route = createFileRoute("/_authenticated/duel/$duelId")({
  head: () => ({ meta: [{ title: pageTitle((t) => t.duel.title) }] }),
  component: DuelPlayPage,
});

function DuelPlayPage() {
  const { duelId } = Route.useParams();
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fetchState = useServerFn(getDuelState);
  const fetchQuestions = useServerFn(getDuelQuestions);
  const submit = useServerFn(submitDuelAnswer);

  // Un duel est du temps d'apprentissage : il compte dans le suivi parental.
  useLearningPulse({ surface: "duel" });

  const stateQuery = useQuery({
    queryKey: ["duel-state", duelId],
    queryFn: () => fetchState({ data: { duelId } }),
    // Poll while the duel is live; stop once settled.
    refetchInterval: (q) => (q.state.data?.status === "active" ? 3000 : false),
  });

  const questionsQuery = useQuery({
    queryKey: ["duel-questions", duelId],
    queryFn: () => fetchQuestions({ data: { duelId } }),
  });

  const answerMutation = useMutation({
    mutationFn: (choice: string) => {
      const q = questionsQuery.data?.questions[stateQuery.data?.myAnswered ?? 0];
      if (!q) throw new Error("no question");
      return submit({ data: { duelId, questionId: q.id, choice } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["duel-state", duelId] });
      qc.invalidateQueries({ queryKey: ["duel-history"] });
    },
  });

  // Realtime enhancement layer (lot 4): presence + live opponent progress. The
  // get_duel_state polling above stays the source of truth + the R-12 fallback.
  const channel = useDuelChannel({
    duelId,
    userId: user?.id,
    myAnswered: stateQuery.data?.myAnswered ?? 0,
    enabled: stateQuery.data?.status === "active",
  });

  const state = stateQuery.data;
  const rtl = locale === "ar";

  // é31 lot 1 — le duel réglé, une fois et une seule. Le duel est la mécanique
  // sociale déjà livrée (é05) et la seule dont on ne savait pas si elle servait ;
  // le verdict (gagné/perdu/nul) part avec, jamais l'identité de l'adversaire.
  const settledOutcome =
    state && (state.status === "finished" || state.status === "expired")
      ? computeOutcome(state)
      : null;
  useEffect(() => {
    if (!settledOutcome) return;
    trackProductEvent("duel_finished", { outcome: settledOutcome });
    // Le duel réglé a versé son XP : la puce de l'en-tête suit (data-02).
    qc.invalidateQueries({ queryKey: ["me-stats"] });
  }, [duelId, qc, settledOutcome]);

  if (stateQuery.isLoading || questionsQuery.isLoading) {
    return <LoadingState label={t.duel.loading} className="min-h-[40dvh]" />;
  }
  if (stateQuery.isError || !state) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <EmptyState
          icon={Swords}
          title={t.duel.notFound}
          action={
            <BackLink to="/duel" className="mb-0">
              {t.duel.backToHub}
            </BackLink>
          }
        />
      </div>
    );
  }

  const settled = state.status === "finished" || state.status === "expired";
  const iFinished = state.myAnswered >= state.total && state.total > 0;
  const questions = questionsQuery.data?.questions ?? [];
  const currentQuestion = questions[state.myAnswered];

  // Prefer the live (broadcast) opponent count when Realtime is up, but never let
  // it regress below the authoritative polled value (R-12 fallback stays valid).
  const opponentAnswered =
    channel.realtimeActive && channel.liveOpponentAnswered != null
      ? Math.max(channel.liveOpponentAnswered, state.opponentAnswered)
      : state.opponentAnswered;
  const opponentOnline = channel.realtimeActive ? channel.opponentOnline : undefined;
  const questLabels = buildQuestLabels(locale);

  return (
    <PageShell width="narrow" className="space-y-4">
      <BackLink to="/duel" className="mb-0">
        {t.duel.backToHub}
      </BackLink>

      {settled ? (
        <DuelRecap state={state} questions={questions} labels={t.duel} />
      ) : iFinished || !currentQuestion ? (
        <div className="space-y-4 rounded-2xl border border-gold/30 bg-surface-3 p-6 text-center backdrop-blur-md">
          <p className="font-medium" role="status">
            {t.duel.waitingOpponent}
          </p>
          <OpponentProgress
            answered={opponentAnswered}
            total={state.total}
            finished={state.opponentFinished}
            online={opponentOnline}
            labels={t.duel}
          />
        </div>
      ) : (
        <GuardedQuestionZone active sessionKey={duelId} labels={questLabels}>
          <DuelArena
            question={currentQuestion}
            questionIndex={state.myAnswered}
            total={state.total}
            rtl={rtl}
            questLabels={questLabels}
            labels={t.duel}
            submitting={answerMutation.isPending}
            tooFast={answerMutation.data?.tooFast === true}
            onSubmit={(choice) => answerMutation.mutate(choice)}
            opponent={
              <OpponentProgress
                answered={opponentAnswered}
                total={state.total}
                finished={state.opponentFinished}
                online={opponentOnline}
                labels={t.duel}
              />
            }
          />
        </GuardedQuestionZone>
      )}
    </PageShell>
  );
}
