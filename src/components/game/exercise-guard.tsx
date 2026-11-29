import { EyeOff, Maximize, ShieldAlert } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { GUARD_NO_REWARD_DEPARTURES } from "@/shared/constants/gamification";
import { guardStage, useExerciseGuard, type ExerciseGuardState } from "@/shared/lib/exercise-guard";

/** Libellés de la garde — dans la langue du CONTENU, comme le reste de l'écran de jeu. */
export interface ExerciseGuardLabels {
  guardAwayTitle: string;
  guardAwayBody: string;
  guardNoticeTitle: string;
  guardNoticeStay: string;
  /** `{n}` = sorties comptées, `{max}` = seuil de sanction. */
  guardNoticeCount: string;
  guardNoticeLast: string;
  guardNoticeNoReward: string;
  guardResume: string;
  guardFullscreenTitle: string;
  guardFullscreenBody: string;
  guardFullscreenResume: string;
}

/** La phrase du retour : ce que la sortie coûte, selon le nombre déjà compté. */
function consequence(labels: ExerciseGuardLabels, departures: number): string {
  const stage = guardStage(departures);
  const template =
    stage === "no-reward"
      ? labels.guardNoticeNoReward
      : stage === "last-warning"
        ? labels.guardNoticeLast
        : labels.guardNoticeCount;
  return template
    .replace("{n}", String(departures))
    .replace("{max}", String(GUARD_NO_REWARD_DEPARTURES));
}

// =============================================================================
// La zone de jeu gardée. Deux états masquent la question :
//   - `away`   : la fenêtre n'a plus le focus — l'énoncé ne se lit pas depuis la
//                fenêtre voisine ;
//   - `notice` : l'élève revient d'une sortie comptée — il lit ce qu'elle coûte
//                et reprend lui-même (aucune réponse ne part pendant ce temps) ;
//   - `needsFullscreen` : l'élève a quitté le plein écran — la question revient
//                quand il y revient, d'un clic sur le bouton du masque.
// La zone coupe aussi la sélection de texte (les champs de saisie la gardent) et
// disparaît de l'impression. Le contenu reste MONTÉ, masqué : l'état de la
// question, sa saisie en cours et ses animations ne sont pas perdus.
// =============================================================================
export function ExerciseGuardZone({
  guard,
  labels,
  sanction,
  children,
}: {
  guard: ExerciseGuardState;
  labels: ExerciseGuardLabels;
  /** Les sorties coûtent-elles quelque chose ici ? (faux sans compte : rien à perdre) */
  sanction: boolean;
  children: ReactNode;
}) {
  const masked = guard.away || guard.notice || guard.needsFullscreen;
  const resumeRef = useRef<HTMLButtonElement>(null);
  // Priorité : fenêtre quittée, puis plein écran quitté, puis avis de retour.
  const showFullscreen = guard.needsFullscreen && !guard.away;
  const showNotice = guard.notice && !guard.away && !guard.needsFullscreen;

  // Le clavier doit pouvoir reprendre sans chercher le bouton.
  useEffect(() => {
    if (showNotice || showFullscreen) resumeRef.current?.focus();
  }, [showNotice, showFullscreen]);

  return (
    <div
      data-testid="exercise-guard-zone"
      // Grille à une cellule : la question et le masque s'y superposent, et la cellule prend la
      // hauteur du plus grand des deux — un avis plus haut qu'une question courte ne déborde pas.
      className="grid grid-cols-1 select-none [-webkit-touch-callout:none] print:hidden [&_input]:select-text [&_textarea]:select-text"
    >
      <div
        className={`col-start-1 row-start-1 min-w-0${masked ? " invisible" : ""}`}
        aria-hidden={masked || undefined}
        inert={masked}
      >
        {children}
      </div>
      {masked && (
        <div
          role="alert"
          data-testid="exercise-guard-mask"
          className="z-10 col-start-1 row-start-1 flex min-w-0 flex-col justify-center rounded-3xl border border-gold/30 bg-surface-3 p-6"
        >
          {/* Collant des deux côtés : sur une zone plus haute que l'écran (les N questions
              d'un examen), le message reste dans la fenêtre au lieu de se centrer hors champ. */}
          <div className="sticky top-24 bottom-24 flex flex-col items-center gap-3 text-center">
            {showFullscreen ? (
              <>
                <Maximize className="h-10 w-10 text-gold" aria-hidden />
                <h2 className="font-display text-lg font-semibold sm:text-xl">
                  {labels.guardFullscreenTitle}
                </h2>
                <p className="max-w-sm text-sm text-muted-foreground">
                  {labels.guardFullscreenBody}
                </p>
                {sanction && guard.departures > 0 && (
                  <p
                    data-testid="exercise-guard-consequence"
                    className="max-w-sm text-sm font-bold text-gold"
                  >
                    {consequence(labels, guard.departures)}
                  </p>
                )}
                <button
                  ref={resumeRef}
                  type="button"
                  data-testid="exercise-guard-fullscreen"
                  onClick={guard.enterFullscreen}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-[image:var(--gradient-gold)] px-6 text-sm font-bold text-primary-foreground shadow-gold transition"
                >
                  {labels.guardFullscreenResume}
                </button>
              </>
            ) : showNotice ? (
              <>
                <ShieldAlert className="h-10 w-10 text-gold" aria-hidden />
                <h2 className="font-display text-lg font-semibold sm:text-xl">
                  {labels.guardNoticeTitle}
                </h2>
                <p className="max-w-sm text-sm text-muted-foreground">{labels.guardNoticeStay}</p>
                {sanction && (
                  <p
                    data-testid="exercise-guard-consequence"
                    className="max-w-sm text-sm font-bold text-gold"
                  >
                    {consequence(labels, guard.departures)}
                  </p>
                )}
                <button
                  ref={resumeRef}
                  type="button"
                  data-testid="exercise-guard-resume"
                  onClick={guard.acknowledge}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-[image:var(--gradient-gold)] px-6 text-sm font-bold text-primary-foreground shadow-gold transition"
                >
                  {labels.guardResume}
                </button>
              </>
            ) : (
              <>
                <EyeOff className="h-10 w-10 text-muted-foreground" aria-hidden />
                <h2 className="font-display text-lg font-semibold sm:text-xl">
                  {labels.guardAwayTitle}
                </h2>
                <p className="max-w-sm text-sm text-muted-foreground">{labels.guardAwayBody}</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * La garde SANS sanction, pour les écrans de question qui ne sont pas le lecteur
 * d'exercice : donjon, examen blanc, duel, test de niveau. Même friction — copie
 * neutralisée, question masquée hors de la fenêtre, sortie dite au retour — mais rien
 * n'est retiré : ces modes n'ont pas de compte de sorties au serveur. `sessionKey` est
 * l'identité de la partie (descente, épreuve, duel, passation).
 */
export function GuardedQuestionZone({
  active,
  sessionKey,
  labels,
  children,
}: {
  active: boolean;
  sessionKey: string | null;
  labels: ExerciseGuardLabels;
  children: ReactNode;
}) {
  const guard = useExerciseGuard({ active, sessionKey });
  return (
    <ExerciseGuardZone guard={guard} labels={labels} sanction={false}>
      {children}
    </ExerciseGuardZone>
  );
}
