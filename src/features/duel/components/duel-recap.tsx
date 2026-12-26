import { OptionContent, RichField } from "@/components/ui/svg-figure";
import type { TranslationKeys } from "@/lib/i18n/types";
import type { DuelQuestion, DuelState } from "../duel.server";
import { computeOutcome } from "../duel-outcome";

type DuelLabels = TranslationKeys["duel"];

/**
 * US-5: the final recap — verdict, both scores, and the correction. Shown ONLY
 * once the duel is settled (the route gates on status); the opponent's score is
 * revealed here (server-side, post-settlement — R-3 held during play).
 *
 * `correctChoice` est l'IDENTIFIANT de l'option, et l'arène mélange les options :
 * la lettre lue pendant le duel n'est pas cet identifiant. On affiche donc le
 * TEXTE de l'option, pris dans `questions` ; la valeur brute ne reste que pour
 * les types sans option correspondante (numérique, mise en ordre, appariement).
 */
export function DuelRecap({
  state,
  questions,
  labels,
}: {
  state: DuelState;
  questions: DuelQuestion[];
  labels: DuelLabels;
}) {
  const outcome = computeOutcome(state);
  const verdictClass =
    outcome === "resultWin"
      ? "text-success"
      : outcome === "resultLoss"
        ? "text-destructive"
        : "text-muted-foreground";
  const answerText = (questionId: string, choice: string | null) =>
    questions.find((q) => q.id === questionId)?.options.find((o) => o.id === choice)?.text ??
    choice ??
    "—";
  const [answerBefore = "", answerAfter = ""] = labels.correctAnswer.split("{answer}");

  return (
    <div className="space-y-4">
      <h2 className={`font-display text-2xl font-bold ${verdictClass}`}>{labels[outcome]}</h2>

      <div className="rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm">
        <p>
          {labels.finalScore
            .replace("{score}", String(state.myScore))
            .replace("{total}", String(state.total))}
        </p>
        <p className="text-muted-foreground">
          {labels.opponent}: {state.opponentScore ?? "—"}/{state.total}
        </p>
      </div>

      {state.review && state.review.length > 0 ? (
        <div className="space-y-3">
          <h3 className="font-display font-bold">{labels.reviewTitle}</h3>
          {state.review.map((r) => (
            <div
              key={r.questionId}
              className="rounded-xl border border-border/50 bg-surface-2 p-3 text-sm backdrop-blur-md"
            >
              <RichField raw={r.prompt} className="font-medium" />
              <p className="text-success">
                {answerBefore}
                <OptionContent raw={answerText(r.questionId, r.correctChoice)} />
                {answerAfter}
              </p>
              {r.explanation ? (
                <RichField raw={r.explanation} className="mt-1 text-muted-foreground" />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
